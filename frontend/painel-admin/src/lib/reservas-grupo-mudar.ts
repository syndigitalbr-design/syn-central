import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { eventos, preferencias, reservas } from "@/db/schema";
import { NAO, SIM, VALIDADE_MS, nomeBate, numeroDaLista, simples, type LeituraAnotar } from "./reservas-grupo-ia";
import { alterarReserva, diaDe, diaNoGrupo, fichaReserva, inicioDoDia, lerConfigReservas, limitesDoDia, lugaresDoDia, ocupacaoPorDia, pessoasTxt, quandoNoGrupo, type DadosReserva, type Reserva } from "./reservas";

/**
 * MUDAR UMA RESERVA PELO GRUPO (30/12/2026, pedido do Matheus): "aumentar a reserva do Fulano para 40 lugares",
 * "aumenta 5 lugares na do Fulano", "passa a Carla de sexta para sábado". Vale no ✍️ Anotar reservas e no
 * 🍽️ Reservas. Uma reserva só com aquele nome = muda NA HORA, sem pedir "sim" (a resposta mostra como era,
 * para desfazer se for engano). Só pergunta se há mais de uma, se não achou o nome ou se faltou o número.
 */
type Mudanca = { pessoas: number | null; somar: number | null; novoDia: string | null };
type Mudando = Mudanca & { ids: string[] };
export type OpcoesMudar = { agora: Date; fuso?: string; teste: boolean; quemTxt: string; autor?: string | null; temGrupoReservas?: boolean; curta?: boolean };

export const chaveMudar = (clinicaId: string, quem: string, teste: boolean) => `anotar-mudar:${clinicaId}:${teste ? "teste" : "real"}:${quem}`.slice(0, 200);

async function guardar(db: Db, chave: string, m: Mudando | null, agora: Date) {
  if (!m) return db.delete(preferencias).where(eq(preferencias.chave, chave));
  const valor = { ...m, em: agora.toISOString() };
  await db.insert(preferencias).values({ chave, valor }).onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: agora } });
}

/** Uma por linha, com o dia: a pessoa responde o número. */
const opcoes = (l: Reserva[], fuso?: string) => l.map((r, i) => `*${i + 1}* · 🙋 *${r.nome}* · ${quandoNoGrupo(r.inicio, fuso)} · ${pessoasTxt(r.pessoas)}`).join("\n");

/** A resposta a uma pergunta nossa (o número da lista, "sim", "não" ou quantas pessoas). undefined = não era. */
export async function responderMudar(db: Db, clinicaId: string, chave: string, texto: string, o: OpcoesMudar): Promise<string | undefined> {
  const [p] = await db.select({ valor: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave));
  const v = p?.valor as (Mudando & { em?: string }) | undefined;
  if (!v) return undefined;
  // qualquer mensagem encerra a pergunta: um "2" solto, depois de outra conversa, nunca muda uma reserva
  await guardar(db, chave, null, o.agora);
  if (!v.em || o.agora.getTime() - Date.parse(v.em) > VALIDADE_MS) return undefined;
  const t = simples(texto);
  if (NAO.test(t)) return "✅ Certo, não mudei nada.";
  const falta = v.pessoas === null && v.somar === null && !v.novoDia;
  if (falta && v.ids.length === 1) {
    const n = t.match(/^(?:para |pra )?(\d{1,3})(?: pessoas| lugares| pax)?$/);
    return n ? aplicar(db, clinicaId, chave, v.ids[0], { ...v, pessoas: +n[1] }, o) : undefined;
  }
  const sim = v.ids.length === 1 && SIM.test(t) && !/cancel/.test(t);
  const id = sim ? v.ids[0] : v.ids[numeroDaLista(t) - 1];
  return id && !/cancel/.test(t) ? aplicar(db, clinicaId, chave, id, v, o) : undefined;
}

/** O pedido de mudar, já lido pela IA. */
export async function pedirMudar(db: Db, clinicaId: string, chave: string, p: LeituraAnotar, o: OpcoesMudar): Promise<string> {
  const hoje = diaDe(o.agora, o.fuso);
  const m: Mudanca = { pessoas: p.pessoas, somar: p.somar ?? null, novoDia: p.novoDia ?? null };
  if (!p.nome) return `✋ ${o.quemTxt}mudar a reserva de *quem*? Mande o nome e o que muda (ex.: *Carla para 10 pessoas*).`;
  if (p.dia && p.dia < hoje) return `⚠️ ${diaNoGrupo(p.dia)} já passou. Não mudei nada.`;
  const base = await db
    .select()
    .from(reservas)
    .where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.teste, o.teste), inArray(reservas.status, ["confirmada", "chegou"]), gte(reservas.inicio, limitesDoDia(hoje, o.fuso).de)))
    .orderBy(asc(reservas.inicio), asc(reservas.criadoEm));
  const doNome = base.filter((r) => nomeBate(p.nome!, r.nome));
  const doDia = p.dia ? base.filter((r) => diaDe(r.inicio, o.fuso) === p.dia) : base;
  const certas = doDia.filter((r) => doNome.includes(r));
  if (certas.length === 1) return aplicar(db, clinicaId, chave, certas[0].id, m, o);
  const perguntar = async (l: Reserva[], titulo: string) => {
    const mostrar = l.slice(0, 20);
    await guardar(db, chave, { ...m, ids: mostrar.map((r) => r.id) }, o.agora);
    return [titulo, opcoes(mostrar, o.fuso), "Responda só o *número* da reserva, ou *não* para deixar."].join("\n\n");
  };
  if (certas.length) return perguntar(certas, `✋ ${o.quemTxt}qual delas é para mudar?`);
  if (doNome.length) return perguntar(doNome, `⚠️ Não achei *${p.nome}* em ${diaNoGrupo(p.dia!)}. Achei em outro dia:`);
  if (p.dia && doDia.length) return perguntar(doDia, `⚠️ Não achei *${p.nome}* em ${diaNoGrupo(p.dia)}. As reservas desse dia são:`);
  return `⚠️ Não achei reserva de *${p.nome}* ${p.dia ? `em ${diaNoGrupo(p.dia)}` : "de hoje em diante"}. Não mudei nada. Confira o nome e mande de novo.`;
}

