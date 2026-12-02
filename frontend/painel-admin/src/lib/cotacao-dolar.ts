import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { preferencias } from "@/db/schema";

/**
 * Cotação do dólar em real (03/12/2026, Início). Busca no servidor (AwesomeAPI, grátis, sem chave) e
 * guarda 30 minutos na memória. Se o serviço cair, usa a cotação de Configurações.
 */
type Cotacao = { valor: number; variacao: number | null; em: Date; aoVivo: boolean };
const g = globalThis as unknown as { __synDolar?: { em: number; c: Cotacao } };
const CACHE_MS = 30 * 60_000;

export async function cotacaoDolar(db: Db, buscar: typeof fetch = fetch): Promise<Cotacao> {
  if (g.__synDolar && Date.now() - g.__synDolar.em < CACHE_MS) return g.__synDolar.c;
  try {
    const r = await buscar("https://economia.awesomeapi.com.br/json/last/USD-BRL", { signal: AbortSignal.timeout(4_000), cache: "no-store" });
    const j = (await r.json()) as { USDBRL?: { bid?: string; pctChange?: string; create_date?: string } };
    const valor = Number(j.USDBRL?.bid);
    if (!r.ok || !(valor > 0)) throw new Error("sem cotação");
    const c = { valor, variacao: Number.isFinite(Number(j.USDBRL?.pctChange)) ? Number(j.USDBRL?.pctChange) : null, em: new Date(), aoVivo: true };
    g.__synDolar = { em: Date.now(), c };
    return c;
  } catch {
    const [p] = await db.select().from(preferencias).where(eq(preferencias.chave, "ia.cotacao_dolar"));
    return { valor: Number(p?.valor) > 0 ? Number(p?.valor) : 5.5, variacao: null, em: new Date(), aoVivo: false };
  }
}
