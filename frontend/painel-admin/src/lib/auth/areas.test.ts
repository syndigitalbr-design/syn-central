import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { areaDoCaminho, limparAreas, primeiraLiberada } from "./areas";

describe("áreas por pessoa (02/12/2026)", () => {
  it("cada endereço é de uma área; Configurações e /api são livres", () => {
    expect(areaDoCaminho("/operacao/metas")).toBe("operacao");
    expect(areaDoCaminho("/crm")).toBe("operacao");
    expect(areaDoCaminho("/dashboard")).toBe("dashboard");
    expect(areaDoCaminho("/configuracoes?aba=acessos")).toBeNull();
    expect(areaDoCaminho("/api/ao-vivo")).toBeNull();
    expect(limparAreas(["dashboard", "dashboard", "configuracoes", 3])).toEqual(["dashboard"]);
    expect(primeiraLiberada(["inicio", "clinicas"])).toBe("/servidor");
    expect(primeiraLiberada(["inicio", "clinicas", "servidor", "dashboard", "operacao", "auditoria", "controle"])).toBe("/configuracoes");
  });

  it("o porteiro sempre escreve o endereço de verdade (o que vem de fora é trocado)", () => {
    const req = new NextRequest("https://admin.syngroup.online/dashboard", { headers: { cookie: "syn_sessao=x", "x-syn-caminho": "/configuracoes" } });
    const r = proxy(req);
    expect(r.headers.get("x-middleware-request-x-syn-caminho")).toBe("/dashboard");
  });
});
