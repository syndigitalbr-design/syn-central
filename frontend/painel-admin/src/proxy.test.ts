import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

function pedido(url: string, cookie?: string, host?: string) {
  const headers = new Headers();
  if (cookie) headers.set("cookie", cookie);
  if (host) headers.set("host", host);
  return new NextRequest(url, { headers });
}
const destino = (r: Response) => r.headers.get("location") ?? r.headers.get("x-middleware-rewrite") ?? "";

describe("porteiro: admin e painel do cliente em endereços separados", () => {
  it("clientes.: sem login vai para /entrar; com login, as telas vêm de /portal", () => {
    const semLogin = proxy(pedido("https://clientes.syngroup.online/conversas"));
    expect(semLogin.status).toBe(307);
    expect(destino(semLogin)).toBe("https://clientes.syngroup.online/entrar");

    const entrar = proxy(pedido("https://clientes.syngroup.online/entrar"));
    expect(destino(entrar)).toContain("/portal/entrar");

    const conversas = proxy(pedido("https://clientes.syngroup.online/conversas?contato=1", "syn_cliente=abc"));
    expect(destino(conversas)).toContain("/portal/conversas?contato=1");
    expect(destino(proxy(pedido("https://clientes.syngroup.online/", "syn_cliente=abc")))).toMatch(/\/portal\/?(\?|$)/);
  });

  it("clientes.: o login do admin não abre nada, e as rotas do admin não existem", () => {
    // só o cookie da SYN não basta no endereço do cliente
    expect(destino(proxy(pedido("https://clientes.syngroup.online/clinicas", "syn_sessao=x")))).toBe("https://clientes.syngroup.online/entrar");
    // com login de cliente, /clinicas vira /portal/clinicas (que não existe → 404 do Next), nunca a tela do admin
    expect(destino(proxy(pedido("https://clientes.syngroup.online/clinicas", "syn_cliente=abc")))).toContain("/portal/clinicas");
    expect(proxy(pedido("https://clientes.syngroup.online/api/servidor", "syn_cliente=abc")).status).toBe(404);
  });

  it("admin: as telas do cliente não abrem; o resto continua igual", () => {
    expect(proxy(pedido("https://admin.syngroup.online/portal/conversas", "syn_sessao=x")).status).toBe(404);
    // o endereço antigo (app.) não é mais o do cliente
    expect(destino(proxy(pedido("https://app.syngroup.online/conversas", "syn_cliente=abc")))).toBe("https://app.syngroup.online/entrar");
    expect(destino(proxy(pedido("https://admin.syngroup.online/inicio")))).toBe("https://admin.syngroup.online/entrar");
    expect(proxy(pedido("https://admin.syngroup.online/inicio", "syn_sessao=x")).status).toBe(200);
    expect(proxy(pedido("https://admin.syngroup.online/privacidade")).status).toBe(200);
    // entrada do WhatsApp pelo endereço interno do servidor continua aberta
    expect(proxy(pedido("http://agenciadeia_syn-central:3000/api/whatsapp/entrada/abc")).status).toBe(200);
  });
});
