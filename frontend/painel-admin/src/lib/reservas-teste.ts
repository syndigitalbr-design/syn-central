import { and, asc, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, eventos, reservas } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { recomecarConversaTeste } from "./conversa-teste";
import { textoAvisoReserva, type DadosReserva } from "./reservas";
import { AJUDA_GRUPO, responderComandoReserva } from "./reservas-grupo";
import { anotarReserva, type LerAnotacao } from "./reservas-grupo-ia";

/**
 * TESTE DAS RESERVAS NO PAINEL (18/12/2026, pedido do Matheus: "um simulador de grupo"). Dois celulares:
 * a conversa do cliente com a IA (o prompt deste cliente) e o GRUPO SIMULADO. O grupo mostra os avisos das
 * reservas de TESTE com o mesmo texto do grupo de verdade, e aceita os mesmos comandos, sem tocar em
 * reserva de verdade nem fechar dia. O que se escreve nele fica só na memória (some se o painel reiniciar).
 */
export type FalaGrupo = { id: string; de: "syn" | "equipe"; texto: string; em: string; quem?: string };
type Grupo = { desde: number; falas: FalaGrupo[] };
const global_ = globalThis as unknown as { __synGrupoReservas?: Map<string, Grupo> };
const grupos: Map<string, Grupo> = (global_.__synGrupoReservas ??= new Map());

/** A mesma janela em que a IA de teste lembra das reservas. */
const JANELA_MS = 6 * 3600_000;
export const chaveTesteReservas = (clinicaId: string) => `reservas:${clinicaId}`;

function pegar(clinicaId: string): Grupo {
  let g = grupos.get(clinicaId);
  if (!g) grupos.set(clinicaId, (g = { desde: Date.now() - JANELA_MS, falas: [] }));
  return g;
}

export async function lerGrupoSimulado(db: Db, clinicaId: string): Promise<FalaGrupo[]> {
  const g = pegar(clinicaId);
  const [c] = await db
    .select({ nome: clinicas.nome, fuso: clinicaIa.agendaFuso })
    .from(clinicas)
    .leftJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id))
    .where(eq(clinicas.id, clinicaId));
  const evs = await db
    .select({ id: eventos.id, dados: eventos.dados, em: eventos.criadoEm })
    .from(eventos)
    .where(and(eq(eventos.clinicaId, clinicaId), eq(eventos.tipo, "reserva"), gte(eventos.criadoEm, new Date(g.desde)), sql`${eventos.dados}->>'teste' = 'true'`))
    .orderBy(asc(eventos.criadoEm));
  const avisos = evs.map((e): FalaGrupo => ({
    id: e.id,
    de: "syn",
    em: e.em.toISOString(),
    texto: textoAvisoReserva(e.dados as DadosReserva, { cliente: c?.nome ?? "", fuso: c?.fuso ?? undefined }),
  }));
  return [...avisos, ...g.falas].sort((a, b) => a.em.localeCompare(b.em)).slice(-60);
}

/** Um aviso que no grupo de verdade viria do atendimento (ex.: dia lotado): aqui só aparece no simulado. */
export function avisarNoGrupoSimulado(clinicaId: string, texto: string) {
  const g = pegar(clinicaId);
  g.falas = [...g.falas, { id: crypto.randomUUID(), em: new Date().toISOString(), de: "syn" as const, texto }].slice(-60);
  avisarTelaMudou();
}

/** Alguém escreveu no grupo simulado: responde como o número da SYN responderia no de verdade. */
export async function escreverNoGrupoSimulado(db: Db, clinicaId: string, texto: string, quem: string, agora = new Date()) {
  const t = texto.trim().slice(0, 300);
  if (!t) return;
  const g = pegar(clinicaId);
  const por = (f: Omit<FalaGrupo, "id" | "em">) => {
    g.falas = [...g.falas, { id: crypto.randomUUID(), em: new Date().toISOString(), ...f }].slice(-60);
  };
  por({ de: "equipe", texto: t, quem });
  const r = await responderComandoReserva(db, clinicaId, t, { agora, teste: true });
  por({ de: "syn", texto: r ?? `(No grupo de verdade esta mensagem não teria resposta: não é um comando.)\n\n${AJUDA_GRUPO}` });
  avisarTelaMudou();
}

// ── grupo ✍️ Anotar reservas simulado (22/12/2026): a equipe lança a reserva escrevendo do seu jeito ──
const anotar: Map<string, FalaGrupo[]> = ((globalThis as unknown as { __synAnotarTeste?: Map<string, FalaGrupo[]> }).__synAnotarTeste ??= new Map());
export const lerAnotarSimulado = (clinicaId: string): FalaGrupo[] => anotar.get(clinicaId) ?? [];

/** Alguém escreveu no Anotar simulado: a IA lança a reserva de TESTE (o aviso aparece no grupo de Reservas simulado) ou fica quieta. */
export async function escreverNoAnotarSimulado(db: Db, clinicaId: string, texto: string, quem: string, agora = new Date(), o: { ler?: LerAnotacao } = {}) {
  const t = texto.trim().slice(0, 1500);
  if (!t) return;
  const por = (f: Omit<FalaGrupo, "id" | "em">) => anotar.set(clinicaId, [...lerAnotarSimulado(clinicaId), { id: crypto.randomUUID(), em: new Date().toISOString(), ...f }].slice(-60));
  por({ de: "equipe", texto: t, quem });
  avisarTelaMudou();
  const r = await anotarReserva(db, clinicaId, t, { agora, quem: `painel:${quem}`, autor: quem, teste: true, ler: o.ler });
  por({ de: "syn", texto: r ?? "(A IA ficou quieta: não é uma reserva. No grupo de verdade, nada aparece.)" });
  avisarTelaMudou();
}

/** Limpa os celulares e cancela as reservas de TESTE (as de verdade não mudam). */
export async function recomecarTesteReservas(db: Db, clinicaId: string, desde = new Date()) {
  grupos.set(clinicaId, { desde: desde.getTime(), falas: [] });
  anotar.delete(clinicaId);
  recomecarConversaTeste(chaveTesteReservas(clinicaId));
  await db
    .update(reservas)
    .set({ status: "cancelada", motivo: "teste recomeçado", atualizadoEm: new Date() })
    .where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.teste, true), eq(reservas.status, "confirmada")));
  avisarTelaMudou();
}
