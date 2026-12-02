import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { preferencias } from "@/db/schema";

/**
 * Cotação do dólar em real (03/12/2026, Início), em tempo real. Busca no servidor, grátis e sem chave:
 * 1. Yahoo Finance (BRL=X): atualiza a cada poucos segundos, o mesmo valor que aparece numa pesquisa;
 * 2. AwesomeAPI, se o Yahoo falhar (às vezes atrasa um ou dois minutos).
 * Guarda 5 segundos na memória (a tela pergunta de 5 em 5 s). Se os dois caírem, usa a última
 * cotação boa ou a de Configurações.
 */
type Cotacao = {
  valor: number;
  variacao: number | null;
  em: Date;
  aoVivo: boolean;
};
const g = globalThis as unknown as { __synDolar?: { em: number; c: Cotacao } };
const CACHE_MS = 5_000;

type Buscar = typeof fetch;

async function doYahoo(buscar: Buscar): Promise<Cotacao> {
  const r = await buscar(
    "https://query1.finance.yahoo.com/v8/finance/chart/BRL=X?interval=1m&range=1d",
    {
      signal: AbortSignal.timeout(4_000),
      cache: "no-store",
      headers: { "user-agent": "Mozilla/5.0" },
    },
  );
  const j = (await r.json()) as {
    chart?: {
      result?: {
        meta?: {
          regularMarketPrice?: number;
          chartPreviousClose?: number;
          previousClose?: number;
        };
      }[];
    };
  };
  const m = j.chart?.result?.[0]?.meta;
  const valor = Number(m?.regularMarketPrice);
  if (!r.ok || !(valor > 0)) throw new Error("Yahoo sem cotação");
  const antes = Number(m?.previousClose ?? m?.chartPreviousClose);
  return {
    valor,
    variacao: antes > 0 ? (valor / antes - 1) * 100 : null,
    em: new Date(),
    aoVivo: true,
  };
}

async function daAwesome(buscar: Buscar): Promise<Cotacao> {
  const r = await buscar(
    "https://economia.awesomeapi.com.br/json/last/USD-BRL",
    { signal: AbortSignal.timeout(4_000), cache: "no-store" },
  );
  const j = (await r.json()) as {
    USDBRL?: { bid?: string; pctChange?: string };
  };
  const valor = Number(j.USDBRL?.bid);
  if (!r.ok || !(valor > 0)) throw new Error("AwesomeAPI sem cotação");
  return {
    valor,
    variacao: Number.isFinite(Number(j.USDBRL?.pctChange))
      ? Number(j.USDBRL?.pctChange)
      : null,
    em: new Date(),
    aoVivo: true,
  };
}

export async function cotacaoDolar(
  db: Db,
  buscar: Buscar = fetch,
): Promise<Cotacao> {
  if (g.__synDolar && Date.now() - g.__synDolar.em < CACHE_MS)
    return g.__synDolar.c;
  for (const fonte of [doYahoo, daAwesome]) {
    try {
      const c = await fonte(buscar);
      g.__synDolar = { em: Date.now(), c };
      return c;
    } catch {
      // tenta a próxima fonte
    }
  }
  // as duas piscaram: a última cotação boa (de até 1 hora) vale mais que a fixa de Configurações
  if (g.__synDolar && Date.now() - g.__synDolar.em < 60 * 60_000)
    return g.__synDolar.c;
  const [p] = await db
    .select()
    .from(preferencias)
    .where(eq(preferencias.chave, "ia.cotacao_dolar"));
  return {
    valor: Number(p?.valor) > 0 ? Number(p?.valor) : 5.5,
    variacao: null,
    em: new Date(),
    aoVivo: false,
  };
}

/** Para os testes: esquece a cotação guardada. */
export const esquecerCotacao = () => delete g.__synDolar;
