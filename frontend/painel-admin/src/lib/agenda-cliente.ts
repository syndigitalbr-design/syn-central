import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, contatos, conversas, eventos } from "@/db/schema";
import { contaAgendaDoCliente } from "./agenda-conta";
import { agendarLembrete, cancelarLembrete, horariosDoContato } from "./agenda-contato";
import { esquecerAgenda, fusoDoCliente, lembrarEventos, quandoLegivel } from "./agenda-ia";
import type { ContaAgenda, EventoDaAgenda } from "./integracoes/google";

/**
 * AGENDA DO CLIENTE NO PAINEL (03/12/2026, pedido do Matheus). O calendário do admin (aba Agenda do
 * cliente) e do painel do cliente (menu Agenda) mostram a agenda real do Google do cliente e deixam
 * criar, mover, editar e apagar. Os horários marcados pela IA aparecem com o nome do contato.
 * Quando um horário da IA muda (pelo painel ou direto no Google), o registro da SYN e o lembrete
 * do WhatsApp acompanham: a IA nunca fala de um horário que não existe mais.
 */
export type EventoCliente = EventoDaAgenda & { ia: { contato: string; servico: string } | null };

/** O que o painel usa do Google (trocável nos testes). */
export type GoogleDoPainel = {
  listar: (db: Db, conta: ContaAgenda, de: Date, ate: Date) => Promise<EventoDaAgenda[]>;
  ler: (db: Db, conta: ContaAgenda, id: string) => Promise<EventoDaAgenda | null>;
  criar: (db: Db, conta: ContaAgenda, e: { titulo: string; descricao: string; inicio: Date; fim: Date }, fuso: string) => Promise<string>;
  mudar: (db: Db, conta: ContaAgenda, id: string, e: { titulo?: string; descricao?: string; inicio: Date; fim: Date }, fuso: string) => Promise<void>;
  apagar: (db: Db, conta: ContaAgenda, id: string) => Promise<void>;
};
const google = () => import("./integracoes/google");
export const googleDoPainel: GoogleDoPainel = {
  listar: async (db, c, de, ate) => (await google()).eventosDaAgenda(db, c, de, ate),
  ler: async (db, c, id) => (await google()).lerEventoDaAgenda(db, c, id),
  criar: async (db, c, e, fuso) => (await google()).criarEventoNaAgenda(db, c, e, fuso),
  mudar: async (db, c, id, e, fuso) => (await google()).moverEventoNaAgenda(db, c, id, e, fuso),
  apagar: async (db, c, id) => (await google()).apagarEventoNaAgenda(db, c, id),
};

type Dados = { inicio?: string; servico?: string; googleEvento?: string; lembreteId?: string; cancelado?: boolean; [k: string]: unknown };

/** Os agendamentos da IA (não cancelados) ligados a estes eventos do Google. */
async function agendamentosDosEventos(db: Db, clinicaId: string, ids: string[]) {
  if (!ids.length) return [];
  const linhas = await db
    .select({ id: eventos.id, conversaId: eventos.conversaId, dados: eventos.dados, contato: contatos.nome, telefone: contatos.telefone })
    .from(eventos)
    .leftJoin(conversas, eq(conversas.id, eventos.conversaId))
    .leftJoin(contatos, eq(contatos.id, conversas.contatoId))
    .where(and(eq(eventos.clinicaId, clinicaId), eq(eventos.tipo, "agendamento"), inArray(sql<string>`${eventos.dados}->>'googleEvento'`, ids)));
  return linhas.filter((l) => !(l.dados as Dados).cancelado);
}

async function contaObrigatoria(db: Db, clinicaId: string) {
  const conta = await contaAgendaDoCliente(db, clinicaId);
  if (!conta) throw new Error("O Google Agenda deste cliente não está conectado. Ele conecta no painel dele, em Agenda.");
  return conta;
}

/** Eventos do Google do cliente no período, com os da IA marcados. Sem agenda ligada: conta null. */
export async function eventosDoCliente(db: Db, clinicaId: string, de: Date, ate: Date, g: GoogleDoPainel = googleDoPainel) {
  const conta = await contaAgendaDoCliente(db, clinicaId);
  if (!conta) return { conta: null, eventos: [] as EventoCliente[] };
  // o Google é a parte lenta: guarda 30 s (só com o Google de verdade; os testes passam um falso)
  const lista = g === googleDoPainel ? await lembrarEventos(clinicaId, de, ate, () => g.listar(db, conta, de, ate)) : await g.listar(db, conta, de, ate);
  const daIa = new Map(
    (await agendamentosDosEventos(db, clinicaId, lista.map((e) => e.id))).map((l) => {
      const d = l.dados as Dados;
      return [d.googleEvento!, { contato: l.contato?.trim() || l.telefone || "Contato", servico: d.servico ?? "" }];
    }),
  );
  return { conta, eventos: lista.map((e): EventoCliente => ({ ...e, ia: daIa.get(e.id) ?? null })) };
}

