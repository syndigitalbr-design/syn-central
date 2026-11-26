import { NextResponse, type NextRequest } from "next/server";

const hostDe = (req: NextRequest) =>
  (req.headers.get("x-forwarded-host")?.split(",")[0].trim() || req.headers.get("host") || req.nextUrl.host || "").toLowerCase();

/**
 * Endereço com o nome que o navegador usou (ex.: admin.syngroup.online). Atrás do Easypanel,
 * o endereço interno da requisição sai como http://localhost:3000, e usar ele mandava a
 * pessoa para fora do painel (abria "localhost" em outra janela).
 */
export function enderecoPublico(req: NextRequest, caminho: string): URL {
  const host = hostDe(req);
  const protocolo =
    req.headers.get("x-forwarded-proto")?.split(",")[0].trim() || req.nextUrl.protocol.replace(":", "");
  return host ? new URL(caminho, `${protocolo}://${host}`) : new URL(caminho, req.url);
}

/**
 * PAINEL DO CLIENTE (25/11/2026): o mesmo app atende dois endereços.
 *  - clientes.syngroup.online (ou clientes.localhost no PC): SÓ o painel do cliente. Cada caminho é servido
 *    pelas telas de src/app/portal (ex.: /conversas → /portal/conversas). Nada do admin abre aqui.
 *  - qualquer outro (admin.syngroup.online e o endereço interno do servidor): o admin. As telas
 *    /portal não abrem aqui.
 */
export const ehHostCliente = (host: string) => /^clientes\./.test(host);

/** Admin: o que abre sem login. */
const PUBLICO_ADMIN = /^\/(entrar|privacidade|termos|api\/saude|api\/local|api\/whatsapp\/entrada)(\/|$)/;
/** Cliente: o que abre sem login (o resto vai para /entrar). */
const PUBLICO_CLIENTE = /^\/(entrar|privacidade|termos)(\/|$)/;

/**
 * Porteiro: sem o cookie de sessão, vai para o /entrar do painel certo.
 * (A conferência de verdade, no banco, acontece em cada página e ação.)
 */
export function proxy(req: NextRequest) {
  const caminho = req.nextUrl.pathname;

  if (ehHostCliente(hostDe(req))) {
    // endereço com /portal na frente: tira o prefixo
    if (caminho === "/portal" || caminho.startsWith("/portal/")) {
      return NextResponse.redirect(enderecoPublico(req, caminho.slice(7) || "/"));
    }
    // as rotas internas do admin (/api) não existem para o cliente
    if (caminho.startsWith("/api/")) return new NextResponse(null, { status: 404 });
    if (!PUBLICO_CLIENTE.test(caminho) && !req.cookies.has("syn_cliente")) {
      return NextResponse.redirect(enderecoPublico(req, "/entrar"));
    }
    // privacidade e termos são as mesmas páginas públicas; o resto vem de /portal
    if (/^\/(privacidade|termos)(\/|$)/.test(caminho)) return NextResponse.next();
    const destino = req.nextUrl.clone();
    destino.pathname = `/portal${caminho === "/" ? "" : caminho}`;
    return NextResponse.rewrite(destino);
  }

  // admin: as telas do cliente não abrem aqui
  if (caminho === "/portal" || caminho.startsWith("/portal/")) return new NextResponse(null, { status: 404 });
  if (!PUBLICO_ADMIN.test(caminho) && !req.cookies.has("syn_sessao")) {
    return NextResponse.redirect(enderecoPublico(req, "/entrar"));
  }
  return NextResponse.next();
}

export const config = {
  // tudo, menos os arquivos estáticos (o que é público fica decidido no proxy acima)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png).*)"],
};
