import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { auditoria } from "@/db/schema";
import { criarClinica, obterClinica } from "@/lib/clinicas";
import { salvarTelegram } from "@/lib/telegram";
import { criarTelegram, validarChatId } from "./telegram";

type Fetch = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;
const resposta = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status });

describe("validarChatId", () => {
  it("aceita números, inclusive negativos de grupo", () => {
    expect(validarChatId("-1001234567890")).toBe(true);
    expect(validarChatId("123456")).toBe(true);
  });
  it("rejeita texto, vazio e sinal solto", () => {
    expect(validarChatId("abc")).toBe(false);
    expect(validarChatId("")).toBe(false);
    expect(validarChatId("-")).toBe(false);
    expect(validarChatId("-100 123")).toBe(false);
  });
});

describe("Telegram enviar", () => {
  it("chama sendMessage com o chat e o texto, token só na URL do servidor", async () => {
    const f = vi.fn<Fetch>(async () => resposta(200, { ok: true, result: {} }));
    await criarTelegram({ token: "123:abc", fetch: f as typeof fetch }).enviar("-100", "oi");
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(JSON.parse(String(init?.body))).toMatchObject({ chat_id: "-100", text: "oi" });
  });

  it("erros da API viram mensagem amigável, sem o token", async () => {
    const casos: [number, string, RegExp][] = [
      [400, "Bad Request: chat not found", /não encontrou esse grupo/],
      [403, "Forbidden: bot was kicked from the supergroup chat", /não está no grupo/],
      [401, "Unauthorized", /TELEGRAM_BOT_TOKEN/],
    ];
    for (const [status, description, esperado] of casos) {
      const f = vi.fn<Fetch>(async () => resposta(status, { ok: false, error_code: status, description }));
      const e = await criarTelegram({ token: "123:abc", fetch: f as typeof fetch })
        .enviar("-100", "oi")
        .catch((x: Error) => x);
      expect((e as Error).message).toMatch(esperado);
      expect((e as Error).message).not.toContain("123:abc");
    }
  });
});

describe("salvarTelegram", () => {
  let db: Db;
  let id: string;
  beforeEach(async () => {
    db = await criarDbTeste();
    id = await criarClinica(db, null, { nome: "Clínica Sorriso", nicho: "odonto" });
  });

  it("grava chat ID e link, com auditoria antes/depois", async () => {
    await salvarTelegram(db, null, id, { chatId: " -1001234567890 ", link: "https://t.me/+abc" });
    const c = await obterClinica(db, id);
    expect(c?.telegram).toMatchObject({ chatId: "-1001234567890", link: "https://t.me/+abc" });
    const a = (await db.select().from(auditoria)).find((l) => l.acao === "telegram.salvar");
    expect(a?.antes).toMatchObject({ chatId: null });
    expect(a?.depois).toMatchObject({ chatId: "-1001234567890" });
  });

  it("chat ID inválido ou link fora do Telegram é recusado", async () => {
    await expect(salvarTelegram(db, null, id, { chatId: "abc", link: "" })).rejects.toThrow(/Chat ID/);
    await expect(
      salvarTelegram(db, null, id, { chatId: "-100", link: "https://golpe.com" }),
    ).rejects.toThrow(/t\.me/);
  });

  it("chat ID vazio desliga o Telegram da clínica", async () => {
    await salvarTelegram(db, null, id, { chatId: "-100", link: "" });
    await salvarTelegram(db, null, id, { chatId: "", link: "" });
    expect((await obterClinica(db, id))?.telegram.chatId).toBeNull();
  });
});
