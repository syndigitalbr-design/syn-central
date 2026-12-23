import { and, asc, eq, gte, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, preferencias, reservas } from "@/db/schema";
import { lerInicio } from "./agenda-ia";
import { contarCusto } from "./ia-atendente";
import { custoDoUso, tokensEscritos, tokensLidos } from "./ia-modelos";
import { lerChave } from "./integracoes/chaves";
import { telefone as formatarTelefone } from "./formato";
import { DIAS_SEMANA, cancelarReserva, criarReserva, diaDe, diaNoGrupo, horaDe, lerConfigReservas, limitesDoDia, lugaresDoDia, ocupacaoPorDia, pessoasTxt, quandoNoGrupo } from "./reservas";
import { criarClienteIa, type ClienteIa } from "./simulador";

/**
 * GRUPO "ANOTAR RESERVAS" (22/12/2026, pedido do Matheus). Um grupo só para a equipe (garçons) lançar
 * reserva, separado do grupo 🍽️ Reservas (que fica só com os avisos, para todo mundo ler):
 *  - o garçom manda TEXTO ou ÁUDIO (o áudio é transcrito), do jeito que quiser;
 *  - a IA (Claude Sonnet) só separa os dados; quem grava e confere é o painel;
 *  - faltou dia, horário, pessoas ou nome (e o telefone, se a caixinha "pedir telefone" estiver marcada):
 *    a IA pergunta ali mesmo, e a resposta seguinte da MESMA pessoa completa a reserva (30 min);
 *  - completa: grava como reserva da equipe e responde "🟢 Reserva lançada"; o aviso oficial vai para o
 *    grupo 🍽️ Reservas com "✍️ Anotada por: Flávio";
 *  - CANCELAR (23/12/2026): "cancela a reserva da Carla de sexta" → a IA mostra qual achou e só cancela depois
 *    do "sim" da mesma pessoa (várias parecidas: ela escolhe o número);
 *  - assunto que não é reserva nova nem cancelamento: a IA não responde NADA (ela nunca conversa com a equipe).
 */
export type Parcial = { dia: string | null; hora: string | null; pessoas: number | null; nome: string | null; telefone: string | null; obs: string };
export type LeituraAnotar = Parcial & { assunto: "reserva" | "cancelar" | "outro" };
export type LerAnotacao = (p: { mensagem: string; pendente: Parcial | null; hoje: string; semana: string; clinicaId: string }) => Promise<LeituraAnotar | null>;

export const MODELO_ANOTAR = "claude-sonnet-5-5";
const VALIDADE_MS = 30 * 60_000;

/** As respostas do próprio sistema começam com estes sinais: nunca são lidas de novo. */
const DO_SISTEMA = /^\s*(🟢|🟡|🔴|✅|✋|🧪|🍽️|⚠️|🔒|🔓|📋|🙋|🆕|📅|✍️)/u;
export const ehDoSistema = (t: string) => DO_SISTEMA.test(t);

const SISTEMA = [
  "Você trabalha em silêncio para um restaurante. Lê UMA mensagem (escrita ou a transcrição de um áudio) que alguém da equipe mandou num grupo de WhatsApp usado só para lançar e cancelar reservas de mesa, e devolve os dados da reserva. Você nunca conversa: só devolve o JSON.",
  "Responda SÓ com este JSON, sem nada em volta:",
  '{"assunto": "reserva"|"cancelar"|"outro", "dia": "AAAA-MM-DD"|null, "hora": "HH:MM"|null, "pessoas": número|null, "nome": "..."|null, "telefone": "só dígitos"|null, "obs": "..."}',
  "Regras:",
  '- assunto = "reserva" quando a mensagem pede para lançar uma reserva nova OU traz um dado que falta na reserva pendente (veja "pendente": por exemplo a pessoa só responde "Carla" ou "20h" ou "15 99999-0000"). Qualquer outra coisa é "outro": conversa, piada, pergunta, recado da cozinha, bom dia, pedido para mudar uma reserva, lista de reservas.',
  '- assunto = "cancelar" SÓ quando a mensagem pede para cancelar, desmarcar ou tirar uma reserva, ou diz que o cliente desistiu ou não vem mais ("cancela a Carla de sexta", "a mesa do João de hoje desistiu"). Devolva só o que a mensagem disser da reserva a cancelar (nome, dia, hora, pessoas), sem juntar o pendente; o resto null. Cancelar outra coisa (pedido, pizza) é "outro".',
  '- Com "pendente": devolva a reserva COMPLETA, juntando o pendente com o que a mensagem nova traz (o novo corrige o antigo). Se a mensagem for claramente OUTRA reserva (outro nome e outro dia), ignore o pendente.',
  '- dia: entenda "hoje", "amanhã", "sexta" (a próxima, contando hoje), "dia 23" (deste mês, ou do próximo se já passou), "23/12", usando "hoje" e "diaDaSemanaDeHoje". Sem dia = null.',
  '- hora: "20h", "8 da noite", "oito e meia" → "20:00", "20:00", "20:30". Restaurante à noite: "8h" ou "às 8" = "20:00". Sem hora = null. Nunca invente.',
  "- pessoas: número de pessoas ou lugares (\"6 pax\", \"mesa pra seis\"). nome: em nome de quem é a reserva (nunca quem escreveu, a não ser que diga que é pra ele). telefone: só os dígitos, se tiver.",
  '- obs: o que importa para a mesa (aniversário, área, "lá fora", "bistrô", cadeirinha), curto. Sem nada = "".',
  "- Áudio transcrito pode ter erros e números por extenso (\"seis pessoas\", \"vinte horas\"): entenda.",
].join("\n");

