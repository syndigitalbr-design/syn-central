import type { Db } from "@/db";
import { eq } from "drizzle-orm";
import { clinicaAgenda, type Horarios } from "@/db/schema";
import { esquecerAgenda } from "./agenda-ia";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";

/**
 * HORÁRIO DE ATENDIMENTO NA ABA AGENDA (03/12/2026, Matheus: "deixa mais fácil de configurar").
 * Antes ficava só na aba Regras. Aqui: cada dia abre e fecha, com pausa (almoço) opcional, que vira
 * dois intervalos no dia. 05/12/2026: grava SÓ na agenda (clinica_agenda.horarios), separado do horário
 * das Regras: a IA continua respondendo pelo horário das Regras; este vale só para oferecer e marcar.
 */

/** O horário da agenda deste cliente ({} = segunda a sexta, das 8h às 18h). */
export async function horariosDaAgenda(db: Db, clinicaId: string): Promise<Partial<Horarios>> {
  const [a] = await db.select({ h: clinicaAgenda.horarios }).from(clinicaAgenda).where(eq(clinicaAgenda.clinicaId, clinicaId));
  return a?.h ?? {};
}
export type Dia = keyof Horarios;
export type DiaDoFormulario = { de: string; ate: string; pausaDe?: string; pausaAte?: string } | null;
export const DIAS_SEMANA: [Dia, string][] = [
  ["seg", "segunda"],
  ["ter", "terça"],
  ["qua", "quarta"],
  ["qui", "quinta"],
  ["sex", "sexta"],
  ["sab", "sábado"],
  ["dom", "domingo"],
];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function salvarHorarioAgenda(db: Db, adminId: string | null, clinicaId: string, dias: Partial<Record<Dia, DiaDoFormulario>>) {
  const horarios: Partial<Horarios> = {};
  for (const [d, nome] of DIAS_SEMANA) {
    const v = dias[d];
    if (!v) continue;
    if (!HORA.test(v.de) || !HORA.test(v.ate)) throw new Error(`${nome}: use horas como 08:00.`);
    if (v.de >= v.ate) throw new Error(`${nome}: a hora de fechar tem que ser depois da de abrir.`);
    const comPausa = !!(v.pausaDe || v.pausaAte);
    if (!comPausa) {
      horarios[d] = [[v.de, v.ate]];
      continue;
    }
    const pd = v.pausaDe ?? "";
    const pa = v.pausaAte ?? "";
    if (!HORA.test(pd) || !HORA.test(pa) || pd >= pa || pd <= v.de || pa >= v.ate)
      throw new Error(`${nome}: a pausa tem que começar e terminar dentro do horário (ex.: das 12:00 às 13:00).`);
    horarios[d] = [
      [v.de, pd],
      [pa, v.ate],
    ];
  }
  await db.insert(clinicaAgenda).values({ clinicaId, horarios }).onConflictDoUpdate({ target: clinicaAgenda.clinicaId, set: { horarios } });
  esquecerAgenda(clinicaId);
  await registrarAuditoria(db, { adminId, acao: "ia.agenda.horario", alvo: clinicaId, depois: horarios, sucesso: true });
  avisarTelaMudou();
}
