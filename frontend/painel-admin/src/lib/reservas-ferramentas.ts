import { pedirAvisosAgora } from "./avisos-agora";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, eventos, reservas } from "@/db/schema";
import { lerInicio, quandoLegivel } from "./agenda-ia";
import type { FerramentaIa, ResultadoFerramenta } from "./agenda-ferramentas";
import {
  alterarReserva,
  cancelarReserva,
  criarReserva,
  iaReserva,
  type Simulacao,
  lerConfigReservas,
  pessoasTxt,
  SemLugar,
  textoAvisoLotado,
  reservaPorCodigo,
  reservasDoContato,
  textoDisponibilidade,
  type Reserva,
} from "./reservas";

/**
 * A IA RESERVA DE VERDADE (18/12/2026, Rocks Pizzaria). Igual à agenda real (agenda-ferramentas.ts):
 * a IA chama `reservar_mesa`, o painel confere as regras e a lotação NA HORA, grava e só então
 * responde RESERVADO. Ela só confirma para a pessoa depois disso. Lotou = ERRO, e ela oferece outro dia.
 * Na conversa de teste, a reserva é gravada como TESTE (aparece com 🧪 e não ocupa lugar).
 */
export const FERRAMENTAS_RESERVA: FerramentaIa[] = [
  {
    name: "ver_reservas_livres",
    description: "Consulta AGORA os lugares livres para reserva de mesa. Com `data`, só aquele dia; sem, os próximos dias. Também mostra as reservas que esta pessoa já tem.",
    input_schema: { type: "object", properties: { data: { type: "string", description: "Dia no formato AAAA-MM-DD (opcional)." } } },
  },
  {
    name: "reservar_mesa",
    description:
      "FAZ DE VERDADE a reserva de mesa. Use assim que tiver dia, hora, número de pessoas e nome. Só depois de esta ferramenta responder RESERVADO você pode dizer que está reservado. Se responder ERRO, NÃO diga que reservou.",
    input_schema: {
      type: "object",
      properties: {
        inicio: { type: "string", description: "Dia e hora no formato AAAA-MM-DD HH:MM (horário da empresa)." },
        pessoas: { type: "integer", description: "Quantas pessoas (só o número)." },
        nome: { type: "string", description: "Nome de quem reserva. Se o nome já está em \"Sobre a pessoa desta conversa\", use esse." },
        obs: { type: "string", description: "Observação que a pessoa deu (aniversário, cadeirinha, área preferida). Vazio se nada." },
      },
      required: ["inicio", "pessoas", "nome"],
    },
  },
  {
    name: "alterar_reserva",
    description: "Muda a reserva que a pessoa JÁ TEM (dia/hora, pessoas ou observação). Use depois de ela confirmar a mudança. Muda a próxima reserva dela.",
    input_schema: {
      type: "object",
      properties: {
        reserva: { type: "string", description: "Dia e hora AAAA-MM-DD HH:MM da reserva que vai mudar, se a pessoa tiver mais de uma (opcional)." },
        novo_inicio: { type: "string", description: "Novo dia e hora AAAA-MM-DD HH:MM (opcional)." },
        pessoas: { type: "integer", description: "Novo número de pessoas (opcional)." },
        obs: { type: "string", description: "Nova observação (opcional)." },
      },
    },
  },
  {
    name: "cancelar_reserva",
    description: "Cancela a reserva da pessoa. Use só depois de ela confirmar que quer cancelar (pergunte antes se prefere mudar o dia).",
    input_schema: {
      type: "object",
      properties: { reserva: { type: "string", description: "Dia e hora AAAA-MM-DD HH:MM da reserva que vai cancelar, se a pessoa tiver mais de uma (opcional)." }, motivo: { type: "string", description: "Motivo em poucas palavras." } },
      required: ["motivo"],
    },
  },
];

