import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { auditoria, clinicas, contatos, conversas, custosIa, eventos, lancamentos, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import {
  apagarLancamento,
  atendimentoGeral,
  criarLancamento,
  despesasPorCategoria,
  gerarMensalidades,
  mesDe,
  resumoClinicas,
  resumoFinanceiro,
  serieMensal,
} from "./financeiro";

let db: Db;
let a: string;
let b: string;

beforeEach(async () => {
  db = await criarDbTeste();
  a = await criarClinica(db, null, { nome: "Clínica A", nicho: "odonto" });
  b = await criarClinica(db, null, { nome: "Clínica B", nicho: "fisio" });
  await db.update(clinicas).set({ status: "ativa", mensalidadeCentavos: 50000 }).where(eq(clinicas.id, a));
  await db.update(clinicas).set({ status: "pausada", mensalidadeCentavos: 30000 }).where(eq(clinicas.id, b));
});

describe("mesDe", () => {
  it("usa o horário de Brasília (00:30 UTC do dia 1º ainda é o mês anterior)", () => {
    expect(mesDe(new Date("2026-12-01T00:30:00Z"))).toBe("2026-11");
    expect(mesDe(new Date("2026-12-01T03:30:00Z"))).toBe("2026-12");
  });
});

describe("mensalidades automáticas", () => {
  it("gera uma receita por cliente ativo com mensalidade, sem repetir", async () => {
    expect(await gerarMensalidades(db, "2026-11")).toBe(1);
    expect(await gerarMensalidades(db, "2026-11")).toBe(0);
    const l = await db.select().from(lancamentos);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({
      tipo: "receita", categoria: "mensalidade", valorCentavos: 50000, data: "2026-11-01", automatico: true, clinicaId: a,
    });
  });
});

describe("lançamentos", () => {
  it("cria despesa com valor em reais, audita, e apaga", async () => {
    const id = await criarLancamento(db, null, {
      tipo: "despesa", categoria: "servidor", descricao: "Hostinger KVM 1", valorReais: "49,90", data: "2026-11-05",
    });
    const [l] = await db.select().from(lancamentos).where(eq(lancamentos.id, id));
    expect(l.valorCentavos).toBe(4990);
    await apagarLancamento(db, null, id);
    expect(await db.select().from(lancamentos)).toHaveLength(0);
    const acoes = (await db.select().from(auditoria)).map((x) => x.acao);
    expect(acoes).toContain("lancamento.criar");
    expect(acoes).toContain("lancamento.apagar");
  });

  it("categoria precisa combinar com o tipo; valor e data precisam ser válidos", async () => {
    const base = { descricao: "Teste", data: "2026-11-05" };
    await expect(
      criarLancamento(db, null, { ...base, tipo: "receita", categoria: "servidor", valorReais: "10" }),
    ).rejects.toThrow(/categoria/i);
    await expect(
      criarLancamento(db, null, { ...base, tipo: "despesa", categoria: "servidor", valorReais: "0" }),
    ).rejects.toThrow(/valor/i);
    await expect(
      criarLancamento(db, null, { ...base, tipo: "despesa", categoria: "servidor", valorReais: "10", data: "05/11/2026" }),
    ).rejects.toThrow(/data/i);
  });
});

describe("resumos do Dashboard", () => {
  beforeEach(async () => {
    await gerarMensalidades(db, "2026-11"); // +500,00
    await criarLancamento(db, null, {
      tipo: "despesa", categoria: "servidor", descricao: "VPS", valorReais: "50", data: "2026-11-05",
    });
    await criarLancamento(db, null, {
      tipo: "receita", categoria: "implantacao", descricao: "Implantação A", valorReais: "300", data: "2026-10-20",
    });
    await db.insert(custosIa).values([
      { clinicaId: a, centavos: 1200, criadoEm: new Date("2026-11-10T12:00:00Z") },
      { clinicaId: a, centavos: 800, criadoEm: new Date("2026-11-11T12:00:00Z") },
      { clinicaId: b, centavos: 500, criadoEm: new Date("2026-10-10T12:00:00Z") },
    ]);
  });

  it("resumo do mês soma receitas, despesas lançadas e custo da IA", async () => {
    expect(await resumoFinanceiro(db, "2026-11")).toEqual({
      receita: 50000, despesa: 5000 + 2000, custoIa: 2000, lucro: 50000 - 7000,
    });
    expect(await resumoFinanceiro(db, "2026-10")).toEqual({
      receita: 30000, despesa: 500, custoIa: 500, lucro: 29500,
    });
  });

  it("série dos últimos meses em ordem, com meses vazios zerados", async () => {
    const s = await serieMensal(db, "2026-11", 3);
    expect(s.map((m) => m.mes)).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(s[0]).toMatchObject({ receita: 0, despesa: 0, lucro: 0 });
    expect(s[2]).toMatchObject({ receita: 50000, despesa: 7000, lucro: 43000 });
  });

  it("despesas por categoria juntam lançamentos e IA, maior primeiro", async () => {
    expect(await despesasPorCategoria(db, "2026-11")).toEqual([
      { categoria: "servidor", centavos: 5000 },
      { categoria: "ia", centavos: 2000 },
    ]);
  });

  it("resumo dos clientes: contagem por situação e lucro de cada um", async () => {
    const r = await resumoClinicas(db, "2026-11");
    expect(r.contagem).toMatchObject({ ativa: 1, pausada: 1, implantacao: 0, total: 2 });
    const ca = r.clinicas.find((c) => c.id === a)!;
    expect(ca).toMatchObject({ mensalidade: 50000, custoIa: 2000, lucro: 48000 });
  });

  it("atendimento geral soma as mensagens de todos os clientes no período", async () => {
    for (const [cli, tel, dia] of [[a, "5511900000001", "10"], [b, "5511900000002", "11"]] as const) {
      const [ct] = await db.insert(contatos).values({ clinicaId: cli, telefone: tel }).returning();
      const [cv] = await db.insert(conversas).values({ clinicaId: cli, contatoId: ct.id }).returning();
      await db.insert(mensagens).values({ clinicaId: cli, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "oi", criadaEm: new Date(`2026-11-${dia}T12:00:00Z`) });
    }
    await db.insert(eventos).values({ clinicaId: b, tipo: "agendamento", criadoEm: new Date("2026-11-11T12:00:00Z") });
    expect(await atendimentoGeral(db, "2026-11")).toMatchObject({ recebidas: 2, agendamentos: 1 });
  });
});
