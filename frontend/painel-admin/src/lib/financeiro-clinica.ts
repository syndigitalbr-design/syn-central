import { and, asc, eq, isNull, sum } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, custosIa, lancamentos } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { hojeBrasilia } from "./periodo";

/**
 * Financeiro por clínica (item H da lista A–L): quanto paga por mês, desde quando, próximo
 * vencimento, em dia ou atrasada, total já pago e custo de IA → quanto sobrou.
 * Cada mês tem um lançamento "Mensalidade" (criado sozinho no Dashboard); pago = `pago_em`.
 */

export type Situacao = "em_dia" | "atrasada" | "sem_cobranca";

const ultimoDiaDoMes = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();
const pad = (n: number) => String(n).padStart(2, "0");

/** Dia em que vence a mensalidade do mês "2026-11" (dia 31 em fevereiro vira o último dia). */
export function vencimentoDoMes(mes: string, dia: number): string {
  const [a, m] = mes.split("-").map(Number);
  return `${mes}-${pad(Math.min(dia, ultimoDiaDoMes(a, m)))}`;
}

/** Próximo vencimento a partir de hoje (hoje conta). */
export function proximoVencimento(hoje: string, dia: number): string {
  const esteMes = vencimentoDoMes(hoje.slice(0, 7), dia);
  if (esteMes >= hoje) return esteMes;
  const [a, m] = hoje.split("-").map(Number);
  const seguinte = m === 12 ? `${a + 1}-01` : `${a}-${pad(m + 1)}`;
  return vencimentoDoMes(seguinte, dia);
}

/** Atrasada = alguma mensalidade não paga com vencimento antes de hoje. */
export function situacaoDe(mensalidades: { data: string; pagoEm: string | null }[], dia: number, hoje: string): Situacao {
  if (mensalidades.length === 0) return "sem_cobranca";
  const atrasada = mensalidades.some((l) => !l.pagoEm && vencimentoDoMes(l.data.slice(0, 7), dia) < hoje);
  return atrasada ? "atrasada" : "em_dia";
}

const n = (v: unknown) => Number(v ?? 0);

async function mensalidadesDe(db: Db, clinicaId?: string) {
  return db
    .select({ id: lancamentos.id, clinicaId: lancamentos.clinicaId, data: lancamentos.data, valor: lancamentos.valorCentavos, pagoEm: lancamentos.pagoEm })
    .from(lancamentos)
    .where(and(eq(lancamentos.categoria, "mensalidade"), clinicaId ? eq(lancamentos.clinicaId, clinicaId) : undefined))
    .orderBy(asc(lancamentos.data));
}

export type FinanceiroDaClinica = {
  id: string;
  nome: string;
  status: string;
  mensalidade: number;
  vencimentoDia: number;
  /** Primeira mensalidade lançada (yyyy-mm-dd) ou null. */
  desde: string | null;
  proximoVencimento: string;
  situacao: Situacao;
  /** Quantas mensalidades vencidas e não pagas. */
  emAtraso: number;
  totalPago: number;
  custoIa: number;
  sobrou: number;
};

/** Uma linha por clínica (fora da lixeira), com tudo calculado. */
export async function financeiroPorClinica(db: Db, agora = new Date()): Promise<FinanceiroDaClinica[]> {
  const hoje = hojeBrasilia(agora);
  const [lista, mensalidades, ia] = await Promise.all([
    db
      .select({ id: clinicas.id, nome: clinicas.nome, status: clinicas.status, mensalidade: clinicas.mensalidadeCentavos, vencimentoDia: clinicas.vencimentoDia })
      .from(clinicas)
      .where(isNull(clinicas.excluidaEm))
      .orderBy(asc(clinicas.nome)),
    mensalidadesDe(db),
    db.select({ clinicaId: custosIa.clinicaId, total: sum(custosIa.centavos) }).from(custosIa).groupBy(custosIa.clinicaId),
  ]);
  return lista.map((c) => {
    const minhas = mensalidades.filter((l) => l.clinicaId === c.id);
    const totalPago = minhas.filter((l) => l.pagoEm).reduce((t, l) => t + l.valor, 0);
    const custoIa = n(ia.find((x) => x.clinicaId === c.id)?.total);
    return {
      ...c,
      desde: minhas[0]?.data ?? null,
      proximoVencimento: proximoVencimento(hoje, c.vencimentoDia),
      situacao: situacaoDe(minhas, c.vencimentoDia, hoje),
      emAtraso: minhas.filter((l) => !l.pagoEm && vencimentoDoMes(l.data.slice(0, 7), c.vencimentoDia) < hoje).length,
      totalPago,
      custoIa,
      sobrou: totalPago - custoIa,
    };
  });
}

/** Mês a mês de uma clínica (mais novo em cima), com o vencimento de cada um. */
export async function mesesDaClinica(db: Db, clinicaId: string, vencimentoDia: number, agora = new Date()) {
  const hoje = hojeBrasilia(agora);
  return (await mensalidadesDe(db, clinicaId))
    .map((l) => {
      const vence = vencimentoDoMes(l.data.slice(0, 7), vencimentoDia);
      return { ...l, mes: l.data.slice(0, 7), vence, atrasada: !l.pagoEm && vence < hoje };
    })
    .reverse();
}

/** Marca (ou desmarca) uma mensalidade como paga. */
export async function marcarPago(db: Db, adminId: string | null, lancamentoId: string, pago: boolean, agora = new Date()) {
  const [l] = await db.select().from(lancamentos).where(eq(lancamentos.id, lancamentoId));
  if (!l || l.categoria !== "mensalidade") throw new Error("Mensalidade não encontrada.");
  const pagoEm = pago ? hojeBrasilia(agora) : null;
  await db.update(lancamentos).set({ pagoEm }).where(eq(lancamentos.id, lancamentoId));
  await registrarAuditoria(db, {
    adminId,
    acao: pago ? "financeiro.pago" : "financeiro.desfazer_pago",
    alvo: l.clinicaId,
    depois: { mes: l.data.slice(0, 7), valorCentavos: l.valorCentavos, pagoEm },
    sucesso: true,
  });
  avisarTelaMudou();
}

/** Troca o dia do vencimento (1 a 28). */
export async function salvarVencimento(db: Db, adminId: string | null, clinicaId: string, dia: number) {
  if (!Number.isInteger(dia) || dia < 1 || dia > 28) throw new Error("Escolha um dia de 1 a 28.");
  const [antes] = await db.select({ dia: clinicas.vencimentoDia }).from(clinicas).where(eq(clinicas.id, clinicaId));
  if (!antes) throw new Error("Clínica não encontrada.");
  await db.update(clinicas).set({ vencimentoDia: dia }).where(eq(clinicas.id, clinicaId));
  await registrarAuditoria(db, { adminId, acao: "financeiro.vencimento", alvo: clinicaId, antes: { dia: antes.dia }, depois: { dia }, sucesso: true });
}
