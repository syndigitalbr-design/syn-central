import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { contatos, conversas, custosIa, eventos, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { criarLancamento } from "./financeiro";
import {
  agrupamentoAuto,
  dadosPeriodo,
  periodoAnterior,
  periodoDoAtalho,
} from "./periodo";

const HOJE = "2026-11-18";

describe("períodos", () => {
  it("atalhos em horário de Brasília", () => {
    expect(periodoDoAtalho("hoje", HOJE)).toEqual({ de: "2026-11-18", ate: "2026-11-18" });
    expect(periodoDoAtalho("7d", HOJE)).toEqual({ de: "2026-11-12", ate: "2026-11-18" });
    expect(periodoDoAtalho("mes", HOJE)).toEqual({ de: "2026-11-01", ate: "2026-11-18" });
    expect(periodoDoAtalho("mes_passado", HOJE)).toEqual({ de: "2026-10-01", ate: "2026-10-31" });
    expect(periodoDoAtalho("ano", HOJE)).toEqual({ de: "2026-01-01", ate: "2026-11-18" });
  });

  it("período anterior tem o mesmo tamanho e termina no dia antes", () => {
    expect(periodoAnterior({ de: "2026-11-12", ate: "2026-11-18" })).toEqual({ de: "2026-11-05", ate: "2026-11-11" });
  });

  it("agrupamento automático: dia até 45 dias, semana até ~6 meses, depois mês", () => {
    expect(agrupamentoAuto({ de: "2026-11-01", ate: "2026-11-30" })).toBe("dia");
    expect(agrupamentoAuto({ de: "2026-08-01", ate: "2026-11-30" })).toBe("semana");
    expect(agrupamentoAuto({ de: "2026-01-01", ate: "2026-11-30" })).toBe("mes");
  });
});

describe("dadosPeriodo", () => {
  let db: Db;
  let a: string;
  beforeEach(async () => {
    db = await criarDbTeste();
    a = await criarClinica(db, null, { nome: "Clínica A", nicho: "odonto" });
    await criarLancamento(db, null, { tipo: "receita", categoria: "mensalidade", descricao: "Mensalidade", valorReais: "500", data: "2026-11-02" });
    await criarLancamento(db, null, { tipo: "despesa", categoria: "servidor", descricao: "Servidor", valorReais: "50", data: "2026-11-04" });
    await criarLancamento(db, null, { tipo: "despesa", categoria: "servidor", descricao: "fora", valorReais: "99", data: "2026-10-30" });
    await db.insert(custosIa).values({ clinicaId: a, centavos: 700, criadoEm: new Date("2026-11-04T15:00:00Z") });
    // mensagens contadas das conversas (24/11/2026); agendamento ainda vem dos eventos
    const [ct] = await db.insert(contatos).values({ clinicaId: a, telefone: "5511999990000", criadoEm: new Date("2026-10-01T12:00:00Z") }).returning();
    const [cv] = await db.insert(conversas).values({ clinicaId: a, contatoId: ct.id }).returning();
    await db.insert(mensagens).values([
      { clinicaId: a, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "oi", criadaEm: new Date("2026-11-02T13:00:00Z") },
      // 01:00 UTC do dia 3 = 22:00 do dia 2 em Brasília
      { clinicaId: a, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "oi?", criadaEm: new Date("2026-11-03T01:00:00Z") },
    ]);
    await db.insert(eventos).values({ clinicaId: a, tipo: "agendamento", criadoEm: new Date("2026-11-04T13:00:00Z") });
  });

  it("pontos por dia, com dias vazios zerados e fuso de Brasília", async () => {
    const d = await dadosPeriodo(db, { de: "2026-11-01", ate: "2026-11-05" }, "dia");
    expect(d.pontos.map((p) => p.chave)).toEqual(["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"]);
    expect(d.pontos[1]).toMatchObject({ receita: 50000, recebidas: 2 });
    expect(d.pontos[3]).toMatchObject({ despesa: 5000 + 700, custoIa: 700, agendamentos: 1, lucro: -5700 });
    expect(d.totais).toMatchObject({ receita: 50000, despesa: 5700, lucro: 44300, recebidas: 2, agendamentos: 1 });
  });

  it("agrupado por mês junta os dias e ignora o que está fora do período", async () => {
    const d = await dadosPeriodo(db, { de: "2026-11-01", ate: "2026-11-30" }, "mes");
    expect(d.pontos).toHaveLength(1);
    expect(d.pontos[0]).toMatchObject({ chave: "2026-11", receita: 50000, despesa: 5700 });
  });

  it("agrupado por semana começa na segunda-feira", async () => {
    const d = await dadosPeriodo(db, { de: "2026-11-01", ate: "2026-11-15" }, "semana");
    // 01/11/2026 é domingo → semana de 26/10; depois 02/11 e 09/11
    expect(d.pontos.map((p) => p.chave)).toEqual(["2026-10-26", "2026-11-02", "2026-11-09"]);
    expect(d.pontos[1]).toMatchObject({ receita: 50000, recebidas: 2 });
  });
});
