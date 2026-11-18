import { createHash, randomBytes } from "node:crypto";
import { chamarServico } from "@/lib/integracoes/http";

/**
 * Login com Google (OAuth 2.0 / OpenID Connect, fluxo "authorization code" com PKCE).
 * Só os e-mails cadastrados como admin conseguem entrar (conferido em entrarComGoogle).
 */

export type PerfilGoogle = { email: string; nome: string; foto: string | null };

export function gerarPkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export const novoState = () => randomBytes(16).toString("base64url");

export function urlAutorizacao(p: { clientId: string; redirectUri: string; state: string; codeChallenge: string }) {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: p.state,
    code_challenge: p.codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return u.toString();
}

/** Troca o código que o Google devolveu pelo id_token (servidor ↔ Google, direto). */
export async function trocarCodigo(p: {
  code: string;
  verifier: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  fetch?: typeof fetch;
}): Promise<string> {
  // corpo em formato de formulário, como o Google pede
  const corpo = new URLSearchParams({
    code: p.code,
    code_verifier: p.verifier,
    client_id: p.clientId,
    client_secret: p.clientSecret,
    redirect_uri: p.redirectUri,
    grant_type: "authorization_code",
  });
  const buscar = p.fetch ?? fetch;
  const r = await chamarServico("Google", "https://oauth2.googleapis.com/token", {
    metodo: "POST",
    fetch: ((url: string, init: RequestInit) =>
      buscar(url, {
        ...init,
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: corpo.toString(),
      })) as typeof fetch,
  });
  if (r.status >= 400 || typeof r.dados.id_token !== "string") {
    throw new Error("O Google não confirmou o login. Tente de novo.");
  }
  return r.dados.id_token;
}

/**
 * Lê o id_token. A assinatura não precisa ser conferida porque o token veio direto do
 * Google por HTTPS na troca acima (OpenID Connect Core 1.0, seção 3.1.3.7, item 6),
 * mas emissor, destinatário, validade e e-mail verificado são conferidos.
 */
export function lerIdToken(idToken: string, clientId: string, agora: Date): PerfilGoogle {
  const partes = idToken.split(".");
  if (partes.length !== 3) throw new Error("Resposta do Google inválida.");
  const c = JSON.parse(Buffer.from(partes[1], "base64url").toString("utf8")) as Record<string, unknown>;
  if (c.iss !== "https://accounts.google.com" && c.iss !== "accounts.google.com") {
    throw new Error("Resposta do Google inválida (emissor).");
  }
  if (c.aud !== clientId) throw new Error("Resposta do Google inválida (destinatário).");
  if (typeof c.exp !== "number" || c.exp * 1000 <= agora.getTime()) throw new Error("Login do Google expirou.");
  if (c.email_verified !== true || typeof c.email !== "string") {
    throw new Error("O e-mail dessa conta Google não está verificado.");
  }
  return {
    email: c.email.toLowerCase(),
    nome: typeof c.name === "string" ? c.name : c.email,
    foto: typeof c.picture === "string" && c.picture.startsWith("https://") ? c.picture : null,
  };
}
