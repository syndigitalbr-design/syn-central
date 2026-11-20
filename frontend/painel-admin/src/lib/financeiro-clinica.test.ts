import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicas, custosIa, lancamentos } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { gerarMensalidades } from "./financeiro";
import { financeiroPorClinica, marcarPago, mesesDaClinica, proximoVencimento, salvarVencimento, situacaoDe, vencimentoDoMes } from "./financeiro-clinica";

// 19/11/2026, 15:00 em Brasília
const agora = new Date("2026-11-19T18:00:00Z");

describe("datas de vencimento", () => {
  it("próximo vencimento: este mês se ainda não passou, senão o mês seguinte", () => {
    expect(proximoVencimento("2026-11-19", 25)).toBe("2026-11-25");
    expect(proximoVencimento("2026-11-19", 19)).toBe("2026-11-19");
    expect(proximoVencimento("2026-11-19", 10)).toBe("2026-12-10");
    expect(proximoVencimento("2026-12-20", 10)).toBe("2027-01-10");
  });
  it("dia maior que o mês vira o último dia", () => {
    expect(vencimentoDoMes("2026-02", 31)).toBe("2026-02-28");
  });
  it("atrasada só com mensalidade vencida e não paga", () => {
    expect(situacaoDe([], 10, "2026-11-19")).toBe("sem_cobranca");
    expect(situacaoDe([{ data: "2026-11-01", pagoEm: null }], 25, "2026-11-19")).toBe("em_dia");
    expect(situacaoDe([{ data: "2026-11-01", pagoEm: null }], 10, "2026-11-19")).toBe("atrasada");
    expect(situacaoDe([{ data: "2026-11-01", pagoEm: "2026-11-09" }], 10, "2026-11-19")).toBe("em_dia");
  });
});

describe("financeiro por cliente no banco", () => {
  it("total pago, custo de IA, sobrou, desde quando e situação", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await db.update(clinicas).set({ status: "ativa", mensalidadeCentavos: 50000 }).where(eq(clinicas.id, id));
    await gerarMensalidades(db, "2026-10");
    await gerarMensalidades(db, "2026-11");
    await db.insert(custosIa).values({ clinicaId: id, centavos: 1234 });

    let [c] = await financeiroPorClinica(db, agora);
    expect(c).toMatchObject({ desde: "2026-10-01", situacao: "atrasada", emAtraso: 2, totalPago: 0, custoIa: 1234, sobrou: -1234, proximoVencimento: "2026-12-10" });

    const meses = await mesesDaClinica(db, id, 10, agora);
    expect(meses.map((m) => m.mes)).toEqual(["2026-11", "2026-10"]);
    for (const m of meses) await marcarPago(db, null, m.id, true, agora);
    [c] = await financeiroPorClinica(db, agora);
    expect(c).toMatchObject({ situacao: "em_dia", emAtraso: 0, totalPago: 100000, sobrou: 100000 - 1234 });

    await marcarPago(db, null, meses[0].id, false, agora);
    const [l] = await db.select().from(lancamentos).where(eq(lancamentos.id, meses[0].id));
    expect(l.pagoEm).toBeNull();
  });

  it("dia do vencimento só de 1 a 28", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await expect(salvarVencimento(db, null, id, 31)).rejects.toThrow(/1 a 28/);
    await salvarVencimento(db, null, id, 5);
    const [c] = await db.select().from(clinicas).where(eq(clinicas.id, id));
    expect(c.vencimentoDia).toBe(5);
  });
});
