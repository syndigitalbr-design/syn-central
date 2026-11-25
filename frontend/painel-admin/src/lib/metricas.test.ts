import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { contatos, conversas, eventos, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { historicoDoContato, listarContatos } from "./conversas";
import { metricasClinica } from "./metricas";

const d = (s: string) => new Date(`2026-11-${s}T12:00:00Z`);

let db: Db;
let a: string;
let b: string;
let conversaA: string;
let contatoA: string;

beforeEach(async () => {
  db = await criarDbTeste();
  a = await criarClinica(db, null, { nome: "Clínica A", nicho: "odonto" });
  b = await criarClinica(db, null, { nome: "Clínica B", nicho: "odonto" });

  const [ct] = await db.insert(contatos).values({ clinicaId: a, telefone: "5511999999999", nome: "Maria" }).returning();
  contatoA = ct.id;
  const [cv] = await db.insert(conversas).values({ clinicaId: a, contatoId: ct.id, iniciadaEm: d("10") }).returning();
  conversaA = cv.id;
  await db.insert(mensagens).values([
    { clinicaId: a, conversaId: cv.id, direcao: "saida", origem: "ia", texto: "Olá, Maria!", criadaEm: d("10") },
    { clinicaId: a, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "Oi", criadaEm: new Date("2026-11-10T11:59:00Z") },
  ]);
  await db.insert(eventos).values([
    { clinicaId: a, conversaId: cv.id, tipo: "mensagem_recebida", criadoEm: d("10") },
    { clinicaId: a, conversaId: cv.id, tipo: "mensagem_recebida", criadoEm: d("11") },
    { clinicaId: a, conversaId: cv.id, tipo: "mensagem_respondida", criadoEm: d("11") },
    { clinicaId: a, conversaId: cv.id, tipo: "lead", criadoEm: d("11") },
    { clinicaId: a, conversaId: cv.id, tipo: "transferencia", criadoEm: d("20") },
    { clinicaId: b, tipo: "mensagem_recebida", criadoEm: d("10") },
  ]);
});

describe("metricasClinica", () => {
  it("conta direto das conversas, dentro do período e só do cliente pedido", async () => {
    // Maria (cliente A) mandou "Oi" no dia 10; no dia 20 alguém da empresa respondeu pelo celular
    await db.insert(mensagens).values({ clinicaId: a, conversaId: conversaA, direcao: "saida", origem: "humano", texto: "Oi, aqui é a Ana", criadaEm: d("20") });
    const m = await metricasClinica(db, a, d("01"), d("15"));
    expect(m).toMatchObject({ recebidas: 1, transferencias: 0 });
    expect((await metricasClinica(db, a, d("01"), d("30"))).transferencias).toBe(1);
    expect((await metricasClinica(db, b, d("01"), d("30"))).recebidas).toBe(0);
  });
});

describe("conversas", () => {
  it("lista os contatos do cliente com a última mensagem", async () => {
    const lista = await listarContatos(db, { tipo: "clinica", id: a });
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ nome: "Maria", telefone: "5511999999999", total: 2, ultimoTexto: "Olá, Maria!", ultimaOrigem: "ia" });
    expect(await listarContatos(db, { tipo: "clinica", id: b })).toEqual([]);
    expect(conversaA).toBeTruthy();
  });

  it("mensagens em ordem de horário", async () => {
    const m = await historicoDoContato(db, { tipo: "clinica", id: a }, contatoA);
    expect(m.map((x) => x.texto)).toEqual(["Oi", "Olá, Maria!"]);
  });

  it("outro cliente não lê a conversa (multi-cliente)", async () => {
    expect(await historicoDoContato(db, { tipo: "clinica", id: b }, contatoA)).toEqual([]);
  });
});