export const BLOCO_RESERVAS_FERRAMENTAS = [
  "RESERVAS DE MESA (regra fixa da SYN).",
  "Escopo: para reserva de mesa (dias, horários, lugares, reservar, mudar ou cancelar), siga este bloco e a lista \"Reservas consultadas agora\" que vem no fim. Para o resto (jeito de falar, cardápio, preços, dúvidas), siga as instruções da empresa. Se as instruções da empresa tiverem uma regra de reserva mais rígida (ex.: grupos grandes falam com a equipe), respeite essa regra.",
  "1. Para reservar você precisa de: dia, horário, quantas pessoas e o nome. Peça de uma vez só o que falta e nunca pergunte o que a pessoa já disse. Observação (aniversário, cadeirinha, área) é opcional: anote se ela falar, não precisa perguntar.",
  "2. Nunca diga que tem lugar sem conferir: use a lista \"Reservas consultadas agora\" ou ver_reservas_livres com a data.",
  "3. Se algum dado ficou em dúvida (ex.: \"sábado\" sem dizer qual, \"umas 8\"), confirme antes numa frase curta. Com tudo claro e a pessoa querendo reservar, chame reservar_mesa NA MESMA resposta.",
  "4. Não escreva \"reservado\", \"confirmado\", \"garantido\" nem \"está feito\" antes de a ferramenta responder RESERVADO. Depois, confirme numa frase curta com dia, hora, pessoas e nome. Se as instruções da empresa tiverem uma frase pronta para confirmar a reserva, use essa frase.",
  "5. Se a ferramenta der ERRO (dia fechado, fora do horário), não diga que reservou: explique em uma frase e ofereça outro horário ou dia com lugar.",
  "6. Mudar: alterar_reserva. Cancelar: cancelar_reserva (antes, pergunte se prefere mudar o dia).",
  "7. Mensagens curtas. Nunca fale de ferramentas, sistema, códigos ou números internos: a reserva NÃO tem código para a pessoa. Para mudar ou cancelar, ela só precisa avisar por aqui.",
  "8. Memória: uma marca [[SYN:FEITO|...]] no fim de uma mensagem SUA anterior é o registro do que você fez de verdade (por exemplo, reservou). Se a pessoa pedir para confirmar, confirme. Nunca escreva essa marca.",
  "9. Reserve EXATAMENTE o dia e a hora que a pessoa pediu (\"hoje\" é a data de hoje). Se não der (dia fechado, fora do horário), explique e PERGUNTE se ela quer outro dia ou horário. Nunca reserve um dia ou hora diferente sem a pessoa dizer sim.",
  "10. A mesma pessoa pode fazer mais de uma reserva (ex.: \"mais uma mesa no nome do João\"): pedido novo = reservar_mesa de novo, sem mexer na que já existe. Só use alterar_reserva quando ela pedir para MUDAR uma reserva.",
  "11. \"Reservas desta pessoa agora\" (no fim) é a verdade, lida agora. Se uma mensagem sua antiga disse outra coisa, siga a lista sem comentar: nunca fale de correção, erro, registro ou sistema. Não repita as reservas dela a cada mensagem; fale delas só se ela perguntar ou se for preciso.",
  "12. Mesa grande: se reservar_mesa responder PASSADO AO RESPONSÁVEL, a reserva NÃO foi feita: diga só que anotou e que o responsável vai confirmar. Peça antes o que faltar (dia, horário, pessoas, nome) e chame reservar_mesa mesmo para grupos grandes: é ela que avisa o responsável.",
  "13. Dia LOTADO ou com menos lugares do que a pessoa precisa: não recuse e não encerre. Peça só o que faltar (horário, pessoas, nome) e chame reservar_mesa mesmo assim: é ela que chama o responsável. Quando ela responder DIA LOTADO, PASSADO AO RESPONSÁVEL, diga numa frase que as reservas desse dia já estão completas e que você chamou o responsável, que vai responder por aqui. Nunca prometa que vai ter mesa. Isto vale mesmo que as instruções da empresa digam outra coisa sobre dia completo.",
].join("\n");

