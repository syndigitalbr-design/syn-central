import { and, desc, eq, lte } from "drizzle-orm";
import type { Db } from "@/db";
import { crmContatos, crmTarefas } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { marcarDuracaoManual } from "./reunioes-meet";

/**
 * REUNIÕES: HISTÓRICO E HORAS (03/12/2026).
 *  - Registrar uma reunião que já aconteceu (ou vai acontecer) sem criar sala no Meet.
 *  - Reunião sem horário específico: vale o dia (guardamos meio-dia de Brasília só para ordenar).
 *  - Histórico de todas, com a duração de cada uma e o total de horas (no mês e desde sempre).
 */
const MIN = 60_000;

/** "2026-12-03" + "14:30" (Brasília) → Date. Sem hora: meio-dia. */
export function dataDaReuniao(dia: string, hora: string): { inicio: Date; semHorario: boolean } {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia.trim());
  if (!d) throw new Error("Escolha o dia da reunião.");
  const h = /^(\d{2}):(\d{2})$/.exec(hora.trim());
  const [hh, mm] = h ? [Number(h[1]), Number(h[2])] : [12, 0];
  return { inicio: new Date(Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), hh + 3, mm)), semHorario: !h };
}

export async function registrarReuniao(
  db: Db,
  adminId: string | null,
  r: { titulo: string; contatoId: string | null; dia: string; hora: string; duracaoMin: number; local?: string },
) {
  const titulo = r.titulo.trim().slice(0, 200);
  if (!titulo) throw new Error("Dê um nome para a reunião.");
  const duracao = Math.round(r.duracaoMin);
  if (!(duracao > 0 && duracao <= 24 * 60)) throw new Error("A duração precisa ficar entre 1 minuto e 24 horas.");
  const { inicio, semHorario } = dataDaReuniao(r.dia, r.hora);
  const passou = inicio.getTime() + duracao * MIN <= Date.now();
  const [t] = await db
    .insert(crmTarefas)
    .values({
      tipo: "reuniao",
      titulo,
      contatoId: r.contatoId,
      inicio,
      fim: new Date(inicio.getTime() + duracao * MIN),
      semHorario,
      localOuLink: r.local?.trim() || null,
      concluida: passou,
      concluidaEm: passou ? new Date() : null,
      usuarioId: adminId,
    })
    .returning({ id: crmTarefas.id });
  await registrarAuditoria(db, { adminId, acao: "crm.reuniao.registrar", alvo: titulo, depois: { dia: r.dia, semHorario, duracao }, sucesso: true });
  return t.id;
}

/** Ajusta à mão quanto tempo a reunião durou (fim = início + minutos). A contagem do Meet não mexe mais nela. */
export async function mudarDuracaoReuniao(db: Db, adminId: string | null, id: string, minutos: number) {
  const m = Math.round(minutos);
  if (!(m > 0 && m <= 24 * 60)) throw new Error("A duração precisa ficar entre 1 minuto e 24 horas.");
  const [t] = await db.select().from(crmTarefas).where(and(eq(crmTarefas.id, id), eq(crmTarefas.tipo, "reuniao")));
  if (!t) throw new Error("Essa reunião não existe mais.");
  await db.update(crmTarefas).set({ fim: new Date(t.inicio.getTime() + m * MIN) }).where(eq(crmTarefas.id, id));
  await marcarDuracaoManual(db, t);
  await registrarAuditoria(db, { adminId, acao: "crm.reuniao.duracao", alvo: t.titulo, depois: { minutos: m }, sucesso: true });
}

export const duracaoMin = (t: { inicio: Date; fim: Date | null }) => (t.fim ? Math.max(0, Math.round((t.fim.getTime() - t.inicio.getTime()) / MIN)) : 0);

/** "1h30", "45 min", "2h". */
export function horasEmTexto(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

/** Totais de horas em reunião: no mês atual (Brasília), no mês passado e desde sempre. */
export function totaisDeHoras(lista: { inicio: Date; fim: Date | null }[], agora = new Date()) {
  const local = new Date(agora.getTime() - 3 * 3600_000);
  const iniMes = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) + 3 * 3600_000;
  const iniMesPassado = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 1, 1) + 3 * 3600_000;
  let mes = 0;
  let mesPassado = 0;
  let total = 0;
  let nMes = 0;
  for (const t of lista) {
    const d = duracaoMin(t);
    total += d;
    const ms = t.inicio.getTime();
    if (ms >= iniMes) {
      mes += d;
      nMes++;
    } else if (ms >= iniMesPassado) mesPassado += d;
  }
  return { mes, mesPassado, total, nMes, n: lista.length };
}

/** Todas as reuniões que já começaram (as mais novas primeiro). */
export async function historicoReunioes(db: Db, agora = new Date(), limite = 500) {
  return db
    .select({ t: crmTarefas, empresa: crmContatos.empresa })
    .from(crmTarefas)
    .leftJoin(crmContatos, eq(crmContatos.id, crmTarefas.contatoId))
    .where(and(eq(crmTarefas.tipo, "reuniao"), lte(crmTarefas.inicio, agora)))
    .orderBy(desc(crmTarefas.inicio))
    .limit(limite);
}
