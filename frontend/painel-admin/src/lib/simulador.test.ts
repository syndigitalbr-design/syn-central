import Anthropic from "@anthropic-ai/sdk";
import { BLOCO_CONVERSA_VIVA, BLOCO_SINAL_AGENDA } from "./sinais-ia";
import { SEM_AGENDA_REAL } from "./agenda-ia";
import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaIa, contatos, custosIa, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { custoUsd, dolaresParaCampo, lerDolares } from "./ia-modelos";
import { salvarChave } from "./integracoes/chaves";
import { descartarRascunho, listarVersoes, publicarPrompt, salvarRascunho } from "./prompt-versoes";
import { montarPedidoIa, simular, type ClienteIa } from "./simulador";
import { BLOCO_SEGURANCA } from "./ia-contexto";

process.env.APP_SECRET_KEY ??= Buffer.alloc(32, 7).toString("base64");

/** Claude de mentira: guarda o pedido e devolve a resposta (ou lança o erro) que o teste quiser. */
function claudeFalso(resposta: unknown) {
  const create = vi.fn(async (_p: unknown) => {
    if (resposta instanceof Error) throw resposta;
    return resposta;
  });
  const criar = vi.fn((_k: string) => ({ beta: { messages: { create } } }) as unknown as ClienteIa);
  return { criar, create };
}

const ok = (texto: string, stop = "end_turn") => ({
  model: "claude-haiku-5-5",
  stop_reason: stop,
  content: [{ type: "text", text: texto }],
  usage: { input_tokens: 2000, output_tokens: 200 },
});

async function preparar(opcoes: { chave?: boolean; modelo?: string } = {}) {
  const db = await criarDbTeste();
  const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
  // ritmoModo "padrao": estes testes conferem a lista de instruções do Tempo padrão (o humanizado tem os dele)
  await db.update(clinicaIa).set({ modelo: opcoes.modelo ?? "claude-haiku-5-5", agendaLigada: true, ritmoModo: "padrao" }).where(eq(clinicaIa.clinicaId, id));
  if (opcoes.chave !== false) await salvarChave(db, null, "ANTHROPIC_API_KEY", "sk-ant-teste");
  return { db, id };
}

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
    await publicarPrompt(db, null, id, "Versão 2");
    expect((await listarVersoes(db, id)).map((v) => v.texto)).toEqual(["Versão 2", "Você é a Bia."]);
    // pode publicar vazio (24/11/2026): a IA fica "crua"
    await publicarPrompt(db, null, id, "");
  });
});

describe("pedido para a IA (igual para o simulador e para o motor do n8n)", () => {
  it("o prompt vai exatamente como foi escrito, sem nada acrescentado", () => {
    const prompt = "Você é a Bia. NUNCA fale de preço de botox.\nResponda em até 2 frases.";
    const p = montarPedidoIa("claude-haiku-5-5", prompt, [], "Oi");
    expect(p.system).toBe(prompt);
    expect(p.messages).toEqual([{ role: "user", content: "Oi" }]);
    expect(p.model).toBe("claude-haiku-5-5");
  });

  it("contato → user, IA → assistant; começa pelo contato e junta falas seguidas", () => {
    const h = [
      { de: "ia" as const, texto: "Olá!", em: "" },
      { de: "cliente" as const, texto: "Oi", em: "" },
      { de: "cliente" as const, texto: "tudo bem?", em: "" },
      { de: "ia" as const, texto: "Tudo! Como ajudo?", em: "" },
    ];
    expect(montarPedidoIa("claude-haiku-5-5", "P", h, "Quanto custa?").messages).toEqual([
      { role: "user", content: "Oi\ntudo bem?" },
      { role: "assistant", content: "Tudo! Como ajudo?" },
      { role: "user", content: "Quanto custa?" },
    ]);
  });
});