export const ROTULO_RESERVAS = "Reservas consultadas agora (lugares livres por dia):";

/** O bloco do fim do `system`: os próximos dias com lugar (só com reservas ligadas). */
export async function blocoReservasLivres(db: Db, clinicaId: string, agora: Date, simulacao: Simulacao = false) {
  if (!iaReserva(await lerConfigReservas(db, clinicaId), simulacao)) return "";
  return [ROTULO_RESERVAS, ...(await textoDisponibilidade(db, clinicaId, agora, 14))].join("\n");
}

export type ContextoReserva = {
  clinicaId: string;
  contatoId: string | null;
  conversaId: string | null;
  telefone: string;
  agora: Date;
  fuso?: string;
  /** Conversa de teste: grava como TESTE (não ocupa lugar). */
  simulacao?: Simulacao;
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const inteiro = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN);
// 21/12/2026 (Matheus: "por que a IA jogou o código de cancelar pro cliente?"): o código da reserva é só
// da equipe (é o "cancelar 4821" do grupo). A IA nem vê o código, então não tem como repassar.
const resumo = (r: Pick<Reserva, "inicio" | "pessoas" | "nome">, fuso?: string) => `${quandoLegivel(r.inicio, fuso)}, mesa para ${pessoasTxt(r.pessoas)}, em nome de ${r.nome}`;

/** As reservas ativas "desta pessoa" (no teste: as de teste das últimas 6 h). */
async function minhas(db: Db, c: ContextoReserva): Promise<Reserva[]> {
  if (c.contatoId) return reservasDoContato(db, c.clinicaId, c.contatoId, c.agora);
  if (!c.simulacao) return [];
  return db
    .select()
    .from(reservas)
    .where(and(eq(reservas.clinicaId, c.clinicaId), eq(reservas.teste, true), isNull(reservas.contatoId), eq(reservas.status, "confirmada"), gte(reservas.criadoEm, new Date(c.agora.getTime() - 6 * 3600_000))))
    .orderBy(desc(reservas.criadoEm));
}

async function qual(db: Db, c: ContextoReserva, codigo: string, quando = "") {
  const l = await minhas(db, c);
  const em = quando ? lerInicio(quando, c.fuso) : null;
  if (em) return l.find((r) => r.inicio.getTime() === em.getTime()) ?? null;
  if (codigo) return l.find((r) => r.codigo === codigo) ?? (c.simulacao ? null : await reservaPorCodigo(db, c.clinicaId, codigo, c.agora).then((r) => (r && r.contatoId === c.contatoId ? r : null)));
  return l[0] ?? null;
}

async function livresPerto(db: Db, c: ContextoReserva, dia?: string) {
  const l = await textoDisponibilidade(db, c.clinicaId, c.agora, 7, undefined);
  const extra = dia ? await textoDisponibilidade(db, c.clinicaId, c.agora, 1, dia).catch(() => []) : [];
  return [...extra, ...l.filter((x) => !extra.includes(x))].slice(0, 8).join("\n");
}

/**
 * MESA GRANDE (21/12/2026, pedido do Matheus para a Rock's): acima do máximo por reserva, a IA NÃO reserva.
 * O próprio painel avisa o responsável no grupo de avisos (evento "transferencia", com dia, hora, pessoas e
 * nome) e a IA só diz que o responsável vai confirmar. Não depende de a IA lembrar de escrever a marca.
 */
