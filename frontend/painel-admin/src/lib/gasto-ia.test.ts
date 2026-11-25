import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaIa, contatos, conversas, mensagens, respostasIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { cortes, resumoGastoIa } from "./gasto-ia";

describe("gasto da IA no mês", () => {
  it("soma as respostas do mês e de hoje (Brasília), tokens, previsão e quanto falta", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await db.update(clinicaIa).set({ limiteMensalCentavos: 1000 }).where(eq(clinicaIa.clinicaId, id)); // US$ 10
    const [ct] = await db.insert(contatos).values({ clinicaId: id, telefone: "5511999990000" }).returning();
    const [cv] = await db.insert(conversas).values({ clinicaId: id, contatoId: ct.id }).returning();
    const agora = new Date("2026-11-11T15:00:00Z"); // dia 11, 12h em Brasília
    const resposta = async (quando: Date, micro: number) => {
      const [m] = await db.insert(mensagens).values({ clinicaId: id, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "oi", criadaEm: quando }).returning();
      await db.insert(respostasIa).values({ mensagemId: m.id, clinicaId: id, conversaId: cv.id, status: "respondida", custoMicrodolares: micro, tokensEntrada: 2000, tokensSaida: 200, criadoEm: quando });
    };
    await resposta(new Date("2026-11-11T13:00:00Z"), 500_000); // hoje
    await resposta(new Date("2026-11-02T13:00:00Z"), 500_000); // este mês
    await resposta(new Date("2026-10-30T13:00:00Z"), 9_000_000); // mês passado: não conta
    const g = await resumoGastoIa(db, { clinicaId: id, agora });
    expect(g).toMatchObject({ mesMicro: 1_000_000, hojeMicro: 500_000, respostasMes: 2, respostasHoje: 1, tokensEntrada: 4000, tokensSaida: 400, restanteMicro: 9_000_000 });
    // US$ 1 em 10,5 dias → ≈ US$ 2,86 em 30 dias
    expect(g.previsaoMicro).toBeGreaterThan(2_800_000);
    expect(g.previsaoMicro).toBeLessThan(2_900_000);
  });

  it("o mês vira à meia-noite de Brasília", () => {
    expect(cortes(new Date("2026-12-01T02:00:00Z")).mes.toISOString()).toBe("2026-11-01T03:00:00.000Z");
  });
});
