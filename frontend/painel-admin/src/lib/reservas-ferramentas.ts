import { and, desc, eq, gte, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, reservas } from "@/db/schema";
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
    description: "Muda a reserva que a pessoa JÁ TEM (dia/hora, pessoas ou observação). Use depois de ela confirmar a mudança. Sem código, muda a próxima reserva dela.",
    input_schema: {
      type: "object",
      properties: {
        codigo: { type: "string", description: "Código de 4 números da reserva (opcional)." },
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
      properties: { codigo: { type: "string", description: "Código da reserva (opcional)." }, motivo: { type: "string", description: "Motivo em poucas palavras." } },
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
  "4. Não escreva \"reservado\", \"confirmado\", \"garantido\" nem \"está feito\" antes de a ferramenta responder RESERVADO. Depois, confirme numa frase: dia, hora, pessoas, nome e o código da reserva.",
  "5. Se a ferramenta der ERRO (lotado, dia fechado, fora do horário), não diga que reservou: explique em uma frase e ofereça outro horário ou dia com lugar.",
  "6. Mudar: alterar_reserva. Cancelar: cancelar_reserva (antes, pergunte se prefere mudar o dia).",
  "7. Mensagens curtas. Nunca fale de ferramentas, sistema ou código interno, só do código da reserva.",
  "8. Memória: uma marca [[SYN:FEITO|...]] no fim de uma mensagem SUA anterior é o registro do que você fez de verdade (por exemplo, reservou). Se a pessoa pedir para confirmar, confirme. Nunca escreva essa marca.",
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
const resumo = (r: Pick<Reserva, "inicio" | "pessoas" | "nome" | "codigo">, fuso?: string) => `${quandoLegivel(r.inicio, fuso)}, mesa para ${pessoasTxt(r.pessoas)}, em nome de ${r.nome}, código ${r.codigo}`;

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

async function qual(db: Db, c: ContextoReserva, codigo: string) {
  const l = await minhas(db, c);
  if (codigo) return l.find((r) => r.codigo === codigo) ?? (c.simulacao ? null : await reservaPorCodigo(db, c.clinicaId, codigo, c.agora).then((r) => (r && r.contatoId === c.contatoId ? r : null)));
  return l[0] ?? null;
}

async function livresPerto(db: Db, c: ContextoReserva, dia?: string) {
  const l = await textoDisponibilidade(db, c.clinicaId, c.agora, 7, undefined);
  const extra = dia ? await textoDisponibilidade(db, c.clinicaId, c.agora, 1, dia).catch(() => []) : [];
  return [...extra, ...l.filter((x) => !extra.includes(x))].slice(0, 8).join("\n");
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
      );
      return { ok: true, acao: "reservou", texto: `RESERVADO de verdade${r.teste ? " (TESTE, não ocupa lugar)" : ""}: ${resumo(r, c.fuso)}. Agora confirme para a pessoa.` };
    }
    if (nome === "alterar_reserva") {
      const r = await qual(db, c, str(e.codigo, 8));
      if (!r) return { ok: false, texto: "ERRO: esta pessoa não tem reserva (ou o código não é dela). Para uma nova, use reservar_mesa." };
      const novo = str(e.novo_inicio, 20) ? lerInicio(str(e.novo_inicio, 20), c.fuso) : undefined;
      if (novo === null) return { ok: false, texto: "ERRO: a nova data precisa estar no formato AAAA-MM-DD HH:MM. Nada mudou." };
      const pessoas = e.pessoas === undefined || e.pessoas === null || e.pessoas === "" ? undefined : inteiro(e.pessoas);
      const x = await alterarReserva(db, c.clinicaId, r.id, { inicio: novo, pessoas, obs: typeof e.obs === "string" ? str(e.obs, 300) : undefined }, { agora: c.agora });
      return { ok: true, acao: "alterou_reserva", texto: `RESERVA ALTERADA: ${resumo(x, c.fuso)}. Agora confirme para a pessoa.` };
    }
    if (nome === "cancelar_reserva") {
      const r = await qual(db, c, str(e.codigo, 8));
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
