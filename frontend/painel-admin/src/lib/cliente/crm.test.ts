import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { contatos } from "@/db/schema";
import { criarClinica } from "@/lib/clinicas";
import {
  anotarNoCrm,
  atividadesDoContato,
  avancarSozinho,
  concluirTarefaCrm,
  criarContatoCrm,
  criarTarefaCrm,
  ETAPAS_PADRAO,
  etapasDoCliente,
  funilCliente,
  moverNoCrm,
  planilhaCrm,
  salvarEtapas,
  salvarNoCrm,
  tarefasAbertas,
} from "./crm";

let db: Db;
let alfa: string;
let beta: string;
const contato = async (clinicaId: string, nome: string, telefone = `55119${Math.floor(Math.random() * 1e8)}`) =>
  (await db.insert(contatos).values({ clinicaId, telefone, nome }).returning())[0].id;
const base = { valor: "", proximoContato: "", notas: "" };

beforeEach(async () => {
  db = await criarDbTeste();
  alfa = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
  beta = await criarClinica(db, null, { nome: "Beta", nicho: "estetica" });
});

describe("CRM do cliente", () => {
  it("todos começam em Novos; grupos ficam de fora; mover guarda o histórico e não perde os dados", async () => {
    const maria = await contato(alfa, "Maria");
    const joao = await contato(alfa, "João");
    await contato(alfa, "Grupo", "120363@g.us");
    expect((await funilCliente(db, alfa)).colunas[0].cartoes.map((c) => c.nome).sort()).toEqual(["João", "Maria"]);

    await moverNoCrm(db, alfa, maria, "perdido", "Ana");
    await salvarNoCrm(db, alfa, joao, { etapa: "cliente", valor: "1.500,00", proximoContato: "", notas: " Fechou ", etiquetas: "vip, Clareamento, vip", origem: "Instagram" }, "Ana");
    const f = await funilCliente(db, alfa);
    expect(f).toMatchObject({ total: 2, ganhoCentavos: 150000, conversao: 50, ticketCentavos: 150000, etiquetas: ["Clareamento", "vip"] });
    await moverNoCrm(db, alfa, joao, "conversando", "Ana");
    const j = (await funilCliente(db, alfa)).cartoes.find((c) => c.nome === "João")!;
    expect(j).toMatchObject({ valorCentavos: 150000, notas: "Fechou", origem: "Instagram" });
    expect((await atividadesDoContato(db, alfa, joao)).historico.map((h) => h.texto)).toEqual(["Virou cliente para Em conversa", "Novos contatos para Virou cliente"]);
  });

  it("isolamento: nada de outra clínica é lido, movido, anotado nem concluído", async () => {
    const bia = await contato(beta, "Bia");
    await criarTarefaCrm(db, beta, bia, { texto: "Ligar", venceEm: "" });
    const [t] = await tarefasAbertas(db, beta);
    await expect(moverNoCrm(db, alfa, bia, "cliente")).rejects.toThrow(/não encontrado/);
    await expect(anotarNoCrm(db, alfa, bia, "oi")).rejects.toThrow(/não encontrado/);
    await expect(concluirTarefaCrm(db, alfa, t.id)).rejects.toThrow(/não encontrada/);
    expect((await funilCliente(db, alfa)).total).toBe(0);
    expect(await tarefasAbertas(db, alfa)).toEqual([]);
    expect((await atividadesDoContato(db, alfa, bia)).tarefas).toEqual([]);
  });

  it("entradas inválidas são recusadas", async () => {
    const ana = await contato(alfa, "Ana");
    await expect(moverNoCrm(db, alfa, ana, "qualquer")).rejects.toThrow(/Etapa/);
    await expect(salvarNoCrm(db, alfa, ana, { ...base, etapa: "novo", valor: "abc" })).rejects.toThrow(/Valor/);
    await expect(salvarNoCrm(db, alfa, ana, { ...base, etapa: "novo", email: "x" })).rejects.toThrow(/E-mail/);
    await expect(criarContatoCrm(db, alfa, { nome: "Z", telefone: "123" })).rejects.toThrow(/Telefone/);
  });

  it("tarefas: vencem, aparecem como atrasadas e somem ao concluir", async () => {
    const ana = await contato(alfa, "Ana");
    await criarTarefaCrm(db, alfa, ana, { texto: "Mandar orçamento", venceEm: "2026-11-20" }, "Carla");
    const hoje = new Date("2026-11-29T15:00:00Z");
    let f = await funilCliente(db, alfa, { situacao: "atrasadas" }, hoje);
    expect(f.atrasadas).toBe(1);
    expect(f.cartoes[0]).toMatchObject({ nome: "Ana", tarefasAbertas: 1, atrasada: true });
    await concluirTarefaCrm(db, alfa, (await tarefasAbertas(db, alfa))[0].id);
    f = await funilCliente(db, alfa, {}, hoje);
    expect(f.atrasadas).toBe(0);
    expect((await atividadesDoContato(db, alfa, ana)).historico[0]).toMatchObject({ tipo: "tarefa", texto: "Mandar orçamento" });
  });

  it("etapas: renomear, criar e apagar; quem estava na apagada volta para o começo", async () => {
    const ana = await contato(alfa, "Ana");
    await moverNoCrm(db, alfa, ana, "agendado");
    const semAgendado = ETAPAS_PADRAO.filter((e) => e.chave !== "agendado").map((e) => (e.chave === "conversando" ? { ...e, nome: "Negociando" } : e));
    await salvarEtapas(db, alfa, [...semAgendado.slice(0, 2), { nome: "Orçamento", tipo: "aberta" }, ...semAgendado.slice(2)]);
    expect((await etapasDoCliente(db, alfa)).map((e) => e.nome)).toEqual(["Novos contatos", "Negociando", "Orçamento", "Virou cliente", "Perdido"]);
    expect((await funilCliente(db, alfa)).colunas[0].cartoes.map((c) => c.nome)).toEqual(["Ana"]);
    expect(await etapasDoCliente(db, beta)).toEqual(ETAPAS_PADRAO);
    await expect(salvarEtapas(db, alfa, semAgendado.filter((e) => e.tipo !== "ganho"))).rejects.toThrow(/venda feita/);
  });

  it("avanço automático só anda para a frente e respeita o que a empresa decidiu", async () => {
    const ana = await contato(alfa, "Ana");
    expect(await avancarSozinho(db, alfa, ana, "agendado")).toBe(true);
    expect(await avancarSozinho(db, alfa, ana, "conversando")).toBe(false);
    await moverNoCrm(db, alfa, ana, "perdido");
    expect(await avancarSozinho(db, alfa, ana, "agendado")).toBe(false);
  });

  it("contato manual, número repetido recusado, busca e planilha sem fórmula", async () => {
    await criarContatoCrm(db, alfa, { nome: "=HYPERLINK()", telefone: "(11) 98888-7777", interesse: "Implante", valor: "900" });
    await expect(criarContatoCrm(db, alfa, { nome: "Outro", telefone: "11988887777" })).rejects.toThrow(/já está/);
    expect((await funilCliente(db, alfa, { busca: "implan" })).cartoes).toHaveLength(1);
    expect((await funilCliente(db, alfa, { busca: "88887777" })).cartoes).toHaveLength(1);
    expect((await funilCliente(db, alfa, { busca: "nada" })).cartoes).toHaveLength(0);
    expect(await planilhaCrm(db, alfa)).toContain(`"'=HYPERLINK()"`);
  });
});
