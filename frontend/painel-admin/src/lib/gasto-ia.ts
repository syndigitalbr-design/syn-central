import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, gastosIa, preferencias } from "@/db/schema";

/**
 * Gasto da IA no mês (24/11/2026), contado resposta por resposta (tabela respostas_ia, valores
 * exatos em milionésimos de dólar). Serve a aba IA de um cliente e o Início (todos os clientes).
 * O mês é o de Brasília (UTC−3).
 */
const FUSO_MS = 3 * 3600_000;

export type ResumoGastoIa = {
  /** Gasto do mês, em milionésimos de dólar. */
  mesMicro: number;
  hojeMicro: number;
  respostasMes: number;
  respostasHoje: number;
  tokensEntrada: number;
  tokensSaida: number;
  /** Se continuar no mesmo ritmo, quanto fecha o mês (milionésimos de dólar). */
  previsaoMicro: number;
  /** Limite somado (centavos de dólar; 0 = sem limite) e quanto falta. */
  limiteCentavos: number;
  restanteMicro: number | null;
  /** Em quantos dias chega no limite, no ritmo atual (null = não chega neste mês / sem limite). */
  diasAteLimite: number | null;
  cotacao: number;
};

/** Início do mês e do dia em Brasília, como Date UTC. */
export function cortes(agora: Date) {
  const local = new Date(agora.getTime() - FUSO_MS);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const mes = new Date(Date.UTC(y, m, 1) + FUSO_MS);
  const hoje = new Date(Date.UTC(y, m, local.getUTCDate()) + FUSO_MS);
  const diasNoMes = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const diaDoMes = (agora.getTime() - mes.getTime()) / 86_400_000;
  return { mes, hoje, diasNoMes, diaDoMes: Math.max(diaDoMes, 1 / 24) };
}

export async function resumoGastoIa(db: Db, opcoes: { clinicaId?: string; agora?: Date } = {}): Promise<ResumoGastoIa> {
  const agora = opcoes.agora ?? new Date();
  const { mes, hoje, diasNoMes, diaDoMes } = cortes(agora);
  // 03/12/2026: do livro de gastos (nunca apagado), com respostas, follow-ups, áudio, simulador e resumos
  const doCliente = opcoes.clinicaId ? eq(gastosIa.clinicaId, opcoes.clinicaId) : undefined;
  const soma = async (desde: Date) => {
    const [r] = await db
      .select({
        micro: sql<number>`coalesce(sum(${gastosIa.custoMicrodolares}), 0)::bigint`,
        n: sql<number>`count(*) filter (where ${gastosIa.tipo} = 'resposta')::int`,
        entrada: sql<number>`coalesce(sum(${gastosIa.tokensEntrada}), 0)::bigint`,
        saida: sql<number>`coalesce(sum(${gastosIa.tokensSaida}), 0)::bigint`,
      })
      .from(gastosIa)
      .where(and(gte(gastosIa.criadoEm, desde), doCliente));
    return { micro: Number(r.micro), n: Number(r.n), entrada: Number(r.entrada), saida: Number(r.saida) };
  };
  const [m, h] = await Promise.all([soma(mes), soma(hoje)]);
  const limites = await db
    .select({ l: clinicaIa.limiteMensalCentavos })
    .from(clinicaIa)
    .where(opcoes.clinicaId ? eq(clinicaIa.clinicaId, opcoes.clinicaId) : undefined);
  const limiteCentavos = limites.some((x) => x.l === 0) ? 0 : limites.reduce((t, x) => t + x.l, 0);
  const porDia = m.micro / diaDoMes;
  const previsaoMicro = Math.round(porDia * diasNoMes);
  const restanteMicro = limiteCentavos ? Math.max(0, limiteCentavos * 10_000 - m.micro) : null;
  const diasAteLimite = restanteMicro !== null && porDia > 0 && restanteMicro / porDia <= diasNoMes - diaDoMes ? restanteMicro / porDia : null;
  const [p] = await db.select().from(preferencias).where(eq(preferencias.chave, "ia.cotacao_dolar"));
  const cotacao = Number(p?.valor) > 0 ? Number(p?.valor) : 5.5;
  return {
    mesMicro: m.micro,
    hojeMicro: h.micro,
    respostasMes: m.n,
    respostasHoje: h.n,
    tokensEntrada: m.entrada,
    tokensSaida: m.saida,
    previsaoMicro,
    limiteCentavos,
    restanteMicro,
    diasAteLimite,
    cotacao,
  };
}

/** 1234567 milionésimos → "US$ 1,23" (com 4 casas quando é menos de 1 dólar). */
export const usd = (micro: number) => {
  const v = micro / 1_000_000;
  return `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: v < 1 && v > 0 ? 4 : 2 })}`;
};
export const brl = (micro: number, cotacao: number) =>
  (micro / 1_000_000 * cotacao).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const tokens = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : n >= 10_000 ? `${Math.round(n / 1000)} mil` : n.toLocaleString("pt-BR"));
