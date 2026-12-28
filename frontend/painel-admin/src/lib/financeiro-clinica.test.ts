import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicas, custosIa, lancamentos } from "@/db/schema";
import { atualizarClinica, criarClinica } from "./clinicas";
import { gerarMensalidades, mesDe, resumoFinanceiro } from "./financeiro";
import { hojeBrasilia } from "./periodo";
import { financeiroPorClinica, lerImplantacao, marcarPago, mesesDaClinica, proximoVencimento, salvarVencimento, situacaoDe, vencimentoDoMes } from "./financeiro-clinica";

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

describe("mudou no cliente, muda no Dashboard (28/12/2026)", () => {
  const base = { nome: "Bella", nicho: "estetica", status: "ativa" as const };
  it("mensalidade: mudar corrige, zerar tira; a paga fica; o outro cliente e os meses antigos não mudam", async () => {
    const db = await criarDbTeste();
    const mes = mesDe(new Date());
    const [id, outro] = [await criarClinica(db, null, { nome: "Bella", nicho: "estetica" }), await criarClinica(db, null, { nome: "Outra", nicho: "estetica" })];
    const receita = async () => (await resumoFinanceiro(db, mes)).receita;
    await atualizarClinica(db, null, outro, { ...base, nome: "Outra", mensalidadeReais: "100" });
    await atualizarClinica(db, null, id, { ...base, mensalidadeReais: "449" });
    expect(await receita()).toBe(54900);
    await atualizarClinica(db, null, id, { ...base, mensalidadeReais: "500" });
    expect(await receita()).toBe(60000);
    await atualizarClinica(db, null, id, { ...base, mensalidadeReais: "0" });
    expect(await receita()).toBe(10000);
    // zerado direto no banco antes desta correção: abrir o Dashboard já acerta
    await atualizarClinica(db, null, id, { ...base, mensalidadeReais: "449" });
    await db.update(clinicas).set({ mensalidadeCentavos: 0 }).where(eq(clinicas.id, id));
    await gerarMensalidades(db, mes);
    expect(await receita()).toBe(10000);
    // já paga: é dinheiro que entrou
    await atualizarClinica(db, null, id, { ...base, mensalidadeReais: "449" });
    const [m] = await mesesDaClinica(db, id, 10);
    await marcarPago(db, null, m.id, true);
    await atualizarClinica(db, null, id, { ...base, mensalidadeReais: "" });
    expect(await receita()).toBe(54900);
  });

  it("implantação: uma vez só, conta quando paga, não vira mensalidade e sai se zerar", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    const hoje = hojeBrasilia(new Date());
    const ver = async () => (await financeiroPorClinica(db)).find((c) => c.id === id)!;
    await atualizarClinica(db, null, id, { ...base, implantacaoReais: "1.500,00", implantacaoPagaEm: "" });
    expect(await ver()).toMatchObject({ implantacao: { valor: 150000, data: hoje, pagoEm: null }, totalPago: 0, situacao: "sem_cobranca" });
    await atualizarClinica(db, null, id, { ...base, implantacaoReais: "1.500,00", implantacaoPagaEm: "2026-10-05" });
    expect(await ver()).toMatchObject({ implantacao: { data: "2026-10-05", pagoEm: "2026-10-05" }, totalPago: 150000, emAtraso: 0, desde: null });
    expect((await resumoFinanceiro(db, "2026-10")).receita).toBe(150000);
    expect(await db.select().from(lancamentos)).toHaveLength(1);
    // salvar outra coisa, sem o campo, não mexe nela
    await atualizarClinica(db, null, id, { ...base, responsavel: "Ana" });
    expect((await lerImplantacao(db, id))?.valor).toBe(150000);
    await marcarPago(db, null, (await lerImplantacao(db, id))!.id, false);
    expect((await ver()).totalPago).toBe(0);
    await expect(atualizarClinica(db, null, id, { ...base, implantacaoReais: "10", implantacaoPagaEm: "2099-01-01" })).rejects.toThrow(/ainda não chegou/);
    await atualizarClinica(db, null, id, { ...base, implantacaoReais: "" });
    expect(await lerImplantacao(db, id)).toBeNull();
    expect(await db.select().from(lancamentos)).toHaveLength(0);
  });
});
