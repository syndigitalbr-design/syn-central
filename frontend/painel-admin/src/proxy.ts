import { NextResponse, type NextRequest } from "next/server";

/**
 * Porteiro: sem o cookie de sessão, qualquer página vai para /entrar.
 * (A conferência de verdade, no banco, acontece em exigirAdmin() em cada página e ação.)
 */
export function proxy(req: NextRequest) {
  if (!req.cookies.has("syn_sessao")) {
    return NextResponse.redirect(new URL("/entrar", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!entrar|api/saude|api/local|_next/static|_next/image|favicon.ico).*)"],
};
