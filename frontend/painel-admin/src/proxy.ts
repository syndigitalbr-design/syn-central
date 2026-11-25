import { NextResponse, type NextRequest } from "next/server";

/**
 * Endereço com o nome que o navegador usou (ex.: admin.syngroup.online). Atrás do Easypanel,
 * o endereço interno da requisição sai como http://localhost:3000, e usar ele mandava a
 * pessoa para fora do painel (abria "localhost" em outra janela).
 */
export function enderecoPublico(req: NextRequest, caminho: string): URL {
  const host = req.headers.get("x-forwarded-host")?.split(",")[0].trim() || req.headers.get("host");
  const protocolo =
    req.headers.get("x-forwarded-proto")?.split(",")[0].trim() || req.nextUrl.protocol.replace(":", "");
  return host ? new URL(caminho, `${protocolo}://${host}`) : new URL(caminho, req.url);
}

/**
 * Porteiro: sem o cookie de sessão, qualquer página vai para /entrar.
 * (A conferência de verdade, no banco, acontece em exigirAdmin() em cada página e ação.)
 */
export function proxy(req: NextRequest) {
  if (!req.cookies.has("syn_sessao")) {
    return NextResponse.redirect(enderecoPublico(req, "/entrar"));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!entrar|privacidade|termos|api/saude|api/local|api/whatsapp/entrada|_next/static|_next/image|favicon.ico|icon.png|apple-icon.png).*)"],
};