/** Repetiu o mesmo pedido de outro jeito ("para 40" e logo "aumenta 5", de 35)? Então já está feito: não soma de novo. */
async function jaSomado(db: Db, r: Reserva, somar: number) {
  const l = await db
    .select({ dados: eventos.dados })
    .from(eventos)
    .where(and(eq(eventos.clinicaId, r.clinicaId), eq(eventos.tipo, "reserva"), gte(eventos.criadoEm, new Date(Date.now() - VALIDADE_MS))))
    .orderBy(desc(eventos.criadoEm));
  const u = l.map((x) => x.dados as DadosReserva).find((d) => d.reservaId === r.id);
  return u?.acao === "alterada" && !!u.mudadaPor && u.antes?.pessoas !== r.pessoas && (u.antes?.pessoas ?? 0) + somar === r.pessoas ? u.antes!.pessoas : null;
}

async function aplicar(db: Db, clinicaId: string, chave: string, id: string, m: Mudanca, o: OpcoesMudar): Promise<string> {
  const [r] = await db.select().from(reservas).where(and(eq(reservas.id, id), eq(reservas.clinicaId, clinicaId), eq(reservas.teste, o.teste)));
  if (!r || r.status === "cancelada") return "⚠️ Essa reserva foi cancelada. Não mudei nada.";
  if (m.pessoas === null && m.somar === null && !m.novoDia) {
    await guardar(db, chave, { ...m, ids: [id] }, o.agora);
    return [`✋ ${o.quemTxt}a reserva está assim:`, fichaReserva(r, o.fuso), "Para *quantas pessoas* muda? Responda só o número."].join("\n\n");
  }
  if (m.novoDia && m.novoDia < diaDe(o.agora, o.fuso)) return `⚠️ ${diaNoGrupo(m.novoDia)} já passou. Não mudei nada.`;
  if (m.pessoas === null && m.somar !== null) {
    const eram = await jaSomado(db, r, m.somar);
    if (eram !== null && !m.novoDia)
      return [`✅ Essa mudança *já está feita*: eram ${eram}, agora são *${pessoasTxt(r.pessoas)}*. Não somei de novo.`, fichaReserva(r, o.fuso), "Se for para mudar mais, mande o total (ex.: *para 50 pessoas*)."].join("\n\n");
  }
  const pessoas = m.pessoas ?? r.pessoas + (m.somar ?? 0);
  if (pessoas < 1) return `⚠️ A reserva de *${r.nome}* é de ${pessoasTxt(r.pessoas)}: não dá para tirar ${-(m.somar ?? 0)}. Não mudei nada. Para cancelar, peça para *cancelar*.`;
  const dia = m.novoDia ?? diaDe(r.inicio, o.fuso);
  const mudouDia = dia !== diaDe(r.inicio, o.fuso);
  if (pessoas === r.pessoas && !mudouDia) return [`✅ A reserva *já está assim*. Não mudei nada.`, fichaReserva(r, o.fuso)].join("\n\n");
  let nova: Reserva;
  try {
    nova = await alterarReserva(db, clinicaId, id, { pessoas, ...(mudouDia ? { inicio: inicioDoDia(dia, o.fuso)! } : {}) }, { agora: o.agora, forcar: true, mudadaPor: o.autor?.replace(/[*_~`\r\n]/g, "").trim().slice(0, 40) || "equipe" });
  } catch (e) {
    return `⚠️ Não mudei a reserva de *${r.nome}*: ${e instanceof Error ? e.message : "deu erro. Tente de novo."}`;
  }
  const { de, ate } = limitesDoDia(dia, o.fuso);
  const ocupados = (await ocupacaoPorDia(db, clinicaId, de, ate, o.fuso)).get(dia) ?? 0;
  const limite = lugaresDoDia(await lerConfigReservas(db, clinicaId), dia);
  const passou = !o.teste && ocupados > limite ? `⚠️ A noite passou do limite: ${ocupados} de ${limite} pessoas.` : null;
  const era = [mudouDia ? quandoNoGrupo(r.inicio, o.fuso) : null, pessoas !== r.pessoas ? pessoasTxt(r.pessoas) : null].filter(Boolean).join(", ");
  // no 🍽️ Reservas o aviso completo sai logo em seguida: aqui, só a confirmação
  if (o.curta) return [`✅ Reserva de *${r.nome}* mudada: era ${era}, agora é ${[mudouDia ? diaNoGrupo(dia) : null, pessoas !== r.pessoas ? pessoasTxt(pessoas) : null].filter(Boolean).join(", ")}.`, passou].filter(Boolean).join("\n\n");
  return [
    `🟡 ✅ *Reserva alterada!*${o.teste ? " (🧪 teste)" : ""}`,
    `${fichaReserva(nova, o.fuso)}\n↩️ Antes era: ${era}`,
    passou,
    o.temGrupoReservas === false ? "Está no painel (aba Reservas)." : "📣 O aviso já foi para o grupo 🍽️ Reservas.",
  ].filter(Boolean).join("\n\n");
}