describe("simulador (Claude direto pelo painel)", () => {
  it("responde com a Claude, calcula o custo em dólar e não grava nada nas conversas", async () => {
    const { db, id } = await preparar();
    const f = claudeFalso(ok("Abrimos sábado das 8h às 12h."));
    const r = await simular(db, id, { prompt: "Você é a Bia.", versaoPrompt: "rascunho", historico: [], mensagem: "Abrem sábado?" }, f.criar);
    expect(r).toMatchObject({ ok: true, resposta: "Abrimos sábado das 8h às 12h.", tokensEntrada: 2000, tokensSaida: 200 });
    expect(r.ok && r.custoUsd).toBeCloseTo(custoUsd("claude-haiku-5-5", 2000, 200)!, 10);
    expect(f.criar).toHaveBeenCalledWith("sk-ant-teste");
    // a regra fixa de segurança vai antes; o prompt, intacto, por último
    expect(f.create.mock.calls[0][0]).toMatchObject({ model: "claude-haiku-5-5" });
    expect((f.create.mock.calls[0][0] as { system: unknown[] }).system.at(-4)).toMatchObject({ text: "Você é a Bia." });
    // a regra da conversa ao vivo (fixa) fecha o cache, antes da data (11/12/2026)
    expect((f.create.mock.calls[0][0] as { system: unknown[] }).system.at(-3)).toMatchObject({ text: BLOCO_CONVERSA_VIVA, cache_control: { type: "ephemeral" } });
    // a data e a hora de agora vão no fim, depois da marca de cache
    expect((f.create.mock.calls[0][0] as { system: { text: string }[] }).system.at(-2)!.text).toMatch(/^Data e hora agora: /);
    // agenda ligada sem Google conectado (03/12/2026): a IA não confirma horário
    expect((f.create.mock.calls[0][0] as { system: { text: string }[] }).system.at(-1)!.text).toBe(SEM_AGENDA_REAL);
    expect((f.create.mock.calls[0][0] as { system: unknown[] }).system[0]).toMatchObject({ text: BLOCO_SEGURANCA });
    expect(await db.select().from(contatos)).toHaveLength(0);
    expect(await db.select().from(mensagens)).toHaveLength(0);
    expect(await db.select().from(custosIa)).toHaveLength(0);
  });

  it("explica o que falta: chave, modelo, prompt", async () => {
    const semChave = await preparar({ chave: false });
    const f = claudeFalso(ok("x"));
    const p = { prompt: "P", versaoPrompt: "rascunho" as const, historico: [], mensagem: "Oi" };
    expect(await simular(semChave.db, semChave.id, p, f.criar)).toMatchObject({ ok: false, erro: expect.stringMatching(/chave da Anthropic/) });
    const semModelo = await preparar({ modelo: "" });
    expect(await simular(semModelo.db, semModelo.id, p, f.criar)).toMatchObject({ ok: false, erro: expect.stringMatching(/Escolha o modelo/) });
    expect(f.create).not.toHaveBeenCalled();
    // prompt vazio (IA "crua"): vão só as regras fixas (segurança e, com a agenda ligada, o registro de horário)
    const crua = await preparar();
    await simular(crua.db, crua.id, { ...p, prompt: "" }, f.criar);
    expect((f.create.mock.calls[0][0] as { system: unknown[] }).system).toEqual([
      { type: "text", text: BLOCO_SEGURANCA },
      { type: "text", text: BLOCO_SINAL_AGENDA },
      { type: "text", text: BLOCO_CONVERSA_VIVA, cache_control: { type: "ephemeral" } },
      { type: "text", text: expect.stringMatching(/^Data e hora agora: /) },
      { type: "text", text: SEM_AGENDA_REAL },
    ]);
  });

  it("recusa e erros da Anthropic viram frases em português", async () => {
    const { db, id } = await preparar();
    const p = { prompt: "P", versaoPrompt: "rascunho" as const, historico: [], mensagem: "Oi" };
    expect(await simular(db, id, p, claudeFalso(ok("", "refusal")).criar)).toMatchObject({ ok: false, erro: expect.stringMatching(/se recusou/) });
    const chaveRuim = new Anthropic.AuthenticationError(401, { type: "error" }, "invalid x-api-key", new Headers());
    expect(await simular(db, id, p, claudeFalso(chaveRuim).criar)).toMatchObject({ ok: false, erro: expect.stringMatching(/recusou a chave/) });
  });
});

