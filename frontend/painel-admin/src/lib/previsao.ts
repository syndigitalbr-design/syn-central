import { and, desc, eq, gte, isNull, lte, sql, sum } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, custosIa, lancamentos } from "@/db/schema";
import { resumoGastoIa } from "./gasto-ia";
import type { Periodo } from "./periodo";

/**
 * Previsão do dinheiro (24/11/2026): quanto a SYN deve receber e gastar por mês e por ano.
 *  - receita = mensalidades dos clientes ativos + receitas marcadas "repete todo mês";
 *  - custos fixos = despesas marcadas "repete todo mês" (o valor mais recente de cada uma);
 *  - IA = previsão do mês no ritmo atual (em reais, pela cotação de Configurações).
 * Por ano = o mês × 12.
 */
export type ItemFixo = { descricao: string; categoria: string; tipo: "receita" | "despesa"; centavos: number };
export type Previsao = {
  receitaMes: number;
  fixasMes: number;
  iaMes: number;
  /** A mesma previsão da IA, em milionésimos de dólar (11/12/2026: a tela mostra a IA em US$). */
  iaMesMicroUsd: number;
  lucroMes: number;
  itensFixos: ItemFixo[];
  mensalidades: number;
};

export async function previsaoFinanceira(db: Db, agora = new Date()): Promise<Previsao> {
  const [mens] = await db
    .select({ total: sum(clinicas.mensalidadeCentavos) })
    .from(clinicas)
    .where(and(isNull(clinicas.excluidaEm), eq(clinicas.status, "ativa")));
  const mensalidades = Number(mens?.total ?? 0);

  // recorrentes dos últimos 2 meses: o valor mais recente de cada (descrição + tipo)
  const desde = new Date(agora.getTime() - 62 * 86_400_000).toISOString().slice(0, 10);
  const recorrentes = await db
    .select({ descricao: lancamentos.descricao, categoria: lancamentos.categoria, tipo: lancamentos.tipo, centavos: lancamentos.valorCentavos })
    .from(lancamentos)
    .where(and(eq(lancamentos.recorrente, true), gte(lancamentos.data, desde)))
    .orderBy(desc(lancamentos.data), desc(lancamentos.criadoEm));
  const vistos = new Set<string>();
  const itensFixos: ItemFixo[] = [];
  for (const r of recorrentes) {
    const k = `${r.tipo}|${r.descricao.trim().toLowerCase()}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    itensFixos.push(r);
  }
  const fixasMes = itensFixos.filter((i) => i.tipo === "despesa").reduce((t, i) => t + i.centavos, 0);
  const receitaExtra = itensFixos.filter((i) => i.tipo === "receita").reduce((t, i) => t + i.centavos, 0);
  const g = await resumoGastoIa(db, { agora });
  const iaMes = Math.round((g.previsaoMicro / 1_000_000) * g.cotacao * 100);
  const receitaMes = mensalidades + receitaExtra;
  return { receitaMes, fixasMes, iaMes, iaMesMicroUsd: g.previsaoMicro, lucroMes: receitaMes - fixasMes - iaMes, itensFixos, mensalidades };
}

/** Lançamentos do período, item a item (a IA entra como uma linha por dia), mais novo primeiro. */
export async function lancamentosDoPeriodo(db: Db, p: Periodo, limite = 300) {
  const OFFSET = 3 * 3600_000;
  const inicio = new Date(new Date(`${p.de}T00:00:00Z`).getTime() + OFFSET);
  const fim = new Date(new Date(`${p.ate}T00:00:00Z`).getTime() + 86_400_000 + OFFSET);
  const diaIa = sql<string>`to_char((${custosIa.criadoEm} at time zone 'UTC') - interval '3 hours', 'YYYY-MM-DD')`;
  const [lanc, ia] = await Promise.all([
    db
      .select({
        id: lancamentos.id,
        data: lancamentos.data,
        tipo: lancamentos.tipo,
        categoria: lancamentos.categoria,
        descricao: lancamentos.descricao,
        centavos: lancamentos.valorCentavos,
        clinicaId: lancamentos.clinicaId,
        recorrente: lancamentos.recorrente,
        automatico: lancamentos.automatico,
        pagoEm: lancamentos.pagoEm,
      })
      .from(lancamentos)
      .where(and(gte(lancamentos.data, p.de), lte(lancamentos.data, p.ate)))
      .orderBy(desc(lancamentos.data), desc(lancamentos.criadoEm))
      .limit(limite),
    db
      .select({ dia: diaIa, total: sum(custosIa.centavos) })
      .from(custosIa)
      .where(and(gte(custosIa.criadoEm, inicio), sql`${custosIa.criadoEm} < ${fim}`))
      .groupBy(diaIa),
  ]);
  const linhasIa = ia
    .filter((x) => Number(x.total ?? 0) > 0)
    .map((x) => ({
      id: `ia-${x.dia}`,
      data: x.dia,
      tipo: "despesa" as const,
      categoria: "ia",
      descricao: "IA (automático, todas as respostas do dia)",
      centavos: Number(x.total),
      clinicaId: null,
      recorrente: false,
      automatico: true,
      pagoEm: null,
    }));
  return [...lanc, ...linhasIa].sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
}
