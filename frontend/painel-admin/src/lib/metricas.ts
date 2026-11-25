import { and, count, countDistinct, eq, gte, inArray, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { contatos, eventos, mensagens, respostasIa } from "@/db/schema";

export type Metricas = {
  recebidas: number;
  respondidas: number;
  leads: number;
  agendamentos: number;
  transferencias: number;
};

/** Totais da clínica no período [de, ate). */
export function metricasClinica(db: Db, clinicaId: string, de: Date, ate: Date): Promise<Metricas> {
  return contar(db, de, ate, clinicaId);
}

/** Totais de todas as clínicas juntas no período [de, ate). */
export function metricasGerais(db: Db, de: Date, ate: Date): Promise<Metricas> {
  return contar(db, de, ate);
}

/**
 * Contado direto das conversas do painel (24/11/2026; antes vinha dos "eventos" que o n8n gravava,
 * que pararam quando as mensagens passaram a chegar direto no painel):
 *  - recebidas = mensagens dos contatos; respondidas = mensagens que a IA respondeu (sozinhas ou
 *    juntas numa resposta só); leads = contatos novos; transferências = conversas em que alguém
 *    da empresa respondeu pelo celular (humano assumiu); agendamentos = os eventos (entra com a agenda).
 */
async function contar(db: Db, de: Date, ate: Date, clinicaId?: string): Promise<Metricas> {
  const doCliente = <T extends { clinicaId: unknown }>(t: T) => (clinicaId ? eq(t.clinicaId as never, clinicaId) : undefined);
  const periodoMsg = and(gte(mensagens.criadaEm, de), lt(mensagens.criadaEm, ate));
  const [[recebidas], [respondidas], [leads], [transferencias], [agendamentos]] = await Promise.all([
    db.select({ n: count() }).from(mensagens).where(and(doCliente(mensagens), eq(mensagens.origem, "paciente"), periodoMsg)),
    db
      .select({ n: count() })
      .from(respostasIa)
      .where(and(doCliente(respostasIa), inArray(respostasIa.status, ["respondida", "agrupada"]), gte(respostasIa.criadoEm, de), lt(respostasIa.criadoEm, ate))),
    db.select({ n: count() }).from(contatos).where(and(doCliente(contatos), gte(contatos.criadoEm, de), lt(contatos.criadoEm, ate))),
    db.select({ n: countDistinct(mensagens.conversaId) }).from(mensagens).where(and(doCliente(mensagens), eq(mensagens.origem, "humano"), periodoMsg)),
    db.select({ n: count() }).from(eventos).where(and(doCliente(eventos), eq(eventos.tipo, "agendamento"), gte(eventos.criadoEm, de), lt(eventos.criadoEm, ate))),
  ]);
  return {
    recebidas: Number(recebidas.n),
    respondidas: Number(respondidas.n),
    leads: Number(leads.n),
    agendamentos: Number(agendamentos.n),
    transferencias: Number(transferencias.n),
  };
}
