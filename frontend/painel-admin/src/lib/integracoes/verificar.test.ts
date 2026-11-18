import { beforeEach, describe, expect, it, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { salvarChave } from "./chaves";
import { ultimasVerificacoes, verificarGrupo } from "./verificar";

type Fetch = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;
const resposta = (status: number, corpo: unknown = {}) => new Response(JSON.stringify(corpo), { status });

let db: Db;
beforeEach(async () => {
  db = await criarDbTeste();
});

const estado = async () =>
  Object.fromEntries(Object.entries(await ultimasVerificacoes(db)).map(([k, v]) => [k, v.ok]));

describe("verificar chaves de API", () => {
  it("Evolution: endereço e chave aceitos", async () => {
    await salvarChave(db, null, "EVOLUTION_URL", "https://evo.teste");
    await salvarChave(db, null, "EVOLUTION_API_KEY", "boa");
    const f = vi.fn<Fetch>(async () => resposta(200, [{ name: "syn-a" }, { name: "syn-b" }]));
    const r = await verificarGrupo(db, "WhatsApp (Evolution)", { fetch: f as typeof fetch });
    expect(r.find((x) => x.nome === "EVOLUTION_API_KEY")).toMatchObject({ ok: true, detalhe: expect.stringMatching(/2 conexões/) });
    expect(await estado()).toMatchObject({ EVOLUTION_URL: true, EVOLUTION_API_KEY: true });
  });

  it("Evolution: chave errada é inválida; servidor fora do ar marca o endereço", async () => {
    await salvarChave(db, null, "EVOLUTION_URL", "https://evo.teste");
    await salvarChave(db, null, "EVOLUTION_API_KEY", "errada");
    await verificarGrupo(db, "WhatsApp (Evolution)", { fetch: (async () => resposta(401)) as typeof fetch });
    expect(await estado()).toMatchObject({ EVOLUTION_URL: true, EVOLUTION_API_KEY: false });
    await verificarGrupo(db, "WhatsApp (Evolution)", {
      fetch: (async () => {
        throw new TypeError("fetch failed");
      }) as typeof fetch,
    });
    expect(await estado()).toMatchObject({ EVOLUTION_URL: false, EVOLUTION_API_KEY: null });
  });

  it("Telegram: token válido mostra o bot", async () => {
    await salvarChave(db, null, "TELEGRAM_BOT_TOKEN", "1:abc");
    const f = vi.fn<Fetch>(async () => resposta(200, { ok: true, result: { username: "syn_bot" } }));
    const [v] = await verificarGrupo(db, "Telegram", { fetch: f as typeof fetch });
    expect(v).toMatchObject({ ok: true, detalhe: "Bot @syn_bot." });
  });

  it("IA: Anthropic recusada pelo SDK e OpenAI aceita", async () => {
    await salvarChave(db, null, "ANTHROPIC_API_KEY", "sk-ant-errada");
    await salvarChave(db, null, "OPENAI_API_KEY", "sk-boa");
    const recusa = async () => {
      throw new Anthropic.AuthenticationError(401, { type: "error" }, "invalid x-api-key", new Headers());
    };
    const f = vi.fn<Fetch>(async () => resposta(200, { data: [] }));
    await verificarGrupo(db, "IA", { fetch: f as typeof fetch, testarAnthropic: recusa });
    const v = await ultimasVerificacoes(db);
    expect(v.ANTHROPIC_API_KEY).toMatchObject({ ok: false, detalhe: "Chave recusada pela Anthropic." });
    expect(v.OPENAI_API_KEY.ok).toBe(true);
    // a OpenAI recebe a chave no cabeçalho, nunca na URL
    expect(String(f.mock.calls[0][0])).not.toContain("sk-boa");
  });

  it("n8n: endereço responde e chave recusada", async () => {
    await salvarChave(db, null, "N8N_URL", "https://n8n.teste/");
    await salvarChave(db, null, "N8N_API_KEY", "errada");
    const f = vi.fn<Fetch>(async (url) => (String(url).endsWith("/healthz") ? resposta(200) : resposta(401)));
    await verificarGrupo(db, "n8n", { fetch: f as typeof fetch });
    expect(await estado()).toMatchObject({ N8N_URL: true, N8N_API_KEY: false });
  });

  it("Easypanel: chave aceita e chave recusada", async () => {
    await salvarChave(db, null, "EASYPANEL_URL", "https://painel.teste/");
    await salvarChave(db, null, "EASYPANEL_API_TOKEN", "boa");
    const f = vi.fn<Fetch>(async (_u, init) =>
      new Headers(init?.headers).get("authorization") === "Bearer boa" ? resposta(200, {}) : resposta(401),
    );
    await verificarGrupo(db, "Easypanel (servidor)", { fetch: f as typeof fetch });
    expect(await estado()).toMatchObject({ EASYPANEL_URL: true, EASYPANEL_API_TOKEN: true });
    expect(String(f.mock.calls[0][0])).toBe("https://painel.teste/api/getLegacyMonitorSystemStats");
    await salvarChave(db, null, "EASYPANEL_API_TOKEN", "ruim");
    await verificarGrupo(db, "Easypanel (servidor)", { fetch: f as typeof fetch });
    expect(await estado()).toMatchObject({ EASYPANEL_API_TOKEN: false });
  });

  it("chave removida perde o resultado antigo", async () => {
    await salvarChave(db, null, "OPENAI_API_KEY", "sk-boa");
    await verificarGrupo(db, "IA", { fetch: (async () => resposta(200)) as typeof fetch });
    await salvarChave(db, null, "OPENAI_API_KEY", "");
    await verificarGrupo(db, "IA", { fetch: (async () => resposta(200)) as typeof fetch });
    expect((await ultimasVerificacoes(db)).OPENAI_API_KEY).toBeUndefined();
  });
});