async function passarMesaGrande(db: Db, c: ContextoReserva, d: { inicio: Date; pessoas: number; nome: string; obs?: string }, max: number): Promise<ResultadoFerramenta> {
  const quando = quandoLegivel(d.inicio, c.fuso);
  if (!c.simulacao && c.conversaId) {
    const { aguardandoEquipe } = await import("./ia-atendente");
    if (!(await aguardandoEquipe(db, c.conversaId, c.agora))) {
      await db.insert(eventos).values({
        clinicaId: c.clinicaId,
        conversaId: c.conversaId,
        tipo: "transferencia",
        dados: { motivo: `Mesa grande: ${pessoasTxt(d.pessoas)}`, origem: "ia", mesaGrande: { quando, pessoas: d.pessoas, nome: d.nome, obs: d.obs ?? "" } },
      });
      pedirAvisosAgora();
    }
  }
  return {
    ok: true,
    acao: "passou_responsavel",
    texto: `NÃO RESERVADO, PASSADO AO RESPONSÁVEL${c.simulacao ? " (TESTE)" : ""}: mesa para ${pessoasTxt(d.pessoas)} (a IA reserva até ${pessoasTxt(max)}), ${quando}, em nome de ${d.nome || "(sem nome)"}. O responsável já foi avisado e vai confirmar com a pessoa por aqui. Diga isso numa frase curta: anotou o pedido e o responsável vai confirmar. Não diga que está reservado, não ofereça outro dia e não escreva a marca EQUIPE.`,
  };
}

/**
 * DIA LOTADO (22/12/2026, pedido do Matheus para a Rock's): não cabe mais no limite do dia. A IA não
 * reserva, chama o responsável e o grupo recebe um aviso próprio. Pedir de novo o mesmo dia e hora não
 * repete o aviso (24 h). No teste, o aviso só aparece no grupo simulado.
 */
async function passarLotado(db: Db, c: ContextoReserva, d: { inicio: Date; pessoas: number; nome: string; obs?: string }, e: SemLugar): Promise<ResultadoFerramenta> {
  const lotado = { quando: quandoLegivel(d.inicio, c.fuso), pessoas: d.pessoas, nome: d.nome, obs: d.obs ?? "", ocupados: e.ocupados, limite: e.limite };
  if (c.simulacao) {
    const [cl] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, c.clinicaId));
    const { avisarNoGrupoSimulado } = await import("./reservas-teste");
    avisarNoGrupoSimulado(c.clinicaId, textoAvisoLotado(lotado, { cliente: cl?.nome ?? "", teste: true }));
  } else if (c.conversaId) {
    const [ja] = await db
      .select({ id: eventos.id })
      .from(eventos)
      .where(and(eq(eventos.conversaId, c.conversaId), eq(eventos.tipo, "transferencia"), gte(eventos.criadoEm, new Date(c.agora.getTime() - 24 * 3600_000)), sql`${eventos.dados}->'lotado'->>'quando' = ${lotado.quando}`, sql`${eventos.dados}->'lotado'->>'pessoas' = ${String(lotado.pessoas)}`))
      .limit(1);
    if (!ja) {
      await db.insert(eventos).values({ clinicaId: c.clinicaId, conversaId: c.conversaId, tipo: "transferencia", dados: { motivo: `Dia lotado: ${lotado.quando}, ${pessoasTxt(d.pessoas)}`, origem: "ia", lotado } });
      pedirAvisosAgora();
    }
  }
  return {
    ok: true,
    acao: "passou_responsavel",
    texto: `DIA LOTADO, PASSADO AO RESPONSÁVEL${c.simulacao ? " (TESTE)" : ""}: ${lotado.quando}, mesa para ${pessoasTxt(d.pessoas)}, em nome de ${d.nome || "(sem nome)"}. NADA foi reservado nem mudado. O responsável já foi avisado. Diga numa frase curta que as reservas desse dia já estão completas e que você chamou o responsável, que vai responder por aqui. Não prometa mesa, não diga números e não escreva a marca EQUIPE.`,
  };
}

