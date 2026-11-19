import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaIa, contatos, custosIa, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { salvarChave } from "./integracoes/chaves";
import { descartarRascunho, listarVersoes, publicarPrompt, salvarRascunho } from "./prompt-versoes";
import { lerResposta, simular, TELEFONE_FICTICIO } from "./simulador";

process.env.APP_SECRET_KEY ??= Buffer.alloc(32, 7).toString("base64");

type Fetch = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });

describe("rascunho × publicado", () => {
  it("rascunho não muda o publicado; publicar troca, limpa o rascunho e entra no histórico", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    const ia = async () => (await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, id)))[0];

    await salvarRascunho(db, null, id, "Você é a Bia.");
    expect(await ia()).toMatchObject({ prompt: "", promptRascunho: "Você é a Bia." });

    await publicarPrompt(db, null, id, "Você é a Bia.");
    expect(await ia()).toMatchObject({ prompt: "Você é a Bia.", promptRascunho: null });

    await salvarRascunho(db, null, id, "Você é a Bia, simpática.");
    await descartarRascunho(db, null, id);
    expect((await ia()).promptRascunho).toBeNull();

    // rascunho igual ao publicado = sem rascunho
    await salvarRascunho(db, null, id, "Você é a Bia.");
    expect((await ia()).promptRascunho).toBeNull();

    await publicarPrompt(db, null, id, "Versão 2");
    expect((await listarVersoes(db, id)).map((v) => v.texto)).toEqual(["Versão 2", "Você é a Bia."]);
    await expect(publicarPrompt(db, null, id, "   ")).rejects.toThrow(/vazio/);
  });
});

describe("simulador (contrato do webhook)", () => {
  it("sem webhook cadastrado: avisa que não está ligado, sem chamar nada", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    const f = vi.fn<Fetch>();
    const r = await simular(db, id, { prompt: "P", versaoPrompt: "rascunho", historico: [], mensagem: "oi" }, f as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.erro).toMatch(/ainda não está ligado/);
    expect(f).not.toHaveBeenCalled();
  });

  it("manda o formato do contrato com o segredo e não grava nada nas conversas", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await salvarChave(db, null, "N8N_WEBHOOK_SIMULACAO", "https://webhook.teste/simular");
    await salvarChave(db, null, "N8N_SIMULACAO_SEGREDO", "segredo-123");
    const f = vi.fn<Fetch>(async () => json(200, { resposta: "🤖 Abrimos sábado!", passou_para_humano: false, custo_centavos: 1, observacoes: ["fora do horário"] }));

    const r = await simular(
      db,
      id,
      { prompt: "Você é a Bia.", versaoPrompt: "rascunho", historico: [{ de: "cliente", texto: "Oi", em: "2026-11-19T18:00:00.000Z" }], mensagem: "Abrem sábado?" },
      f as unknown as typeof fetch,
    );
    expect(r).toEqual({ ok: true, resposta: "🤖 Abrimos sábado!", passouParaHumano: false, custoCentavos: 1, observacoes: ["fora do horário"] });

    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://webhook.teste/simular");
    expect(new Headers(init?.headers).get("x-syn-simulacao")).toBe("segredo-123");
    const corpo = JSON.parse(String(init?.body));
    expect(corpo).toMatchObject({
      versao_contrato: 1,
      simulacao: true,
      clinica_id: id,
      prompt: "Você é a Bia.",
      versao_prompt: "rascunho",
      historico: [{ de: "cliente", texto: "Oi" }],
      mensagem: { texto: "Abrem sábado?", telefone: TELEFONE_FICTICIO },
    });
    expect(corpo.regras).toHaveProperty("pausa_humana_minutos");

    // nada gravado
    expect(await db.select().from(contatos)).toHaveLength(0);
    expect(await db.select().from(mensagens)).toHaveLength(0);
    expect(await db.select().from(custosIa)).toHaveLength(0);
  });

  it("lê os erros do n8n em português", () => {
    expect(lerResposta(401, {})).toMatchObject({ ok: false, erro: expect.stringMatching(/segredo/) });
    expect(lerResposta(400, { erro: "Falta o prompt." })).toEqual({ ok: false, erro: "Falta o prompt." });
    expect(lerResposta(200, {})).toMatchObject({ ok: false });
  });
});
