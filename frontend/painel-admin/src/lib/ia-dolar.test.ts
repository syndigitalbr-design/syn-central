import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { gastosIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { usd } from "./gasto-ia";
import { iaUsdNoPeriodo, iaUsdPorCliente } from "./ia-dolar";

describe("IA em dólar no dashboard", () => {
  it("soma o livro de gastos por dia (Brasília) e por cliente; hoje/mês/ano/total", async () => {
    const db = await criarDbTeste();
    const a = await criarClinica(db, null, { nome: "Clínica A", nicho: "odonto" });
    const b = await criarClinica(db, null, { nome: "Clínica B", nicho: "odonto" });
    await db.insert(gastosIa).values([
      { clinicaId: a, tipo: "resposta", custoMicrodolares: 2_300, criadoEm: new Date("2026-12-10T15:00:00Z") },
      { clinicaId: a, tipo: "resposta", custoMicrodolares: 1_700, criadoEm: new Date("2026-12-11T02:00:00Z") }, // 10/12 23h em Brasília
      { clinicaId: b, tipo: "simulador", custoMicrodolares: 500_000, criadoEm: new Date("2026-12-11T15:00:00Z") },
      { clinicaId: a, tipo: "resposta", custoMicrodolares: 9_000, criadoEm: new Date("2026-11-20T15:00:00Z") },
    ]);
    const p = await iaUsdNoPeriodo(db, { de: "2026-12-10", ate: "2026-12-11" });
    expect(p.total).toBe(504_000);
    expect(p.porDia.get("2026-12-10")).toBe(4_000);
    expect(p.porClinica.get(a)).toBe(4_000);
    const c = await iaUsdPorCliente(db, new Date("2026-12-11T18:00:00Z"));
    expect(c.get(a)).toEqual({ hoje: 0, mes: 4_000, ano: 13_000, total: 13_000 });
    expect(c.get(b)?.hoje).toBe(500_000);
    expect(usd(504_000)).toBe("US$ 0,504");
  });
});

describe("IA em dólar: o que é de antes do livro", () => {
  it("custo só em reais (antes do 1º registro do livro) volta para dólar pela cotação do painel", async () => {
    const db = await criarDbTeste();
    const { custosIa, preferencias } = await import("@/db/schema");
    const a = await criarClinica(db, null, { nome: "Clínica A", nicho: "odonto" });
    await db.insert(preferencias).values({ chave: "ia.cotacao_dolar", valor: 5 }).onConflictDoUpdate({ target: preferencias.chave, set: { valor: 5 } });
    await db.insert(custosIa).values([
      { clinicaId: a, centavos: 500, criadoEm: new Date("2026-12-01T15:00:00Z") }, // R$ 5 = US$ 1 (antes do livro)
      { clinicaId: a, centavos: 999, criadoEm: new Date("2026-12-05T15:00:00Z") }, // depois do livro: não soma (já está no livro)
    ]);
    await db.insert(gastosIa).values({ clinicaId: a, tipo: "resposta", custoMicrodolares: 250_000, criadoEm: new Date("2026-12-03T15:00:00Z") });
    const p = await iaUsdNoPeriodo(db, { de: "2026-11-30", ate: "2026-12-10" });
    expect(p.total).toBe(1_250_000);
    expect((await iaUsdPorCliente(db, new Date("2026-12-11T18:00:00Z"))).get(a)?.total).toBe(1_250_000);
  });
});
