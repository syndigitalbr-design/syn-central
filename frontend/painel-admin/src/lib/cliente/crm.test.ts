import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { contatos } from "@/db/schema";
import { criarClinica } from "@/lib/clinicas";
import { funilCliente, moverNoCrm, salvarNoCrm } from "./crm";

let db: Db;
let alfa: string;
let beta: string;
const contato = async (clinicaId: string, nome: string, telefone = `55119${Math.floor(Math.random() * 1e8)}`) =>
  (await db.insert(contatos).values({ clinicaId, telefone, nome }).returning())[0].id;

beforeEach(async () => {
  db = await criarDbTeste();
  alfa = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
  beta = await criarClinica(db, null, { nome: "Beta", nicho: "estetica" });
});

describe("CRM do cliente", () => {
  it("todos os contatos começam em Novos; grupos ficam de fora; mover e salvar", async () => {
    const maria = await contato(alfa, "Maria");
    const joao = await contato(alfa, "João");
    await contato(alfa, "Grupo", "120363@g.us");
    let f = await funilCliente(db, alfa);
    expect(f.total).toBe(2);
    expect(f.colunas[0].cartoes.map((c) => c.nome).sort()).toEqual(["João", "Maria"]);

    await moverNoCrm(db, alfa, maria, "agendado");
    await salvarNoCrm(db, alfa, joao, { etapa: "cliente", valor: "1.500,00", proximoContato: "2026-12-01", notas: " Fechou o clareamento " });
    f = await funilCliente(db, alfa);
    expect(f.colunas.find((c) => c.etapa === "agendado")!.cartoes.map((c) => c.nome)).toEqual(["Maria"]);
    const j = f.colunas.find((c) => c.etapa === "cliente")!.cartoes[0];
    expect(j).toMatchObject({ nome: "João", valorCentavos: 150000, proximoContato: "2026-12-01", notas: "Fechou o clareamento" });
    expect(f).toMatchObject({ ganhoCentavos: 150000, conversao: 50 });
    // mover de novo não perde o valor nem as notas
    await moverNoCrm(db, alfa, joao, "conversando");
    expect((await funilCliente(db, alfa)).colunas.find((c) => c.etapa === "conversando")!.cartoes[0]).toMatchObject({ valorCentavos: 150000, notas: "Fechou o clareamento" });
  });

  it("uma clínica não vê nem mexe nos contatos de outra; valores inválidos são recusados", async () => {
    const deBeta = await contato(beta, "Bia");
    await expect(moverNoCrm(db, alfa, deBeta, "cliente")).rejects.toThrow(/não encontrado/);
    expect((await funilCliente(db, alfa)).total).toBe(0);
    const ana = await contato(alfa, "Ana");
    await expect(moverNoCrm(db, alfa, ana, "qualquer")).rejects.toThrow(/Etapa/);
    await expect(salvarNoCrm(db, alfa, ana, { etapa: "novo", valor: "abc", proximoContato: "", notas: "" })).rejects.toThrow(/Valor/);
  });
});
