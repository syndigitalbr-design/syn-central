import { NextResponse, type NextRequest } from "next/server";

/** Endereço interno (localhost, IP ou nome de serviço sem ponto, ex.: agenciadeia_syn-central:3000). */
const ehInterno = (h: string) => !h || /^(localhost|127\.|\[?::1\]?|\d+\.\d+\.\d+\.\d+)(:|$)/.test(h) || !h.replace(/:\d+$/, "").includes(".");

/**
 * Qual endereço o navegador usou. Vale o `host` (AUDITORIA 27/11/2026): o `X-Forwarded-Host` pode
 * vir escrito por quem faz o pedido (ex.: abrir o admin pelo endereço clientes.). Ele só é usado
 * quando o `host` é o endereço interno do servidor.
 */
const hostDe = (req: NextRequest) => {
  const host = (req.headers.get("host") || "").toLowerCase();
  if (!ehInterno(host)) return host;
  return (req.headers.get("x-forwarded-host")?.split(",")[0].trim() || host || req.nextUrl.host || "").toLowerCase();
};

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

/**
 * SITE DE VENDAS (26/11/2026): syngroup.online e www.syngroup.online (no PC: site.localhost:3000).
 * Público, sem login. Cada caminho é servido pelas telas de src/app/site (ex.: / → /site).
 */
export const ehHostSite = (host: string) => /^(www\.)?syngroup\.online$|^site\./.test(host.replace(/:\d+$/, ""));

/** Admin: o que abre sem login. */
const PUBLICO_ADMIN = /^\/(entrar|privacidade|termos|api\/saude|api\/local|api\/whatsapp\/entrada|api\/webhooks\/meta)(\/|$)/;
/** Cliente: o que abre sem login (o resto vai para /entrar). */
const PUBLICO_CLIENTE = /^\/(entrar|privacidade|termos)(\/|$)/;

/**
 * Porteiro: sem o cookie de sessão, vai para o /entrar do painel certo.
 * (A conferência de verdade, no banco, acontece em cada página e ação.)
 */
export function proxy(req: NextRequest) {
  const caminho = req.nextUrl.pathname;
  const host = hostDe(req);

  // security.txt e afins: os mesmos arquivos públicos em qualquer endereço (01/12/2026)
  if (caminho.startsWith("/.well-known/")) return NextResponse.next();

  if (ehHostSite(host)) {
    // um endereço só para o site (01/12/2026): site. e www. vão para syngroup.online (no PC, site.localhost fica)
    if (/^(www|site)\.syngroup\.online$/.test(host.replace(/:\d+$/, ""))) {
      return NextResponse.redirect(`https://syngroup.online${caminho}${req.nextUrl.search}`, 301);
    }
    // endereço com /site na frente: tira o prefixo
    if (caminho === "/site" || caminho.startsWith("/site/")) {
      return NextResponse.redirect(enderecoPublico(req, caminho.slice(5) || "/"));
    }
    if (caminho.startsWith("/api/")) return new NextResponse(null, { status: 404 });
    // páginas legais e arquivos da marca (public/marca) são os mesmos de sempre
    if (/^\/(privacidade|termos|marca)(\/|$)/.test(caminho)) return NextResponse.next();
    const destino = req.nextUrl.clone();
    destino.pathname = `/site${caminho === "/" ? "" : caminho}`;
    return NextResponse.rewrite(destino);
  }

  if (ehHostCliente(host)) {
    // endereço com /portal na frente: tira o prefixo
    if (caminho === "/portal" || caminho.startsWith("/portal/")) {
      return NextResponse.redirect(enderecoPublico(req, caminho.slice(7) || "/"));
    }
    // arquivos do contrato do próprio cliente (03/12/2026): a rota confere a sessão do cliente
    if (caminho.startsWith("/api/portal/")) return NextResponse.next();
    // as rotas internas do admin (/api) não existem para o cliente
    if (caminho.startsWith("/api/")) return new NextResponse(null, { status: 404 });
    // arquivos da marca (public/marca: logo, fundo do WhatsApp das Conversas) são públicos
    if (/^\/marca\//.test(caminho)) return NextResponse.next();
    if (!PUBLICO_CLIENTE.test(caminho) && !req.cookies.has("syn_cliente")) {
      return NextResponse.redirect(enderecoPublico(req, "/entrar"));
    }
    // privacidade e termos são as mesmas páginas públicas; o resto vem de /portal
    if (/^\/(privacidade|termos)(\/|$)/.test(caminho)) return NextResponse.next();
    const destino = req.nextUrl.clone();
    destino.pathname = `/portal${caminho === "/" ? "" : caminho}`;
    return NextResponse.rewrite(destino);
  }

  // admin: as telas do cliente e do site não abrem aqui
  if (/^\/(portal|site)(\/|$)/.test(caminho)) return new NextResponse(null, { status: 404 });
  if (!PUBLICO_ADMIN.test(caminho) && !req.cookies.has("syn_sessao")) {
    return NextResponse.redirect(enderecoPublico(req, "/entrar"));
  }
  // o endereço vai junto para o servidor conferir a área de cada pessoa (exigirAdmin). É sempre
  // escrito aqui: o que vier de fora com esse nome é descartado.
  const cabecalhos = new Headers(req.headers);
  cabecalhos.set("x-syn-caminho", caminho);
  return NextResponse.next({ request: { headers: cabecalhos } });
}

export const config = {
  // tudo, menos os arquivos estáticos (o que é público fica decidido no proxy acima)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png).*)"],
};
