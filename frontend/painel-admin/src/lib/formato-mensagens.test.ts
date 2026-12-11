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
    expect(decidirPartes("padrao", "picotada", 4)).toMatchObject({ quebrar: true, maxPartes: 4, blocoPartes: false });
    expect(decidirPartes("padrao", "pouco", 2).maxPartes).toBe(2);
    expect(decidirPartes("realista", "junto", 4)).toMatchObject({ quebrar: false, maxPartes: 1, blocoPartes: false });
    expect(decidirPartes("realista", null, 4)).toMatchObject({ quebrar: true, maxPartes: 4, blocoPartes: true });
    expect(decidirPartes("padrao", null, 4).quebrar).toBe(false);
  });

  it("picotada com o máximo em 6: a resposta do exemplo vira 6 mensagens", () => {
    const r = "Bom dia! Tudo bem sim.\n\nPode levar sim. São R$ 24 pelos 2 alicates, a R$ 12 cada.\n\nSe preferir deixar na oficina, é na Rua João Batista Mantovani, 243, Porto Feliz\n\nde segunda a sexta das 9h às 17h e aos sábados das 9h às 14h\n\nSe quiser que o Vanderson busque, a taxa é R$ 6.\n\nQual dos dois fica melhor pra você?";
    expect(dividirResposta(r, decidirPartes("padrao", "picotada", 6).maxPartes)).toHaveLength(6);
  });
});

describe("o sistema picota quando a IA manda um bloco só (11/12/2026)", () => {
  it("picotada: quebra pelas frases, sem cortar abreviação, valor ou lista", async () => {
    const { picotarResposta, blocoFormato } = await import("./formato-mensagens");
    const bloco = "Bom dia! Tudo bem sim. Pode trazer sim, fica R$ 50,00 o serviço. Se preferir vir aqui, é na Av. Brasil, 100. Qual fica melhor pra você?";
    expect(picotarResposta([bloco], "picotada", 6)).toEqual([
      "Bom dia!",
      "Tudo bem sim.",
      "Pode trazer sim, fica R$ 50,00 o serviço.",
      "Se preferir vir aqui, é na Av. Brasil, 100.",
      "Qual fica melhor pra você?",
    ]);
    // a IA já quebrou: respeita
    expect(picotarResposta(["Oi!", "Temos sim.", "Quer marcar?"], "picotada", 6)).toEqual(["Oi!", "Temos sim.", "Quer marcar?"]);
    // lista fica inteira
    expect(picotarResposta(["Temos:\n- limpeza\n- clareamento"], "picotada", 6)).toEqual(["Temos:\n- limpeza\n- clareamento"]);
    // pouco: no máximo 3, juntando os vizinhos mais curtos
    expect(picotarResposta([bloco], "pouco", 3)).toHaveLength(3);
    // máximo respeitado
    expect(picotarResposta([bloco], "picotada", 2)).toHaveLength(2);
    // sem formato escolhido ou tudo junto: não mexe
    expect(picotarResposta([bloco], null, 4)).toEqual([bloco]);
    expect(blocoFormato("picotada")).toMatch(/UMA IDEIA POR MENSAGEM/);
    expect(blocoFormato(null)).toBeNull();
  });
});

describe("✂️ Como picotar (nicho Mensagens picotadas)", () => {
  it("salva só o máximo e a pausa; salvar o Ritmo sem eles mantém o que estava", async () => {
    const { criarDbTeste } = await import("@/db/teste");
    const { criarClinica } = await import("./clinicas");
    const { salvarPicotar, salvarRitmo } = await import("./ia");
    const { clinicaIa } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    const lerIa = async (_d: unknown, c: string) => (await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, c)))[0];
    const { lerRitmo } = await import("./ritmo-ia");
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Clínica X", nicho: "odonto" });
    await salvarPicotar(db, null, id, { maxPartes: 6, pausaSeg: 2.5 });
    expect(lerRitmo((await lerIa(db, id)).ritmo)).toMatchObject({ maxPartes: 6, pausaEntrePartesSeg: 2.5 });
    await salvarRitmo(db, null, id, { modo: "padrao", segundos: "10", ritmo: { janelaRapida: { de: 0, ate: 40 } } });
    expect(lerRitmo((await lerIa(db, id)).ritmo)).toMatchObject({ maxPartes: 6, pausaEntrePartesSeg: 2.5 });
    await expect(salvarPicotar(db, null, id, { maxPartes: 9, pausaSeg: 1 })).rejects.toThrow(/1 a 8/);
  });
});
