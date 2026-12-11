import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { autosalvarRascunho, publicarPrompt } from "./prompt-versoes";

let db: Db;
let id: string;
const ia = async () => (await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, id)))[0];

beforeEach(async () => {
  db = await criarDbTeste();
  id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
});

describe("prompt publicado nunca some da tela", () => {
  it("rascunho vazio não é guardado (o publicado continua aparecendo)", async () => {
    await publicarPrompt(db, null, id, "Você é a Bia.");
    await autosalvarRascunho(db, null, id, "");
    await autosalvarRascunho(db, null, id, "   \n");
    expect(await ia()).toMatchObject({ prompt: "Você é a Bia.", promptRascunho: null });
  });

  it("publicar limpa o rascunho e quem estava editando", async () => {
    await autosalvarRascunho(db, null, id, "Versão nova");
    await publicarPrompt(db, null, id, "Versão nova");
    expect(await ia()).toMatchObject({ prompt: "Versão nova", promptRascunho: null, promptRascunhoPor: null, promptRascunhoEm: null });
  });
});

describe("publicar atualiza o teste do painel do cliente na hora (11/12/2026)", () => {
  it("a conversa de teste do cliente recomeça com o aviso; o aviso não vai para a IA; publicar igual não mexe", async () => {
    const conversa = await import("./conversa-teste");
    const chave = conversa.chaveTestePortal(id);
    await publicarPrompt(db, null, id, "Versão 1");
    conversa.adicionarFala(chave, { de: "cliente", texto: "Oi", em: new Date().toISOString() });
    conversa.adicionarFala(chave, { de: "ia", texto: "Olá (prompt velho)", em: new Date().toISOString() });
    const rodadaAntes = conversa.rodadaAtual(chave);

    await publicarPrompt(db, null, id, "Versão 2");
    const falas = conversa.lerConversaTeste(chave).falas;
    expect(falas.map((f) => f.texto)).toEqual([conversa.AVISO_PROMPT_NOVO]);
    expect(falas[0].sistema).toBe(true);
    // resposta do prompt antigo que estava a caminho não entra (a rodada mudou)
    expect(conversa.rodadaAtual(chave)).toBeGreaterThan(rodadaAntes);
    // o aviso não vai para a IA como conversa
    expect(conversa.pendentesDoTeste(chave)).toEqual({ historico: [], pendentes: [] });
    expect(conversa.historicoDaConversa(chave)).toEqual([]);

    conversa.adicionarFala(chave, { de: "cliente", texto: "Oi de novo", em: new Date().toISOString() });
    await publicarPrompt(db, null, id, "Versão 2");
    expect(conversa.lerConversaTeste(chave).falas).toHaveLength(2);
  });
});
