import { and, eq, gte, lt, min, sql, sum } from "drizzle-orm";
import type { Db } from "@/db";
import { custosIa, gastosIa, preferencias } from "@/db/schema";
import type { Periodo } from "./periodo";

/**
 * IA EM DÓLAR NO DASHBOARD (11/12/2026, pedido do Matheus: "em reais eu confundo"). Vem do livro de
 * gastos da IA (`gastos_ia`, em milionésimos de dólar, exato, desde 03/12/2026). Receita, despesas e
 * lucro continuam em reais (a IA entra neles convertida pelo dólar do dia). O que é de antes do livro
 * volta para dólar pela cotação do painel.
 */
const OFFSET_MS = 3 * 3600_000;
const dia = sql<string>`to_char((${gastosIa.criadoEm} at time zone 'UTC') - interval '3 hours', 'YYYY-MM-DD')`;

/**
 * O que é de ANTES do livro (o primeiro registro em `gastos_ia`) só existe em reais: volta para dólar
 * pela cotação salva no painel (aproximado). Depois do início do livro, vale só o livro (exato).
 */
async function antesDoLivro(db: Db) {
  const [[p], [l]] = await Promise.all([
    db.select().from(preferencias).where(eq(preferencias.chave, "ia.cotacao_dolar")),
    db.select({ inicio: min(gastosIa.criadoEm) }).from(gastosIa),
  ]);
  const v = Number(p?.valor);
  const cotacao = Number.isFinite(v) && v > 0 ? v : 5.5;
  // centavos de real → milionésimos de dólar
  return { corte: l?.inicio ? new Date(l.inicio) : null, paraUsd: (centavos: number) => Math.round((centavos / 100 / cotacao) * 1_000_000) };
}
const diaCusto = sql<string>`to_char((${custosIa.criadoEm} at time zone 'UTC') - interval '3 hours', 'YYYY-MM-DD')`;

export type IaUsd = { total: number; porDia: Map<string, number>; porClinica: Map<string, number> };

export async function iaUsdNoPeriodo(db: Db, p: Periodo): Promise<IaUsd> {
  const inicio = new Date(new Date(`${p.de}T00:00:00Z`).getTime() + OFFSET_MS);
  const fim = new Date(new Date(`${p.ate}T00:00:00Z`).getTime() + 86_400_000 + OFFSET_MS);
  const linhas = await db
    .select({ dia, clinicaId: gastosIa.clinicaId, total: sum(gastosIa.custoMicrodolares) })
    .from(gastosIa)
    .where(and(gte(gastosIa.criadoEm, inicio), lt(gastosIa.criadoEm, fim)))
    .groupBy(dia, gastosIa.clinicaId);
  const { corte, paraUsd } = await antesDoLivro(db);
  const antigos = await db
    .select({ dia: diaCusto, clinicaId: custosIa.clinicaId, total: sum(custosIa.centavos) })
    .from(custosIa)
    .where(and(gte(custosIa.criadoEm, inicio), lt(custosIa.criadoEm, corte && corte < fim ? corte : fim)))
    .groupBy(diaCusto, custosIa.clinicaId);
  const r: IaUsd = { total: 0, porDia: new Map(), porClinica: new Map() };
  for (const l of [...linhas, ...antigos.map((a) => ({ ...a, total: paraUsd(Number(a.total ?? 0)) }))]) {
    const v = Number(l.total ?? 0);
    r.total += v;
    r.porDia.set(l.dia, (r.porDia.get(l.dia) ?? 0) + v);
    if (l.clinicaId) r.porClinica.set(l.clinicaId, (r.porClinica.get(l.clinicaId) ?? 0) + v);
  }
  return r;
}

/** Cada cliente: hoje / este mês / este ano / desde sempre, em milionésimos de dólar (Brasília). */
export async function iaUsdPorCliente(db: Db, agora = new Date()) {
  const local = new Date(agora.getTime() - OFFSET_MS);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const hoje = new Date(Date.UTC(y, m, local.getUTCDate()) + OFFSET_MS);
  const mes = new Date(Date.UTC(y, m, 1) + OFFSET_MS);
  const ano = new Date(Date.UTC(y, 0, 1) + OFFSET_MS);
  const c = gastosIa.custoMicrodolares;
  const linhas = await db
    .select({
      clinicaId: gastosIa.clinicaId,
      hoje: sql<string>`coalesce(sum(${c}) filter (where ${gastosIa.criadoEm} >= ${hoje}), 0)`,
      mes: sql<string>`coalesce(sum(${c}) filter (where ${gastosIa.criadoEm} >= ${mes}), 0)`,
      ano: sql<string>`coalesce(sum(${c}) filter (where ${gastosIa.criadoEm} >= ${ano}), 0)`,
      total: sql<string>`coalesce(sum(${c}), 0)`,
    })
    .from(gastosIa)
    .groupBy(gastosIa.clinicaId);
  const r = new Map(
    linhas.filter((l) => l.clinicaId).map((l) => [l.clinicaId!, { hoje: Number(l.hoje), mes: Number(l.mes), ano: Number(l.ano), total: Number(l.total) }]),
  );
  const { corte, paraUsd } = await antesDoLivro(db);
  const k = custosIa.centavos;
  const antigos = await db
    .select({
      clinicaId: custosIa.clinicaId,
      hoje: sql<string>`coalesce(sum(${k}) filter (where ${custosIa.criadoEm} >= ${hoje}), 0)`,
      mes: sql<string>`coalesce(sum(${k}) filter (where ${custosIa.criadoEm} >= ${mes}), 0)`,
      ano: sql<string>`coalesce(sum(${k}) filter (where ${custosIa.criadoEm} >= ${ano}), 0)`,
      total: sql<string>`coalesce(sum(${k}), 0)`,
    })
    .from(custosIa)
    .where(corte ? lt(custosIa.criadoEm, corte) : undefined)
    .groupBy(custosIa.clinicaId);
  for (const a of antigos) {
    const v = r.get(a.clinicaId) ?? { hoje: 0, mes: 0, ano: 0, total: 0 };
    r.set(a.clinicaId, { hoje: v.hoje + paraUsd(Number(a.hoje)), mes: v.mes + paraUsd(Number(a.mes)), ano: v.ano + paraUsd(Number(a.ano)), total: v.total + paraUsd(Number(a.total)) });
  }
  return r;
}
