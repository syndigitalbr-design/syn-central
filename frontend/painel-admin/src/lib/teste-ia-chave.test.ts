import { describe, expect, it, vi } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { criarClinica } from "./clinicas";
import { adicionarFala, lerConversaTeste, novaRodada } from "./conversa-teste";
import { responderTeste } from "./teste-ia";

describe("teste da IA no painel do cliente", () => {
  it("a conversa de teste do cliente é separada da do admin, mas usa a IA (config) do próprio cliente", async () => {
    const db = await criarDbTeste();
    const cli = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    const chave = `portal:${cli}`;
    adicionarFala(chave, { de: "cliente", texto: "Oi, vocês abrem sábado?", em: new Date().toISOString() });
    const simular = vi.fn(async () => ({ ok: true as const, resposta: "Abrimos sim!", modelo: "m", custoUsd: 0, tokensEntrada: 1, tokensSaida: 1 }));
    await responderTeste(db, cli, novaRodada(chave), { prompt: "p", versaoPrompt: "publicado", quem: "Ana", chave }, { esperar: async () => {}, agora: () => new Date(), avisar: () => {}, simular });
    expect(simular).toHaveBeenCalledWith(db, cli, expect.objectContaining({ prompt: "p", versaoPrompt: "publicado" }));
    expect(lerConversaTeste(chave).falas.map((f) => f.texto)).toEqual(["Oi, vocês abrem sábado?", "Abrimos sim!"]);
    expect(lerConversaTeste(cli).falas).toEqual([]);
  });
});