function validar(d: { titulo?: string; inicio: Date; fim: Date }) {
  if (d.titulo !== undefined && !d.titulo.trim()) throw new Error("Escreva um título para o horário.");
  if (d.titulo && d.titulo.length > 200) throw new Error("O título pode ter até 200 letras.");
  if (Number.isNaN(d.inicio.getTime()) || Number.isNaN(d.fim.getTime())) throw new Error("Data ou hora inválida.");
  if (d.fim <= d.inicio) throw new Error("O horário termina antes de começar. Confira o início e o fim.");
}

/** Cria um evento na agenda do cliente (pelo painel). Devolve o id do Google. */
export async function criarNaAgenda(db: Db, clinicaId: string, d: { titulo: string; descricao: string; inicio: Date; fim: Date }, g: GoogleDoPainel = googleDoPainel) {
  const conta = await contaObrigatoria(db, clinicaId);
  validar(d);
  const id = await g.criar(db, conta, { titulo: d.titulo.trim(), descricao: d.descricao.trim().slice(0, 2000), inicio: d.inicio, fim: d.fim }, await fusoDoCliente(db, clinicaId));
  esquecerAgenda(clinicaId);
  return id;
}

/** Move ou edita um evento (pelo painel). Se for um horário da IA, o registro e o lembrete acompanham. */
export async function mudarNaAgenda(
  db: Db,
  clinicaId: string,
  id: string,
  d: { titulo?: string; descricao?: string; inicio: Date; fim: Date },
  agora: Date,
  g: GoogleDoPainel = googleDoPainel,
) {
  const conta = await contaObrigatoria(db, clinicaId);
  validar(d);
  await g.mudar(db, conta, id, { ...d, titulo: d.titulo?.trim(), descricao: d.descricao?.trim().slice(0, 2000) }, await fusoDoCliente(db, clinicaId));
  esquecerAgenda(clinicaId);
  await refletirNoRegistro(db, clinicaId, id, { inicio: d.inicio }, agora, "remarcado pelo painel");
}

/** Apaga um evento (pelo painel). Se for um horário da IA, o registro vira cancelado e o lembrete sai. */
export async function apagarDaAgenda(db: Db, clinicaId: string, id: string, agora: Date, g: GoogleDoPainel = googleDoPainel) {
  const conta = await contaObrigatoria(db, clinicaId);
  await g.apagar(db, conta, id);
  esquecerAgenda(clinicaId);
  await refletirNoRegistro(db, clinicaId, id, null, agora, "apagado pelo painel");
}

/**
 * O horário da IA ligado a este evento do Google mudou (novo início) ou sumiu (null): atualiza o
 * registro e o lembrete. Evento que não é da IA: não faz nada.
 */
export async function refletirNoRegistro(db: Db, clinicaId: string, googleEvento: string, novo: { inicio: Date } | null, agora: Date, motivo: string) {
  const [a] = await agendamentosDosEventos(db, clinicaId, [googleEvento]);
  if (!a) return;
  const d = a.dados as Dados;
  if (!novo) {
    await cancelarLembrete(db, d.lembreteId ?? null, "horário cancelado");
    await db
      .update(eventos)
      .set({ dados: { ...d, cancelado: true, canceladoEm: agora.toISOString(), motivoCancelamento: motivo } })
      .where(eq(eventos.id, a.id));
    return;
  }
  if (d.inicio && Math.abs(new Date(d.inicio).getTime() - novo.inicio.getTime()) < 60_000) return;
  await cancelarLembrete(db, d.lembreteId ?? null, "horário remarcado");
  const [c] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, clinicaId));
  const lembreteId =
    a.conversaId && novo.inicio > agora
      ? await agendarLembrete(db, { clinicaId, conversaId: a.conversaId, inicio: novo.inicio, servico: d.servico ?? "", nome: a.contato ?? "", empresa: c?.nome ?? "", agora })
      : null;
  await db
    .update(eventos)
    .set({
      dados: {
        ...d,
        inicio: novo.inicio.toISOString(),
        quando: quandoLegivel(novo.inicio, await fusoDoCliente(db, clinicaId)),
        lembreteId,
        remarcadoDe: d.inicio,
        remarcadoEm: agora.toISOString(),
        remarcadoPor: motivo,
      },
    })
    .where(eq(eventos.id, a.id));
}

/**
 * Antes da IA responder: confere no Google os horários futuros deste contato. Se a clínica apagou
 * ou mudou o evento direto no Google, o registro acompanha (e a IA vê o horário certo). Google fora
 * do ar: não mexe em nada.
 */
export async function conferirHorariosNoGoogle(db: Db, clinicaId: string, contatoId: string, agora: Date, g: GoogleDoPainel = googleDoPainel) {
  const conta = await contaAgendaDoCliente(db, clinicaId);
  if (!conta) return;
  for (const h of await horariosDoContato(db, clinicaId, contatoId, agora)) {
    if (!h.googleEvento) continue;
    try {
      const noGoogle = await g.ler(db, conta, h.googleEvento);
      if (!noGoogle) await refletirNoRegistro(db, clinicaId, h.googleEvento, null, agora, "apagado direto na agenda do Google");
      else await refletirNoRegistro(db, clinicaId, h.googleEvento, { inicio: noGoogle.inicio }, agora, "mudado direto na agenda do Google");
    } catch {
      // Google fora do ar ou sem permissão: fica como está
    }
  }
}
