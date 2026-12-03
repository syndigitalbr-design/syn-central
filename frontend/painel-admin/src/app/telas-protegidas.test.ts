import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * AUDITORIA 27/11/2026: toda tela do admin e do painel do cliente confere o login NELA MESMA.
 * O layout não basta: o Next.js pode montar só a tela (sem rodar o layout de novo), e o porteiro
 * (proxy.ts) só olha se o cookie existe, não se ele é válido.
 */
function telas(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return telas(caminho);
    return nome === "page.tsx" || nome === "route.ts" ? [caminho] : [];
  });
}

const raiz = join(__dirname);
const CHECA_ADMIN = /exigirAdmin|exigirEscrita|adminAtual|clinicaDaRota/;
const CHECA_CLIENTE = /exigirCliente|clienteAtual|adminPainelAtual/;

describe("toda tela confere o login no servidor", () => {
  it("admin: (painel)", () => {
    const sem = telas(join(raiz, "(painel)")).filter((f) => !CHECA_ADMIN.test(readFileSync(f, "utf8")));
    expect(sem.map((f) => relative(raiz, f))).toEqual([]);
  });

  it("painel do cliente: portal/(painel)", () => {
    const sem = telas(join(raiz, "portal", "(painel)")).filter((f) => !CHECA_CLIENTE.test(readFileSync(f, "utf8")));
    expect(sem.map((f) => relative(raiz, f))).toEqual([]);
  });

  it("rotas do painel do cliente: api/portal (contrato, Google Agenda)", () => {
    const rotas = telas(join(raiz, "api", "portal"));
    expect(rotas.some((f) => f.includes("google"))).toBe(true);
    const sem = rotas.filter((f) => !CHECA_CLIENTE.test(readFileSync(f, "utf8")));
    expect(sem.map((f) => relative(raiz, f))).toEqual([]);
  });
});
