import { cookies } from "next/headers";
import { COOKIE_GOOGLE, configGoogle, enderecoRetorno } from "@/lib/auth/google-rotas";
import { gerarPkce, novoState, urlAutorizacao } from "@/lib/auth/google";

/** Começa o login com Google: guarda um segredo temporário e manda para o Google. */
export async function GET(req: Request) {
  const cfg = configGoogle();
  if (!cfg) return Response.redirect(new URL("/entrar?erro=google_desligado", req.url), 303);

  const state = novoState();
  const { verifier, challenge } = gerarPkce();
  (await cookies()).set(COOKIE_GOOGLE, `${state}.${verifier}`, {
    httpOnly: true,
    // "lax" porque a volta do Google é uma navegação vinda de outro site
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/google",
    maxAge: 600,
  });
  const destino = urlAutorizacao({
    clientId: cfg.clientId,
    redirectUri: enderecoRetorno(req),
    state,
    codeChallenge: challenge,
  });
  return Response.redirect(destino, 303);
}
