import { and, asc, eq, isNull, like, sql, sum } from "drizzle-orm";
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

/**
 * IMPLANTAÇÃO (28/12/2026): o valor pago UMA vez, no começo. É um lançamento só por cliente (chave
 * "implantacao:<cliente>"), então já entra na receita do Dashboard. Conta no dia em que foi paga; enquanto
 * não foi, no dia em que foi cadastrada, como "a receber". Zerou o valor: o lançamento sai.
 */
const chaveImplantacao = (clinicaId: string) => `implantacao:${clinicaId}`;
export type Implantacao = { id: string; valor: number; data: string; pagoEm: string | null };

export async function lerImplantacao(db: Db, clinicaId: string): Promise<Implantacao | null> {
  const [l] = await db
    .select({ id: lancamentos.id, valor: lancamentos.valorCentavos, data: lancamentos.data, pagoEm: lancamentos.pagoEm })
    .from(lancamentos)
    .where(eq(lancamentos.chaveAutomatica, chaveImplantacao(clinicaId)));
  return l ?? null;
}

export async function salvarImplantacao(db: Db, clinicaId: string, nome: string, d: { centavos: number; pagaEm: string | null }, agora = new Date()) {
  const chave = chaveImplantacao(clinicaId);
  if (d.centavos <= 0) {
    await db.delete(lancamentos).where(eq(lancamentos.chaveAutomatica, chave));
    return;
  }
  const muda = { valorCentavos: d.centavos, descricao: `Implantação ${nome}`, pagoEm: d.pagaEm, ...(d.pagaEm ? { data: d.pagaEm } : {}) };
  await db
    .insert(lancamentos)
    .values({ tipo: "receita", categoria: "implantacao", clinicaId, automatico: true, chaveAutomatica: chave, data: hojeBrasilia(agora), ...muda })
    .onConflictDoUpdate({ target: lancamentos.chaveAutomatica, set: muda });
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
  /** Cobrança única do começo (null = não tem). */
  implantacao: Implantacao | null;
  /** Mensalidades pagas + a implantação, se já foi paga. */
  totalPago: number;
  custoIa: number;
  sobrou: number;
};

/** Uma linha por clínica (fora da lixeira), com tudo calculado. */
export async function financeiroPorClinica(db: Db, agora = new Date()): Promise<FinanceiroDaClinica[]> {
  const hoje = hojeBrasilia(agora);
  const [lista, mensalidades, implantacoes, ia] = await Promise.all([
    db
      .select({ id: clinicas.id, nome: clinicas.nome, status: clinicas.status, mensalidade: clinicas.mensalidadeCentavos, vencimentoDia: clinicas.vencimentoDia })
      .from(clinicas)
      .where(isNull(clinicas.excluidaEm))
      .orderBy(asc(clinicas.nome)),
    mensalidadesDe(db),
    db
      .select({ id: lancamentos.id, clinicaId: lancamentos.clinicaId, valor: lancamentos.valorCentavos, data: lancamentos.data, pagoEm: lancamentos.pagoEm })
      .from(lancamentos)
      .where(like(lancamentos.chaveAutomatica, "implantacao:%")),
    db.select({ clinicaId: custosIa.clinicaId, total: sum(custosIa.centavos) }).from(custosIa).groupBy(custosIa.clinicaId),
  ]);
  return lista.map((c) => {
    const minhas = mensalidades.filter((l) => l.clinicaId === c.id);
    const implantacao = implantacoes.find((l) => l.clinicaId === c.id) ?? null;
    const totalPago = minhas.filter((l) => l.pagoEm).reduce((t, l) => t + l.valor, 0) + (implantacao?.pagoEm ? implantacao.valor : 0);
    const custoIa = n(ia.find((x) => x.clinicaId === c.id)?.total);
    return {
      ...c,
      desde: minhas[0]?.data ?? null,
      proximoVencimento: proximoVencimento(hoje, c.vencimentoDia),
      situacao: situacaoDe(minhas, c.vencimentoDia, hoje),
      emAtraso: minhas.filter((l) => !l.pagoEm && vencimentoDoMes(l.data.slice(0, 7), c.vencimentoDia) < hoje).length,
      implantacao,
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

/** Marca (ou desmarca) uma mensalidade, ou a implantação, como paga. */
export async function marcarPago(db: Db, adminId: string | null, lancamentoId: string, pago: boolean, agora = new Date()) {
  const [l] = await db.select().from(lancamentos).where(eq(lancamentos.id, lancamentoId));
  const implantacao = !!l?.chaveAutomatica?.startsWith("implantacao:");
  if (!l || (l.categoria !== "mensalidade" && !implantacao)) throw new Error("Cobrança não encontrada. Atualize a página.");
  const pagoEm = pago ? hojeBrasilia(agora) : null;
  // a implantação conta no mês em que foi paga
  await db.update(lancamentos).set({ pagoEm, ...(implantacao && pagoEm ? { data: pagoEm } : {}) }).where(eq(lancamentos.id, lancamentoId));
  await registrarAuditoria(db, {
    adminId,
    acao: implantacao ? "financeiro.implantacao" : pago ? "financeiro.pago" : "financeiro.desfazer_pago",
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
  if (!antes) throw new Error("Cliente não encontrado.");
  await db.update(clinicas).set({ vencimentoDia: dia }).where(eq(clinicas.id, clinicaId));
  await registrarAuditoria(db, { adminId, acao: "financeiro.vencimento", alvo: clinicaId, antes: { dia: antes.dia }, depois: { dia }, sucesso: true });
}

/**
 * Custo da IA de cada cliente em reais (centavos), hoje / este mês / este ano / desde sempre
 * (24/11/2026). Dia, mês e ano no horário de Brasília.
 */
export async function iaPorCliente(db: Db, agora = new Date()) {
  const local = new Date(agora.getTime() - 3 * 3600_000);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const off = 3 * 3600_000;
  const hoje = new Date(Date.UTC(y, m, local.getUTCDate()) + off);
  const mes = new Date(Date.UTC(y, m, 1) + off);
  const ano = new Date(Date.UTC(y, 0, 1) + off);
  const linhas = await db
    .select({
      clinicaId: custosIa.clinicaId,
      hoje: sql<number>`coalesce(sum(${custosIa.centavos}) filter (where ${custosIa.criadoEm} >= ${hoje}), 0)::int`,
      mes: sql<number>`coalesce(sum(${custosIa.centavos}) filter (where ${custosIa.criadoEm} >= ${mes}), 0)::int`,
      ano: sql<number>`coalesce(sum(${custosIa.centavos}) filter (where ${custosIa.criadoEm} >= ${ano}), 0)::int`,
      total: sql<number>`coalesce(sum(${custosIa.centavos}), 0)::int`,
    })
    .from(custosIa)
    .groupBy(custosIa.clinicaId);
  return new Map(linhas.map((l) => [l.clinicaId, { hoje: Number(l.hoje), mes: Number(l.mes), ano: Number(l.ano), total: Number(l.total) }]));
}