describe("dólar no limite de gasto", () => {
  it("campo vazio quando não há limite; aceita 20 e 20,50", () => {
    expect(lerDolares("")).toBe(0);
    expect(lerDolares("20")).toBe(2000);
    expect(lerDolares("20,50")).toBe(2050);
    expect(lerDolares("US$ 1.234,56")).toBe(123456);
    expect(lerDolares("abc")).toBeNull();
    expect(dolaresParaCampo(0)).toBe("");
    expect(dolaresParaCampo(2000)).toBe("20");
    expect(dolaresParaCampo(2050)).toBe("20,50");
  });
});

describe("tokens lidos por parte (11/12/2026)", () => {
  it("divide na proporção do tamanho, a soma bate, e o que veio a mais das ferramentas fica separado", async () => {
    const { detalharEntrada } = await import("./simulador");
    const d = detalharEntrada(1000, 1300, 800, { regras: 8000, conversa: 1500, mensagem: 500 });
    expect(d).toEqual({ regras: 800, conversa: 150, mensagem: 50, ferramentas: 300, doCache: 800 });
    expect(d.regras + d.conversa + d.mensagem + d.ferramentas).toBe(1300);
  });

  it("dólares por parte: resposta e cache no preço próprio, o resto pelos tokens; a soma bate com o total", async () => {
    const { detalharEntrada, custoPorParte } = await import("./simulador");
    const { textoGasto } = await import("./teste-ia");
    const { custoDoUso } = await import("./ia-modelos");
    const usos = [
      { input_tokens: 200, cache_read_input_tokens: 800, output_tokens: 50 },
      { input_tokens: 300, output_tokens: 30 },
    ];
    const d = detalharEntrada(1000, 1300, 800, { regras: 8000, conversa: 1500, mensagem: 500 });
    const c = custoPorParte("claude-sonnet-5-5", usos, d)!;
    const micro = (v: number) => Math.round(v * 1_000_000);
    expect({ regras: micro(c.regras), conversa: micro(c.conversa), mensagem: micro(c.mensagem), ferramentas: micro(c.ferramentas), resposta: micro(c.resposta) }).toEqual({
      regras: 80,
      conversa: 300,
      mensagem: 100,
      ferramentas: 600,
      resposta: 800,
    });
    const total = usos.reduce((t, u) => t + custoDoUso("claude-sonnet-5-5", u)!, 0);
    expect(c.regras + c.conversa + c.mensagem + c.ferramentas + c.resposta).toBeCloseTo(total, 12);
    expect(custoPorParte("modelo-que-nao-existe", usos, d)).toBeNull();

    const texto = textoGasto({ custoUsd: total, tokensEntrada: 1300, tokensSaida: 80, entradaDetalhe: d, custoPartes: c });
    expect(texto.split("\n")).toEqual([
      "💵 Esta resposta custou US$ 0,00188 · 1.380 tokens (da sua mensagem até a resposta da IA)",
      "• Sua mensagem: ≈ 50 tokens · US$ 0,00010",
      "• Conversa até aqui: ≈ 150 tokens · US$ 0,00030",
      "• Regras e prompt: ≈ 800 tokens · US$ 0,00008 (800 do cache, mais barato)",
      "• Agenda (ferramentas): 300 tokens · US$ 0,00060",
      "• Resposta da IA (escrita): 80 tokens · US$ 0,00080",
    ]);
  });
});