const limpar = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.replace(/[\r\n*_~`]+/g, " ").trim().slice(0, max) : null);

/** Lê o JSON da IA com cuidado (qualquer coisa fora do formato vira null). */
export function lerLeituraJson(bruto: string): LeituraAnotar | null {
  const m = bruto.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, unknown>;
    const dia = limpar(j.dia, 10);
    const hora = limpar(j.hora, 5);
    const n = typeof j.pessoas === "number" ? j.pessoas : typeof j.pessoas === "string" && /^\d+$/.test(j.pessoas) ? +j.pessoas : null;
    return {
      assunto: j.assunto === "reserva" || j.assunto === "cancelar" ? j.assunto : "outro",
      dia: dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : null,
      hora: hora && /^([01]\d|2[0-3]):[0-5]\d$/.test(hora) ? hora : null,
      pessoas: n && Number.isInteger(n) && n > 0 && n < 2000 ? n : null,
      nome: limpar(j.nome, 80),
      telefone: limpar(j.telefone, 20)?.replace(/\D/g, "") || null,
      obs: limpar(j.obs, 200) ?? "",
    };
  } catch {
    return null;
  }
}

/** A leitura de verdade, pela API (entra no gasto do cliente; sem chave ou sem limite = não lê). */
export function criarLerAnotacao(db: Db, criar: (chave: string) => ClienteIa = criarClienteIa, chaveDe: (db: Db) => Promise<string | undefined> = (b) => lerChave(b, "ANTHROPIC_API_KEY")): LerAnotacao {
  return async (p) => {
    const [cfg] = await db.select({ limite: clinicaIa.limiteMensalCentavos, gasto: clinicaIa.gastoMesCentavos }).from(clinicaIa).where(eq(clinicaIa.clinicaId, p.clinicaId));
    const chave = await chaveDe(db);
    if (!chave || (cfg && cfg.limite > 0 && cfg.gasto >= cfg.limite)) return null;
    const r = await criar(chave).beta.messages.create(
      {
        model: MODELO_ANOTAR,
        max_tokens: 500,
        system: SISTEMA,
        messages: [{ role: "user", content: JSON.stringify({ hoje: p.hoje, diaDaSemanaDeHoje: p.semana, pendente: p.pendente, mensagem: p.mensagem.slice(0, 1500) }) }],
        output_config: { effort: "low" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { timeout: 20_000, maxRetries: 1 },
    );
    await contarCusto(db, p.clinicaId, Math.round((custoDoUso(MODELO_ANOTAR, r.usage) ?? 0) * 1_000_000), { tipo: "outro", modelo: MODELO_ANOTAR, entrada: tokensLidos(r.usage), saida: tokensEscritos(r.usage) });
    return lerLeituraJson(r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
  };
}

// ── "pedir o telefone do cliente" (a caixinha do painel) ──
const chaveTelefone = (clinicaId: string) => `anotar-telefone:${clinicaId}`;
export async function anotarPedeTelefone(db: Db, clinicaId: string) {
  const [p] = await db.select({ valor: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chaveTelefone(clinicaId)));
  return p?.valor === true;
}
export async function salvarAnotarPedeTelefone(db: Db, adminId: string | null, clinicaId: string, pedir: boolean) {
  await db
    .insert(preferencias)
    .values({ chave: chaveTelefone(clinicaId), valor: pedir, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: pedir, atualizadoEm: new Date(), atualizadoPor: adminId } });
}

// ── o que cada pessoa deixou pela metade (vale 30 min) ──
const chavePendente = (clinicaId: string, quem: string, teste: boolean) => `anotar-pendente:${clinicaId}:${teste ? "teste" : "real"}:${quem}`.slice(0, 200);
async function lerPendente(db: Db, chave: string, agora: Date): Promise<Parcial | null> {
  const [p] = await db.select({ valor: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave));
  const v = p?.valor as { parcial?: Parcial; em?: string } | undefined;
  if (!v?.parcial || !v.em || agora.getTime() - Date.parse(v.em) > VALIDADE_MS) return null;
  return v.parcial;
}
async function guardarPendente(db: Db, chave: string, parcial: Parcial | null, agora: Date) {
  if (!parcial) return db.delete(preferencias).where(eq(preferencias.chave, chave));
  const valor = { parcial, em: agora.toISOString() };
  await db.insert(preferencias).values({ chave, valor }).onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: agora } });
}

// ── cancelar pelo grupo (23/12/2026): o que a pessoa pediu para cancelar e ainda não confirmou (30 min) ──
const chaveCancelar = (clinicaId: string, quem: string, teste: boolean) => `anotar-cancelar:${clinicaId}:${teste ? "teste" : "real"}:${quem}`.slice(0, 200);
async function guardarCancelar(db: Db, chave: string, ids: string[], agora: Date) {
  if (!ids.length) return db.delete(preferencias).where(eq(preferencias.chave, chave));
  const valor = { ids, em: agora.toISOString() };
  await db.insert(preferencias).values({ chave, valor }).onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: agora } });
}
async function lerCancelar(db: Db, chave: string, agora: Date): Promise<string[]> {
  const [p] = await db.select({ valor: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave));
  const v = p?.valor as { ids?: string[]; em?: string } | undefined;
  return v?.ids && v.em && agora.getTime() - Date.parse(v.em) <= VALIDADE_MS ? v.ids : [];
}
const simples = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const SIM = /^(sim|s|ss|isso|isso mesmo|pode|pode sim|pode cancelar|sim pode cancelar|sim pode|confirmo|confirma|cancela|pode cancelar sim|sim cancela)$/;
const NAO = /^(nao|n|nao cancela|nao precisa|deixa|deixa quieto|esquece)$/;
const POR_EXTENSO = ["um", "dois", "tres", "quatro", "cinco", "seis", "sete", "oito"];
type LinhaReserva = typeof reservas.$inferSelect;
const linhaReserva = (r: LinhaReserva, fuso?: string) => `${quandoNoGrupo(r.inicio, fuso)} · ${pessoasTxt(r.pessoas)} · *${r.nome}*`;

/** A resposta a "é esta mesmo?" (sim, não ou o número da lista). undefined = não era resposta disso. */
async function responderCancelar(db: Db, clinicaId: string, chave: string, texto: string, o: { agora: Date; autor?: string | null; fuso?: string }): Promise<string | undefined> {
  const ids = await lerCancelar(db, chave, o.agora);
  if (!ids.length) return undefined;
  const t = simples(texto);
  if (NAO.test(t)) {
    await guardarCancelar(db, chave, [], o.agora);
    return "✅ Certo, não cancelei nada.";
  }
  const n = /^\d$/.test(t) ? +t : POR_EXTENSO.indexOf(t) + 1;
  const id = ids.length === 1 ? (SIM.test(t) ? ids[0] : undefined) : ids[n - 1];
  if (!id) return ids.length > 1 && (SIM.test(t) || /^\d+$/.test(t)) ? `✋ Qual delas? Responda só o número, de *1* a *${ids.length}*.` : undefined;
  await guardarCancelar(db, chave, [], o.agora);
  const [r] = await db.select().from(reservas).where(and(eq(reservas.id, id), eq(reservas.clinicaId, clinicaId)));
  if (!r || r.status !== "confirmada") return "✅ Essa reserva já não estava mais ativa. Não mudei nada.";
  const autor = o.autor?.replace(/[*_~`\r\n]/g, "").trim().slice(0, 40);
  await cancelarReserva(db, clinicaId, id, `cancelada pela equipe no grupo${autor ? ` (${autor})` : ""}`, { agora: o.agora });
  return [`🔴 *Reserva cancelada*${r.teste ? " (🧪 teste)" : ""}`, linhaReserva(r, o.fuso), "O lugar voltou a ficar livre. Se foi a casa que cancelou, avise o cliente."].join("\n");
}

