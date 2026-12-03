import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

function pedido(url: string, cookie?: string, host?: string) {
  const headers = new Headers();
  if (cookie) headers.set("cookie", cookie);
  if (host) headers.set("host", host);
  return new NextRequest(url, { headers });
}
const destino = (r: Response) =>
  r.headers.get("location") ?? r.headers.get("x-middleware-rewrite") ?? "";

describe("porteiro: admin e painel do cliente em endereços separados", () => {
  it("clientes.: sem login vai para /entrar; com login, as telas vêm de /portal", () => {
    const semLogin = proxy(
      pedido("https://clientes.syngroup.online/conversas"),
    );
    expect(semLogin.status).toBe(307);
    expect(destino(semLogin)).toBe("https://clientes.syngroup.online/entrar");

    const entrar = proxy(pedido("https://clientes.syngroup.online/entrar"));
    expect(destino(entrar)).toContain("/portal/entrar");

    const conversas = proxy(
      pedido(
        "https://clientes.syngroup.online/conversas?contato=1",
        "syn_cliente=abc",
      ),
    );
    expect(destino(conversas)).toContain("/portal/conversas?contato=1");
    expect(
      destino(
        proxy(pedido("https://clientes.syngroup.online/", "syn_cliente=abc")),
      ),
    ).toMatch(/\/portal\/?(\?|$)/);
  });

  it("clientes.: o login do admin não abre nada, e as rotas do admin não existem", () => {
    // só o cookie da SYN não basta no endereço do cliente
    expect(
      destino(
        proxy(
          pedido("https://clientes.syngroup.online/clinicas", "syn_sessao=x"),
        ),
      ),
    ).toBe("https://clientes.syngroup.online/entrar");
    // com login de cliente, /clinicas vira /portal/clinicas (que não existe → 404 do Next), nunca a tela do admin
    expect(
      destino(
        proxy(
          pedido(
            "https://clientes.syngroup.online/clinicas",
            "syn_cliente=abc",
          ),
        ),
      ),
    ).toContain("/portal/clinicas");
    expect(
      proxy(
        pedido(
          "https://clientes.syngroup.online/api/servidor",
          "syn_cliente=abc",
        ),
      ).status,
    ).toBe(404);
  });

  it("admin: as telas do cliente não abrem; o resto continua igual", () => {
    expect(
      proxy(
        pedido(
          "https://admin.syngroup.online/portal/conversas",
          "syn_sessao=x",
        ),
      ).status,
    ).toBe(404);
    // o endereço antigo (app.) não é mais o do cliente
    expect(
      destino(
        proxy(
          pedido("https://app.syngroup.online/conversas", "syn_cliente=abc"),
        ),
      ),
    ).toBe("https://app.syngroup.online/entrar");
    expect(destino(proxy(pedido("https://admin.syngroup.online/inicio")))).toBe(
      "https://admin.syngroup.online/entrar",
    );
    expect(
      proxy(pedido("https://admin.syngroup.online/inicio", "syn_sessao=x"))
        .status,
    ).toBe(200);
    expect(
      proxy(pedido("https://admin.syngroup.online/privacidade")).status,
    ).toBe(200);
    // entrada do WhatsApp pelo endereço interno do servidor continua aberta
    expect(
      proxy(
        pedido("http://agenciadeia_syn-central:3000/api/whatsapp/entrada/abc"),
      ).status,
    ).toBe(200);
    // webhook da Meta (API oficial, 03/12/2026): aberto sem login (quem protege é a assinatura)
    expect(
      proxy(
        pedido(
          "https://admin.syngroup.online/api/webhooks/meta?hub.mode=subscribe",
        ),
      ).status,
    ).toBe(200);
    expect(
      destino(
        proxy(pedido("https://admin.syngroup.online/api/webhooks/outro")),
      ),
    ).toBe("https://admin.syngroup.online/entrar");
  });
});

