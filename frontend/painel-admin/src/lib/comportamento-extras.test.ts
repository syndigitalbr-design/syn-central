import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { lerComportamento } from "./ia-contexto";
import { instalarNomeSaudacao, NICHO_NOME, SUB_NOME_SAUDACAO } from "./comportamento-extras";

describe("subnicho do nome: na saudação e nos momentos importantes", () => {
  it("entra uma vez, logo depois do 'Só na saudação', e não volta se for apagado", async () => {
    const db = await criarDbTeste();
    expect(await instalarNomeSaudacao(db)).toBe(true);
    const lista = await lerComportamento(db);
    const doNicho = lista.filter((c) => c.nichoId === NICHO_NOME).map((c) => c.nome);
    expect(doNicho.indexOf(SUB_NOME_SAUDACAO.nome)).toBe(doNicho.indexOf("Só na saudação") + 1);
    expect(SUB_NOME_SAUDACAO.texto).toMatch(/NUNCA pergunte o nome/);
    expect(await instalarNomeSaudacao(db)).toBe(false);
  });
});