/** Acha a reserva que a equipe quer cancelar e pergunta antes. Nunca cancela sem o "sim". */
async function pedirCancelar(db: Db, clinicaId: string, chave: string, p: LeituraAnotar, o: { agora: Date; fuso?: string; teste: boolean; quemTxt: string }): Promise<string> {
  if (!p.nome && !p.dia) return `✋ ${o.quemTxt}qual reserva é para cancelar? Mande o nome e o dia. Ex.: _cancelar a reserva da Carla de sexta_.`;
  const { de } = limitesDoDia(diaDe(o.agora, o.fuso), o.fuso);
  const ativas = await db
    .select()
    .from(reservas)
    .where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.status, "confirmada"), eq(reservas.teste, o.teste), gte(reservas.inicio, de)))
    .orderBy(asc(reservas.inicio));
  const palavras = simples(p.nome ?? "").split(" ").filter(Boolean);
  const doDia = p.dia ? ativas.filter((r) => diaDe(r.inicio, o.fuso) === p.dia) : ativas;
  let achadas = doDia.filter((r) => {
    const nome = simples(r.nome).split(" ");
    return palavras.every((x) => nome.some((y) => y === x || (x.length >= 3 && y.startsWith(x))));
  });
  // hora e pessoas só servem para escolher entre parecidas
  for (const bate of [(r: LinhaReserva) => !p.hora || horaDe(r.inicio, o.fuso) === p.hora, (r: LinhaReserva) => !p.pessoas || r.pessoas === p.pessoas]) {
    const menos = achadas.filter(bate);
    if (achadas.length > 1 && menos.length) achadas = menos;
  }
  if (!achadas.length) {
    await guardarCancelar(db, chave, [], o.agora);
    const outras = p.dia ? doDia.slice(0, 8) : [];
    return [
      `⚠️ Não achei reserva ativa${p.nome ? ` em nome de *${p.nome}*` : ""}${p.dia ? ` em ${diaNoGrupo(p.dia)}` : ""}. Não cancelei nada.`,
      outras.length ? `Nesse dia tem: ${outras.map((r) => r.nome).join(", ")}.` : null,
    ]
      .filter(Boolean)
      .join("\n");
  }
  if (achadas.length > 8) return `✋ ${o.quemTxt}achei ${achadas.length} reservas. Diga também o nome e o dia de quem cancelou.`;
  await guardarCancelar(db, chave, achadas.map((r) => r.id), o.agora);
  if (achadas.length === 1) return `✋ ${o.quemTxt}é para cancelar esta reserva?\n${linhaReserva(achadas[0], o.fuso)}\nResponda *sim* para cancelar ou *não* para deixar.`;
  return [`✋ ${o.quemTxt}achei ${achadas.length} reservas. Qual é para cancelar?`, ...achadas.map((r, i) => `*${i + 1}* · ${linhaReserva(r, o.fuso)}`), "Responda só o *número*, ou *não* para deixar."].join("\n");
}

