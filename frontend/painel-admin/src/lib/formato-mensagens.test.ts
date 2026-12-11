import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { criarClinica } from "./clinicas";
import { decidirPartes, formatoDoCliente, instalarFormatoMensagens, NICHO_FORMATO, SUB_FORMATO } from "./formato-mensagens";
import { definirComportamentoCliente, instalarCatalogo, lerComportamento } from "./ia-contexto";
import { dividirResposta } from "./ritmo-ia";

let db: Db;
let cli: string;
beforeEach(async () => {
  db = await criarDbTeste();
  cli = await criarClinica(db, null, { nome: "Oficina", nicho: "outro" });
  await instalarCatalogo(db);
});

describe("formato das mensagens (tudo junto ou picotada)", () => {
  it("instala o nicho uma vez só, com 3 opções de 'escolha uma'", async () => {
    expect(await instalarFormatoMensagens(db)).toBe(true);
    expect(await instalarFormatoMensagens(db)).toBe(false);
    const cats = await lerComportamento(db);
    expect(cats.find((c) => c.id === NICHO_FORMATO)?.escolha).toBe("uma");
    expect(cats.filter((c) => c.nichoId === NICHO_FORMATO).map((c) => c.id)).toEqual(Object.values(SUB_FORMATO));
  });

  it("o cliente escolhe; o sistema decide quebrar (mesmo com Ritmo padrão) ou juntar (mesmo com Realista)", async () => {
    await instalarFormatoMensagens(db);
    expect(await formatoDoCliente(db, cli)).toBeNull();
    await definirComportamentoCliente(db, null, cli, [SUB_FORMATO.picotada]);
    expect(await formatoDoCliente(db, cli)).toBe("picotada");
    expect(decidirPartes("padrao", "picotada", 4)).toEqual({ quebrar: true, maxPartes: 6, blocoPartes: false });
    expect(decidirPartes("realista", "junto", 4)).toEqual({ quebrar: false, maxPartes: 1, blocoPartes: false });
    expect(decidirPartes("realista", null, 4)).toEqual({ quebrar: true, maxPartes: 4, blocoPartes: true });
    expect(decidirPartes("padrao", null, 4).quebrar).toBe(false);
  });

  it("picotada: a resposta do exemplo vira 6 mensagens", () => {
    const r = "Bom dia! Tudo bem sim.\n\nPode levar sim. São R$ 24 pelos 2 alicates, a R$ 12 cada.\n\nSe preferir deixar na oficina, é na Rua João Batista Mantovani, 243, Porto Feliz\n\nde segunda a sexta das 9h às 17h e aos sábados das 9h às 14h\n\nSe quiser que o Vanderson busque, a taxa é R$ 6.\n\nQual dos dois fica melhor pra você?";
    expect(dividirResposta(r, decidirPartes("padrao", "picotada", 4).maxPartes)).toHaveLength(6);
  });
});