export async function executarReserva(db: Db, c: ContextoReserva, nome: string, e: Record<string, unknown>): Promise<ResultadoFerramenta> {
  try {
    if (nome === "ver_reservas_livres") {
      const dia = /^\d{4}-\d{2}-\d{2}$/.test(str(e.data, 10)) ? str(e.data, 10) : undefined;
      const livres = await textoDisponibilidade(db, c.clinicaId, c.agora, 14, dia);
      const dela = await minhas(db, c);
      return { ok: true, texto: [...livres, dela.length ? `Reservas desta pessoa: ${dela.map((r) => resumo(r, c.fuso)).join("; ")}` : "Esta pessoa não tem reserva."].join("\n") };
    }
    if (nome === "reservar_mesa") {
      const inicio = lerInicio(str(e.inicio, 20), c.fuso);
      if (!inicio) return { ok: false, texto: "ERRO: a data precisa estar no formato AAAA-MM-DD HH:MM. Nada foi reservado." };
      const pessoas = inteiro(e.pessoas);
      const cfg = await lerConfigReservas(db, c.clinicaId);
      if (Number.isInteger(pessoas) && pessoas > cfg.maxPorReserva) return passarMesaGrande(db, c, { inicio, pessoas, nome: str(e.nome, 80), obs: str(e.obs, 300) }, cfg.maxPorReserva);
      if (c.simulacao) {
        // no teste a pessoa é sempre a mesma: a mesma reserva repetida não vira outra
        const igual = (await minhas(db, c)).find((r) => r.inicio.getTime() === inicio.getTime() && r.pessoas === pessoas);
        if (igual) return { ok: true, acao: "reservou", texto: `RESERVADO (TESTE, não ocupa lugar): ${resumo(igual, c.fuso)}. Agora confirme para a pessoa.` };
      }
      const r = await criarReserva(
        db,
        c.clinicaId,
        { inicio, pessoas, nome: str(e.nome, 80), obs: str(e.obs, 300), telefone: c.simulacao ? "" : c.telefone, contatoId: c.contatoId, conversaId: c.conversaId, origem: "ia", teste: !!c.simulacao },
        { agora: c.agora },
      ).catch((err) => {
        if (err instanceof SemLugar) return err;
        throw err;
      });
      if (r instanceof SemLugar) return passarLotado(db, c, { inicio, pessoas, nome: str(e.nome, 80), obs: str(e.obs, 300) }, r);
      return { ok: true, acao: "reservou", texto: `RESERVADO de verdade${r.teste ? " (TESTE, não ocupa lugar)" : ""}: ${resumo(r, c.fuso)}. Agora confirme para a pessoa.` };
    }
    if (nome === "alterar_reserva") {
      const r = await qual(db, c, str(e.codigo, 8), str(e.reserva, 20));
      if (!r) return { ok: false, texto: "ERRO: esta pessoa não tem reserva. Para uma nova, use reservar_mesa." };
      const novo = str(e.novo_inicio, 20) ? lerInicio(str(e.novo_inicio, 20), c.fuso) : undefined;
      if (novo === null) return { ok: false, texto: "ERRO: a nova data precisa estar no formato AAAA-MM-DD HH:MM. Nada mudou." };
      const pessoas = e.pessoas === undefined || e.pessoas === null || e.pessoas === "" ? undefined : inteiro(e.pessoas);
      const cfg = await lerConfigReservas(db, c.clinicaId);
      if (pessoas !== undefined && Number.isInteger(pessoas) && pessoas > cfg.maxPorReserva) return passarMesaGrande(db, c, { inicio: novo ?? r.inicio, pessoas, nome: r.nome, obs: "quer aumentar uma reserva que já existe" }, cfg.maxPorReserva);
      const x = await alterarReserva(db, c.clinicaId, r.id, { inicio: novo, pessoas, obs: typeof e.obs === "string" ? str(e.obs, 300) : undefined }, { agora: c.agora }).catch((err) => {
        if (err instanceof SemLugar) return err;
        throw err;
      });
      if (x instanceof SemLugar) return passarLotado(db, c, { inicio: novo ?? r.inicio, pessoas: pessoas ?? r.pessoas, nome: r.nome, obs: `já tem reserva (${resumo(r, c.fuso)}) e quer mudar` }, x);
      return { ok: true, acao: "alterou_reserva", texto: `RESERVA ALTERADA: ${resumo(x, c.fuso)}. Agora confirme para a pessoa.` };
    }
    if (nome === "cancelar_reserva") {
      const r = await qual(db, c, str(e.codigo, 8), str(e.reserva, 20));
      if (!r) return { ok: false, texto: "ERRO: esta pessoa não tem reserva para cancelar." };
      await cancelarReserva(db, c.clinicaId, r.id, str(e.motivo, 160) || "cancelou pelo WhatsApp", { agora: c.agora });
      return { ok: true, acao: "cancelou_reserva", texto: `RESERVA CANCELADA: ${resumo(r, c.fuso)}. Agora confirme para a pessoa.` };
    }
    return { ok: false, texto: `ERRO: ferramenta desconhecida (${nome}).` };
  } catch (err) {
    const motivo = err instanceof Error ? err.message : "erro";
    const dia = typeof e.inicio === "string" ? e.inicio.slice(0, 10) : typeof e.novo_inicio === "string" ? e.novo_inicio.slice(0, 10) : undefined;
    return { ok: false, texto: `ERRO: ${motivo} Nada foi reservado nem mudado. Dias com lugar:\n${await livresPerto(db, c, dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : undefined).catch(() => "")}` };
  }
}

