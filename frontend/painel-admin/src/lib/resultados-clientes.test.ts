import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { contatos, conversas, eventos, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { resultadosDosClientes } from "./resultados-clientes";

describe("resultados dos clientes (Dashboard)", () => {
  it("conta recebidas, respostas da IA, contatos, horas, pedidos de pessoa e horários, só do período", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    const [c] = await db.insert(contatos).values({ clinicaId: id, telefone: "5511999990000" }).returning();
    const [cv] = await db.insert(conversas).values({ clinicaId: id, contatoId: c.id }).returning();
    const em = new Date("2026-12-10T15:00:00Z");
    const fora = new Date("2026-11-10T15:00:00Z");
    for (const [origem, criadaEm] of [["paciente", em], ["ia", em], ["ia", em], ["paciente", fora]] as const) {
      await db.insert(mensagens).values({ clinicaId: id, conversaId: cv.id, direcao: origem === "ia" ? "saida" : "entrada", origem, texto: "x", criadaEm });
    }
    await db.insert(eventos).values([
      { clinicaId: id, conversaId: cv.id, tipo: "transferencia", dados: {}, criadoEm: em },
      { clinicaId: id, conversaId: cv.id, tipo: "agendamento", dados: {}, criadoEm: em },
    ]);
    const [r] = await resultadosDosClientes(db, new Date("2026-12-01T03:00:00Z"), new Date("2027-01-01T03:00:00Z"));
    expect(r).toMatchObject({ nome: "Bella", recebidas: 1, respostasIa: 2, contatos: 1, pediuPessoa: 1, agendados: 1, horas: 0.1 });
  });
});
