import { and, count, eq, gte, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { eventos } from "@/db/schema";

export type Metricas = {
  recebidas: number;
  respondidas: number;
  leads: number;
  agendamentos: number;
  transferencias: number;
};

const CAMPO: Record<string, keyof Metricas> = {
  mensagem_recebida: "recebidas",
  mensagem_respondida: "respondidas",
  lead: "leads",
  agendamento: "agendamentos",
  transferencia: "transferencias",
};

/** Totais de eventos da clínica no período [de, ate). */
export async function metricasClinica(db: Db, clinicaId: string, de: Date, ate: Date): Promise<Metricas> {
  const linhas = await db
    .select({ tipo: eventos.tipo, total: count() })
    .from(eventos)
    .where(and(eq(eventos.clinicaId, clinicaId), gte(eventos.criadoEm, de), lt(eventos.criadoEm, ate)))
    .groupBy(eventos.tipo);
  const r: Metricas = { recebidas: 0, respondidas: 0, leads: 0, agendamentos: 0, transferencias: 0 };
  for (const l of linhas) r[CAMPO[l.tipo]] = Number(l.total);
  return r;
}
