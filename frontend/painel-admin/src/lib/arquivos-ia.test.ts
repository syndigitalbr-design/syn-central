import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { baseArquivos, baseConhecimento, clinicaIa, clinicaWhatsapp, contatos, conversas, enviosIa, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { rodarAtendente, type DepsAtendente } from "./ia-atendente";
import { rodarCarteiro } from "./carteiro-ia";
import { foiEnvioDaIa } from "./envios-ia";
import { acharArquivoPeloNome, adicionarNaBase, guardarArquivoDaBase } from "./ia-contexto";
import type { Evolution } from "./integracoes/evolution";
import type { ClienteIa } from "./simulador";
import { blocoArquivosIa, extrairSinais } from "./sinais-ia";

/** A IA manda um arquivo da base (ex.: cardápio em PDF) quando o contato pede (18/12/2026). */
const AGORA = new Date("2026-12-18T12:00:00Z");
const PDF = Buffer.from("%PDF-1.4 cardapio de teste");

describe("marca de arquivo", () => {
  it("sai do texto e vira a lista de arquivos pedidos, sem repetir", () => {
    const s = extrairSinais("Claro! Segue o cardápio 🍕\n[[SYN:ARQUIVO|Cardápio]]\n[[SYN:ARQUIVO|Cardápio]]");
    expect(s.texto).toBe("Claro! Segue o cardápio 🍕");
    expect(s.arquivos).toEqual(["Cardápio"]);
    expect(extrairSinais("Oi").arquivos).toEqual([]);
  });

  it("acha o arquivo sem ligar para maiúscula, acento e espaços", () => {
    const lista = [{ id: "1", nome: "Cardápio Rock's" }];
    expect(acharArquivoPeloNome(lista, " cardapio  rock's ")?.id).toBe("1");
    expect(acharArquivoPeloNome(lista, "Tabela")).toBeUndefined();
  });

  it("sem arquivo liberado, a IA não recebe instrução nenhuma", () => {
    expect(blocoArquivosIa([])).toBe("");
    expect(blocoArquivosIa(["Cardápio"])).toContain("[[SYN:ARQUIVO|Cardápio]]");
  });

  it("cardápio em várias fotos: todas as marcas saem do texto, na ordem", () => {
    const nomes = Array.from({ length: 8 }, (_, i) => `Cardápio ${i + 1}`);
    const r = extrairSinais(`Segue o cardápio 🍕\n${nomes.map((n) => `[[SYN:ARQUIVO|${n}]]`).join("\n")}`);
    expect(r.texto).toBe("Segue o cardápio 🍕");
    expect(r.arquivos).toEqual(nomes);
    expect(blocoArquivosIa(nomes)).toMatch(/uma marca por linha/);
  });
});

describe("de ponta a ponta (atendente + carteiro)", () => {
  let db: Db;
  let clinica: string;
  let conversa: string;
  let item: string;

  function deps(texto: string) {
    const create = vi.fn(async (_p: unknown) => ({
      model: "claude-haiku-5-5",
      stop_reason: "end_turn",
      content: [{ type: "text", text: texto }],
      usage: { input_tokens: 10, output_tokens: 10 },
    }));
    let n = 0;
    const enviarTexto = vi.fn(async (_i: string, _n: string, _t: string, _a?: number) => `OUT-${++n}`);
    const enviarMidia = vi.fn(async (_i: string, _n: string, _m: Record<string, unknown>) => `MID-${++n}`);
    const d: DepsAtendente = {
      evo: async () => ({ enviarTexto, enviarMidia }) as unknown as Evolution,
      claude: () => ({ beta: { messages: { create } } }) as unknown as ClienteIa,
      chave: async () => "sk-ant-teste",
      agora: () => AGORA,
      carteiroSeparado: true,
    };
    const depois = (ms: number) => ({ ...d, agora: () => new Date(AGORA.getTime() + ms) });
    return { d, create, enviarTexto, enviarMidia, depois };
  }

  beforeEach(async () => {
    db = await criarDbTeste();
    clinica = await criarClinica(db, null, { nome: "Rock's", nicho: "estetica" });
    await db.update(clinicaWhatsapp).set({ instancia: "syn-rocks", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, clinica));
    await db
      .update(clinicaIa)
      .set({ modoResposta: "ia", ligada: true, prompt: "Você é o atendimento da Rock's.", modelo: "claude-haiku-5-5" })
      .where(eq(clinicaIa.clinicaId, clinica));
    const [ct] = await db.insert(contatos).values({ clinicaId: clinica, telefone: "5515999990000", nome: "Ana" }).returning();
    const [cv] = await db.insert(conversas).values({ clinicaId: clinica, contatoId: ct.id }).returning();
    conversa = cv.id;
    item = await adicionarNaBase(db, null, clinica, { nome: "Cardápio", texto: "Calabresa R$ 84", origem: "arquivo", arquivoTipo: "application/pdf" });
    expect(await guardarArquivoDaBase(db, clinica, item, { nome: "cardapio.pdf", tipo: "application/pdf", dados: PDF })).toBe(true);
    await db.insert(mensagens).values({
      clinicaId: clinica,
      conversaId: conversa,
      direcao: "entrada",
      origem: "paciente",
      texto: "me manda o cardápio?",
      whatsappId: "IN-1",
      criadaEm: new Date(AGORA.getTime() - 20_000),
    });
  });

  it("liberado: manda o texto e, depois, o PDF; a cópia que volta não pausa a IA", async () => {
    await db.update(baseConhecimento).set({ iaEnvia: true }).where(eq(baseConhecimento.id, item));
    const f = deps("Claro! Segue o cardápio 🍕\n[[SYN:ARQUIVO|cardapio]]");
    expect((await rodarAtendente(db, f.d)).respondidas).toBe(1);
    const pedido = f.create.mock.calls[0][0] as { system: { text: string }[] };
    expect(pedido.system.some((b) => b.text.includes("[[SYN:ARQUIVO|Cardápio]]"))).toBe(true);

    const fila = await db.select().from(enviosIa).orderBy(enviosIa.ordem);
    expect(fila.map((e) => [e.texto, e.arquivoBaseId])).toEqual([
      ["Claro! Segue o cardápio 🍕", null],
      ["Cardápio", item],
    ]);
    for (let i = 0; i < 3; i++) await rodarCarteiro(db, f.depois(60_000), true);
    expect(f.enviarTexto).toHaveBeenCalledTimes(1);
    expect(f.enviarMidia).toHaveBeenCalledTimes(1);
    expect(f.enviarMidia.mock.calls[0][2]).toMatchObject({
      tipo: "document",
      base64: PDF.toString("base64"),
      mimetype: "application/pdf",
      nomeArquivo: "cardapio.pdf",
      legenda: "Cardápio",
    });
    const daIa = (await db.select().from(mensagens)).filter((m) => m.origem === "ia").map((m) => m.texto);
    expect(daIa).toEqual(["Claro! Segue o cardápio 🍕", "[documento] Cardápio"]);
    // a cópia do WhatsApp (com ou sem legenda) é reconhecida como da IA
    expect(foiEnvioDaIa(conversa, "[documento] Cardápio")).toBe(true);
    expect(foiEnvioDaIa(conversa, "[documento]")).toBe(true);
  });

  it("o contato escreve no meio das fotos: todas saem mesmo assim, na ordem (23/12/2026)", async () => {
    const nomes = ["Cardápio 1", "Cardápio 2", "Cardápio 3"];
    for (const [i, nome] of nomes.entries()) {
      const [b] = await db.insert(baseConhecimento).values({ clinicaId: clinica, nome, texto: "foto", origem: "arquivo", iaEnvia: true, criadoEm: new Date(AGORA.getTime() + i) }).returning();
      await db.insert(baseArquivos).values({ baseId: b.id, clinicaId: clinica, nomeArquivo: `${i}.jpg`, tipo: "image/jpeg", conteudo: "AAAA" });
    }
    const f = deps(`Seguem as fotos!\n${nomes.map((n) => `[[SYN:ARQUIVO|${n}]]`).join("\n")}`);
    await rodarAtendente(db, f.d);
    for (let i = 0; i < 2; i++) await rodarCarteiro(db, f.depois(60_000), true); // texto e 1ª foto
    await db.insert(mensagens).values({ clinicaId: clinica, conversaId: conversa, direcao: "entrada", origem: "paciente", texto: "obrigado!", criadaEm: new Date(AGORA.getTime() + 30_000) });
    for (let i = 0; i < 4; i++) await rodarCarteiro(db, f.depois(60_000), true);
    expect(f.enviarMidia.mock.calls.map((c) => [c[2].tipo, c[2].legenda])).toEqual(nomes.map((n) => ["image", n]));
  });

  it("não liberado: a marca é ignorada e nenhum arquivo sai", async () => {
    const f = deps("Segue!\n[[SYN:ARQUIVO|Cardápio]]");
    await rodarAtendente(db, f.d);
    const pedido = f.create.mock.calls[0][0] as { system: { text: string }[] };
    expect(pedido.system.some((b) => b.text.includes("SYN:ARQUIVO"))).toBe(false);
    const fila = await db.select().from(enviosIa);
    expect(fila.map((e) => e.arquivoBaseId)).toEqual([null]);
  });

  it("arquivo apagado da base antes de sair: a parte é cancelada, sem erro", async () => {
    await db.update(baseConhecimento).set({ iaEnvia: true }).where(eq(baseConhecimento.id, item));
    const f = deps("Segue!\n[[SYN:ARQUIVO|Cardápio]]");
    await rodarAtendente(db, f.d);
    await db.delete(baseConhecimento).where(eq(baseConhecimento.id, item));
    for (let i = 0; i < 3; i++) await rodarCarteiro(db, f.depois(60_000), true);
    expect(f.enviarMidia).not.toHaveBeenCalled();
    const [arq] = (await db.select().from(enviosIa)).filter((e) => e.arquivoBaseId);
    expect(arq.status).toBe("cancelada");
  });
});
