import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { cotacaoDolar, esquecerCotacao } from "./cotacao-dolar";

const resposta = (corpo: unknown, ok = true) =>
  ({ ok, json: async () => corpo }) as Response;

describe("dólar em tempo real", () => {
  beforeEach(() => esquecerCotacao());

  it("usa o Yahoo Finance e calcula a variação do dia", async () => {
    const db = await criarDbTeste();
    const pedidos: string[] = [];
    const c = await cotacaoDolar(db, (async (url: string) => {
      pedidos.push(url);
      return resposta({
        chart: {
          result: [{ meta: { regularMarketPrice: 5.6, previousClose: 5.5 } }],
        },
      });
    }) as typeof fetch);
    expect(pedidos[0]).toContain("finance.yahoo.com");
    expect(c.valor).toBe(5.6);
    expect(c.variacao).toBeCloseTo(1.818, 2);
    expect(c.aoVivo).toBe(true);
  });

  it("se o Yahoo falhar, usa a AwesomeAPI; se as duas falharem, a cotação salva", async () => {
    const db = await criarDbTeste();
    const reserva = await cotacaoDolar(db, (async (url: string) =>
      url.includes("yahoo")
        ? resposta({}, false)
        : resposta({
            USDBRL: { bid: "5.59", pctChange: "-0.03" },
          })) as typeof fetch);
    expect(reserva).toMatchObject({
      valor: 5.59,
      variacao: -0.03,
      aoVivo: true,
    });
    esquecerCotacao();
    const fora = await cotacaoDolar(db, (async () => {
      throw new Error("sem internet");
    }) as typeof fetch);
    expect(fora.aoVivo).toBe(false);
    expect(fora.valor).toBeGreaterThan(0);
  });
});
