import { cookies } from "next/headers";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { COOKIE_GOOGLE, configGoogle, enderecoRetorno } from "@/lib/auth/google-rotas";
import { lerIdToken, trocarCodigo } from "@/lib/auth/google";
import { entrarComGoogle } from "@/lib/auth/servico";
import { COOKIE_SESSAO, opcoesCookie } from "@/lib/auth/sessao";

const voltarComErro = (req: Request, erro: string) =>
  Response.redirect(new URL(`/entrar?erro=${erro}`, req.url), 303);

/** Volta do Google: confere tudo, abre a sessão e segue para o Dashboard. */
export async function GET(req: Request) {
  const cfg = configGoogle();
  if (!cfg) return voltarComErro(req, "google_desligado");

  const url = new URL(req.url);
  const jar = await cookies();
  const guardado = jar.get(COOKIE_GOOGLE)?.value ?? "";
  jar.delete({ name: COOKIE_GOOGLE, path: "/api/auth/google" });
  const [state, verifier] = guardado.split(".");
  const recebido = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code");

  if (url.searchParams.get("error")) return voltarComErro(req, "google_cancelado");
  if (
    !state || !verifier || !code ||
    state.length !== recebido.length ||
    !timingSafeEqual(Buffer.from(state), Buffer.from(recebido))
  ) {
    return voltarComErro(req, "google_expirou");
  }

  try {
    const idToken = await trocarCodigo({
      code, verifier, clientId: cfg.clientId, clientSecret: cfg.clientSecret, redirectUri: enderecoRetorno(req),
    });
    const perfil = lerIdToken(idToken, cfg.clientId, new Date());
    const r = await entrarComGoogle(await db(), perfil, new Date());
    if (!r.ok) return voltarComErro(req, r.motivo === "bloqueado" ? "bloqueado" : "google_nao_autorizado");
    jar.set(COOKIE_SESSAO, r.token, opcoesCookie());
  } catch (e) {
    console.error("[google]", e);
    return voltarComErro(req, "google_falhou");
  }

  // Página que segue para o Dashboard pelo próprio site: assim o navegador manda o
  // cookie de sessão (que só vale para navegação iniciada no nosso site).
  return new Response(
    '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/dashboard"><title>Entrando…</title><p style="font-family:sans-serif">Entrando…</p>',
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}
