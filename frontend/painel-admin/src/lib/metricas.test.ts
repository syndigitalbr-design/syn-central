import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { contatos, conversas, eventos, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { listarConversas, mensagensDaConversa } from "./conversas";
import { metricasClinica } from "./metricas";

const d = (s: string) => new Date(`2026-11-${s}T12:00:00Z`);

let db: Db;
let a: string;
let b: string;
let conversaA: string;

beforeEach(async () => {
  db = await criarDbTeste();
  a = await criarClinica(db, null, { nome: "Clínica A", nicho: "odonto" });
  b = await criarClinica(db, null, { nome: "Clínica B", nicho: "odonto" });

  const [ct] = await db.insert(contatos).values({ clinicaId: a, telefone: "5511999999999", nome: "Maria" }).returning();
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
  it("conta por tipo dentro do período e só da clínica pedida", async () => {
    expect(await metricasClinica(db, a, d("01"), d("15"))).toEqual({
      recebidas: 2, respondidas: 1, leads: 1, agendamentos: 0, transferencias: 0,
    });
    expect((await metricasClinica(db, a, d("01"), d("30"))).transferencias).toBe(1);
    expect((await metricasClinica(db, b, d("01"), d("30"))).recebidas).toBe(1);
  });
});

describe("conversas", () => {
  it("lista as conversas da clínica com o contato", async () => {
    const lista = await listarConversas(db, a);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ nome: "Maria", telefone: "5511999999999", mensagens: 2 });
    expect(await listarConversas(db, b)).toEqual([]);
  });

  it("mensagens em ordem de horário", async () => {
    const m = await mensagensDaConversa(db, a, conversaA);
    expect(m.map((x) => x.texto)).toEqual(["Oi", "Olá, Maria!"]);
  });

  it("outra clínica não lê a conversa (multi-cliente)", async () => {
    expect(await mensagensDaConversa(db, b, conversaA)).toEqual([]);
  });
});
