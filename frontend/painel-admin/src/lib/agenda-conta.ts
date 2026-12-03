import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, googleContas } from "@/db/schema";
import { donoCliente, type ContaAgenda } from "./integracoes/google";

/**
 * Qual conta Google e qual agenda a IA deste cliente usa (03/12/2026):
 *  1. o Google Agenda do próprio cliente, se ele conectou no painel dele (mesmo com a permissão
 *     cancelada: aí a leitura falha e a IA não confirma horário, até ele conectar de novo);
 *  2. senão, a agenda compartilhada com o Google da SYN, pelo ID colado no admin;
 *  3. senão, nenhuma (null).
 */
export async function contaAgendaDoCliente(db: Db, clinicaId: string): Promise<ContaAgenda | null> {
  const dono = donoCliente(clinicaId);
  const [g] = await db.select({ calendario: googleContas.calendario }).from(googleContas).where(eq(googleContas.dono, dono));
  if (g) return { dono, calendario: g.calendario };
  const [ia] = await db.select({ calendario: clinicaIa.agendaCalendario }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const cal = ia?.calendario.trim();
  return cal ? { dono: "syn", calendario: cal } : null;
}