const ddmm = (dia: string) => `${dia.slice(8)}/${dia.slice(5, 7)}`;
const juntarE = (l: string[]) => l.join(", ").replace(/, ([^,]*)$/, " e $1");

/**
 * Uma mensagem no grupo Anotar reservas → a resposta para o grupo, ou null (a IA fica quieta).
 * `quem` = quem escreveu (número ou nome), para juntar as mensagens da mesma pessoa.
 */
export async function anotarReserva(
  db: Db,
  clinicaId: string,
  texto: string,
  o: { agora: Date; quem: string; autor?: string | null; teste?: boolean; ler?: LerAnotacao; temGrupoReservas?: boolean },
): Promise<string | null> {
  const t = texto.trim();
  if (t.length < 1 || ehDoSistema(t)) return null;
  const teste = !!o.teste;
  const [c] = await db.select({ nome: clinicas.nome, fuso: clinicaIa.agendaFuso }).from(clinicas).leftJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id)).where(eq(clinicas.id, clinicaId));
  const fuso = c?.fuso ?? undefined;
  const hoje = diaDe(o.agora, fuso);
  const chave = chavePendente(clinicaId, o.quem, teste);
  const quemTxt = o.autor ? `*${o.autor.replace(/[*_~`\r\n]/g, "").slice(0, 40)}*, ` : "";
  const cancelar = chaveCancelar(clinicaId, o.quem, teste);
  const respondeu = await responderCancelar(db, clinicaId, cancelar, t, { agora: o.agora, autor: o.autor, fuso });
  if (respondeu !== undefined) return respondeu;
  const pendente = await lerPendente(db, chave, o.agora);
  const ler = o.ler ?? criarLerAnotacao(db);
  const p = await ler({ mensagem: t, pendente, hoje, semana: DIAS_SEMANA[new Date(`${hoje}T12:00:00Z`).getUTCDay()], clinicaId }).catch((e) => {
    console.error("[anotar reservas]", e instanceof Error ? e.message : e);
    return null;
  });
  // a IA não leu (sem chave, limite de gasto do mês acabou, fora do ar): avisa, para ninguém achar que lançou
  if (!p) return "⚠️ Não consegui ler esta mensagem agora. Se for uma reserva, mande de novo daqui a 1 minuto ou lance pelo painel (aba Reservas).";
  if (p.assunto === "cancelar") {
    // "cancela" no meio de uma reserva ainda não lançada: desiste dela
    if (!p.nome && !p.dia && pendente) {
      await guardarPendente(db, chave, null, o.agora);
      return "✅ Certo, não vou lançar essa reserva.";
    }
    return pedirCancelar(db, clinicaId, cancelar, p, { agora: o.agora, fuso, teste, quemTxt });
  }
  if (p.assunto !== "reserva") return null;
  await guardarCancelar(db, cancelar, [], o.agora);

  const pedeTelefone = await anotarPedeTelefone(db, clinicaId);
  const inicio = p.dia && p.hora ? lerInicio(`${p.dia} ${p.hora}`, fuso) : null;
  const passou = !!inicio && inicio.getTime() < o.agora.getTime() - 30 * 60_000;
  const falta = [
    (!p.dia || passou) && "o dia",
    !p.hora && "o horário",
    !p.pessoas && "quantas pessoas",
    !p.nome && "o nome de quem reserva",
    pedeTelefone && !p.telefone && "o telefone do cliente",
  ].filter(Boolean) as string[];
  if (falta.length) {
    const parcial: Parcial = { ...p, dia: passou ? null : p.dia };
    await guardarPendente(db, chave, parcial, o.agora);
    const tenho = [parcial.dia && `${diaNoGrupo(parcial.dia)}${parcial.hora ? ` às ${parcial.hora}` : ""}`, !parcial.dia && parcial.hora && `às ${parcial.hora}`, parcial.pessoas && pessoasTxt(parcial.pessoas), parcial.nome, parcial.telefone && formatarTelefone(parcial.telefone)].filter(Boolean);
    return [
      `✋ ${quemTxt}para lançar a reserva falta ${juntarE(falta.map((f) => `*${f}*`))}.`,
      passou ? `(${ddmm(p.dia!)} às ${p.hora} já passou.)` : null,
      tenho.length ? `Já anotei: ${tenho.join(" · ")}` : null,
      "Pode mandar só o que falta, por escrito ou por áudio.",
    ]
      .filter(Boolean)
      .join("\n");
  }

  await guardarPendente(db, chave, null, o.agora);
  const nome = p.nome!;
  const [ja] = await db
    .select({ id: reservas.id })
    .from(reservas)
    .where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.nome, nome), eq(reservas.inicio, inicio!), ne(reservas.status, "cancelada"), eq(reservas.teste, teste)));
  if (ja) return `✅ Essa reserva já estava lançada: *${nome}*, ${quandoNoGrupo(inicio!, fuso)}. Não lancei outra.`;

  const cfg = await lerConfigReservas(db, clinicaId);
  const r = await criarReserva(
    db,
    clinicaId,
    { inicio: inicio!, pessoas: p.pessoas!, nome, telefone: p.telefone ?? "", obs: p.obs, origem: "grupo", forcar: true, teste, anotadaPor: o.autor?.trim().slice(0, 40) || undefined },
    { agora: o.agora },
  );
  const { de, ate } = limitesDoDia(diaDe(r.inicio, fuso), fuso);
  const ocupados = (await ocupacaoPorDia(db, clinicaId, de, ate, fuso)).get(diaDe(r.inicio, fuso)) ?? 0;
  const limite = lugaresDoDia(cfg, diaDe(r.inicio, fuso));
  return [
    `🟢 ✅ *Reserva lançada!*${teste ? " (🧪 teste)" : ""}`,
    `📅 ${quandoNoGrupo(r.inicio, fuso)}`,
    `👥 ${pessoasTxt(r.pessoas)} · 🙋 *${r.nome}*`,
    r.telefone ? `📞 ${formatarTelefone(r.telefone)}` : null,
    r.obs ? `📝 ${r.obs}` : null,
    !teste && ocupados > limite ? `⚠️ A noite passou do limite: ${ocupados} de ${limite} pessoas.` : null,
    o.temGrupoReservas === false ? "Está no painel (aba Reservas). Ainda não existe o grupo 🍽️ Reservas para receber o aviso." : "📣 O aviso já foi para o grupo 🍽️ Reservas.",
  ]
    .filter(Boolean)
    .join("\n");
}