/** As ferramentas de reserva deste cliente, ou null se ele não usa reservas. */
export async function ferramentasDeReserva(db: Db, clinicaId: string, o: Omit<ContextoReserva, "clinicaId" | "fuso">) {
  if (!iaReserva(await lerConfigReservas(db, clinicaId), o.simulacao)) return null;
  const [ia] = await db.select({ fuso: clinicaIa.agendaFuso }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const ctx: ContextoReserva = { ...o, clinicaId, fuso: ia?.fuso };
  return { lista: FERRAMENTAS_RESERVA, executar: (nome: string, entrada: Record<string, unknown>) => executarReserva(db, ctx, nome, entrada) };
}

/**
 * O que esta pessoa tem reservado AGORA (21/12/2026, bug da Rock's: a IA inventou uma "correção" e
 * marcou outro dia). Vai no fim do system a cada resposta, lido do banco na hora: a IA sempre sabe o
 * que está gravado de verdade, igual ao que aparece no painel e no grupo.
 */
export async function blocoReservasDaPessoa(db: Db, clinicaId: string, o: Omit<ContextoReserva, "clinicaId" | "fuso">) {
  if (!iaReserva(await lerConfigReservas(db, clinicaId), o.simulacao)) return "";
  const [ia] = await db.select({ fuso: clinicaIa.agendaFuso }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const l = await minhas(db, { ...o, clinicaId, fuso: ia?.fuso });
  return ["Reservas desta pessoa agora (lidas agora do sistema):", ...(l.length ? l.map((r) => `- ${resumo(r, ia?.fuso)}${r.obs ? ` (${r.obs})` : ""}`) : ["- nenhuma"])].join("\n");
}

type Ferr = { lista: FerramentaIa[]; executar: (nome: string, entrada: Record<string, unknown>) => Promise<ResultadoFerramenta> };
/** Agenda + reservas juntas para a IA (cada ferramenta vai para quem a conhece). */
export function juntarFerramentas(...fs: (Ferr | null)[]): Ferr | null {
  const l = fs.filter((f): f is Ferr => !!f);
  if (!l.length) return null;
  if (l.length === 1) return l[0];
  return {
    lista: l.flatMap((f) => f.lista),
    executar: (nome, entrada) => (l.find((f) => f.lista.some((t) => t.name === nome)) ?? l[0]).executar(nome, entrada),
  };
}