describe("porteiro: site de vendas (syngroup.online)", () => {
  it("o endereço principal e o site.localhost abrem o site, sem login; www. e site. vão para o principal (01/12/2026)", () => {
    expect(destino(proxy(pedido("https://syngroup.online/")))).toMatch(
      /\/site\/?(\?|$)/,
    );
    for (const u of [
      "https://www.syngroup.online/planos?x=1",
      "https://site.syngroup.online/planos?x=1",
    ]) {
      const r = proxy(pedido(u));
      expect(r.status).toBe(301);
      expect(r.headers.get("location")).toBe(
        "https://syngroup.online/planos?x=1",
      );
    }
    expect(
      proxy(pedido("https://admin.syngroup.online/.well-known/security.txt"))
        .status,
    ).toBe(200);
    expect(destino(proxy(pedido("http://site.localhost:3000/")))).toMatch(
      /\/site\/?(\?|$)/,
    );
    expect(
      destino(proxy(pedido("https://syngroup.online/robots.txt"))),
    ).toContain("/site/robots.txt");
    expect(
      destino(proxy(pedido("https://syngroup.online/sitemap.xml"))),
    ).toContain("/site/sitemap.xml");
  });

  it("cliente: arquivos da marca passam direto, mesmo sem login (fundo do WhatsApp das Conversas)", () => {
    expect(
      proxy(pedido("https://clientes.syngroup.online/marca/fundo-whatsapp.png"))
        .status,
    ).toBe(200);
    expect(
      destino(
        proxy(
          pedido("https://clientes.syngroup.online/marca/fundo-whatsapp.png"),
        ),
      ),
    ).toBe("");
  });

  it("site: privacidade, termos e arquivos da marca passam direto; admin e /api não existem", () => {
    expect(proxy(pedido("https://syngroup.online/privacidade")).status).toBe(
      200,
    );
    expect(destino(proxy(pedido("https://syngroup.online/privacidade")))).toBe(
      "",
    );
    expect(destino(proxy(pedido("https://syngroup.online/marca/og.png")))).toBe(
      "",
    );
    expect(proxy(pedido("https://syngroup.online/api/saude")).status).toBe(404);
    // tela do admin vira /site/clinicas (não existe → 404 do Next), nunca a tela do admin
    expect(
      destino(
        proxy(pedido("https://syngroup.online/clinicas", "syn_sessao=x")),
      ),
    ).toContain("/site/clinicas");
    expect(destino(proxy(pedido("https://syngroup.online/site")))).toBe(
      "https://syngroup.online/",
    );
  });

  it("admin e cliente: o site não abre lá", () => {
    expect(
      proxy(pedido("https://admin.syngroup.online/site", "syn_sessao=x"))
        .status,
    ).toBe(404);
    expect(
      destino(
        proxy(
          pedido("https://clientes.syngroup.online/site", "syn_cliente=abc"),
        ),
      ),
    ).toContain("/portal/site");
  });

  it("AUDITORIA: X-Forwarded-Host escrito por quem pede não troca de painel; só vale com host interno", () => {
    const forjado = (
      url: string,
      host: string,
      xfh: string,
      cookie?: string,
    ) => {
      const h = new Headers({ host, "x-forwarded-host": xfh });
      if (cookie) h.set("cookie", cookie);
      return proxy(new NextRequest(url, { headers: h }));
    };
    // pelo clientes., pedindo o admin: continua no painel do cliente
    const r = forjado(
      "https://clientes.syngroup.online/inicio",
      "clientes.syngroup.online",
      "admin.syngroup.online",
    );
    expect(destino(r)).toBe("https://clientes.syngroup.online/entrar");
    // pelo site, pedindo o admin: continua no site
    expect(
      destino(
        forjado(
          "https://syngroup.online/entrar",
          "syngroup.online",
          "admin.syngroup.online",
        ),
      ),
    ).toContain("/site/entrar");
    // atrás do servidor (host interno), o X-Forwarded-Host continua valendo
    expect(
      destino(
        forjado(
          "http://localhost:3000/conversas",
          "localhost:3000",
          "clientes.syngroup.online",
          "syn_cliente=abc",
        ),
      ),
    ).toContain("/portal/conversas");
    expect(
      destino(
        forjado(
          "http://agenciadeia_syn-central:3000/x",
          "agenciadeia_syn-central:3000",
          "syngroup.online",
        ),
      ),
    ).toContain("/site/x");
  });
});
