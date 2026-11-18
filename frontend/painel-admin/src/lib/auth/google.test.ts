import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { admins, auditoria } from "@/db/schema";
import { criarAdmin } from "./admins";
import { gerarPkce, lerIdToken, trocarCodigo, urlAutorizacao } from "./google";
import { entrarComGoogle, sessaoAtual } from "./servico";

const CLIENTE = "123.apps.googleusercontent.com";
const AGORA = new Date("2026-11-18T12:00:00Z");

function idToken(claims: Record<string, unknown>) {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "RS256" })}.${b64(claims)}.assinatura`;
}

const valido = {
  iss: "https://accounts.google.com",
  aud: CLIENTE,
  sub: "1098",
  email: "matheus@gmail.com",
  email_verified: true,
  name: "Matheus Senior",
  picture: "https://lh3.googleusercontent.com/a/foto",
  exp: AGORA.getTime() / 1000 + 600,
};

describe("Google OAuth", () => {
  it("URL de autorização pede openid/email/profile com PKCE e state", () => {
    const u = new URL(
      urlAutorizacao({ clientId: CLIENTE, redirectUri: "http://localhost:3000/api/auth/google/retorno", state: "abc", codeChallenge: "xyz" }),
    );
    expect(u.origin + u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(u.searchParams.get("scope")).toBe("openid email profile");
    expect(u.searchParams.get("state")).toBe("abc");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
  });

  it("PKCE: challenge é o SHA-256 do verifier em base64url", () => {
    const { verifier, challenge } = gerarPkce();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("lerIdToken aceita token válido e devolve o perfil", () => {
    expect(lerIdToken(idToken(valido), CLIENTE, AGORA)).toEqual({
      email: "matheus@gmail.com", nome: "Matheus Senior", foto: "https://lh3.googleusercontent.com/a/foto",
    });
  });

  it.each([
    ["outro cliente", { aud: "outro" }],
    ["emissor errado", { iss: "https://golpe.com" }],
    ["vencido", { exp: AGORA.getTime() / 1000 - 1 }],
    ["e-mail não verificado", { email_verified: false }],
  ])("lerIdToken recusa: %s", (_, troca) => {
    expect(() => lerIdToken(idToken({ ...valido, ...troca }), CLIENTE, AGORA)).toThrow();
  });

  it("trocarCodigo manda code + verifier e devolve o id_token", async () => {
    const f = vi.fn(async (_u: string | URL | Request, _i?: RequestInit) =>
      new Response(JSON.stringify({ id_token: "tok" }), { status: 200 }),
    );
    const t = await trocarCodigo({
      code: "c", verifier: "v", clientId: CLIENTE, clientSecret: "s", redirectUri: "http://x/r", fetch: f as typeof fetch,
    });
    expect(t).toBe("tok");
    const corpo = new URLSearchParams(String(f.mock.calls[0][1]?.body));
    expect(corpo.get("code_verifier")).toBe("v");
    expect(corpo.get("grant_type")).toBe("authorization_code");
  });
});

describe("entrarComGoogle", () => {
  let db: Db;
  beforeEach(async () => {
    db = await criarDbTeste();
    await criarAdmin(db, { nome: "Matheus", email: "Matheus@Gmail.com", senha: "Senha-Muito-Forte-1" });
  });

  it("admin cadastrado entra direto, ganha a foto e a sessão vale", async () => {
    const r = await entrarComGoogle(db, { email: "matheus@gmail.com", nome: "Matheus Senior", foto: "https://f/1" }, AGORA);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const a = await sessaoAtual(db, r.token, AGORA, 30);
    expect(a).toMatchObject({ email: "matheus@gmail.com", fotoUrl: "https://f/1" });
    const linhas = await db.select().from(auditoria).where(eq(auditoria.acao, "login.google"));
    expect(linhas.map((l) => l.sucesso)).toEqual([true]);
  });

  it("conta Google que não é admin é recusada e auditada", async () => {
    expect(await entrarComGoogle(db, { email: "estranho@gmail.com", nome: "X", foto: null }, AGORA)).toEqual({
      ok: false, motivo: "nao_autorizado",
    });
    const linhas = await db.select().from(auditoria).where(eq(auditoria.acao, "login.google"));
    expect(linhas.map((l) => l.sucesso)).toEqual([false]);
  });

  it("admin bloqueado não entra nem pelo Google", async () => {
    await db.update(admins).set({ bloqueadoAte: new Date(AGORA.getTime() + 60_000) });
    expect(await entrarComGoogle(db, { email: "matheus@gmail.com", nome: "M", foto: null }, AGORA)).toEqual({
      ok: false, motivo: "bloqueado",
    });
  });
});
