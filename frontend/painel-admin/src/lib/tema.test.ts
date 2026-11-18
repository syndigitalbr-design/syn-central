import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { contraste, cssDasCores, lerCores, PALETAS, salvarCores, textoSobre } from "./tema";

describe("cores do painel", () => {
  it("salva, lê e volta ao padrão", async () => {
    const db = await criarDbTeste();
    expect(await lerCores(db)).toBeNull();
    const oceano = PALETAS.find((p) => p.id === "oceano")!.cores;
    await salvarCores(db, null, oceano);
    expect(await lerCores(db)).toEqual(oceano);
    await salvarCores(db, null, null);
    expect(await lerCores(db)).toBeNull();
  });

  it("recusa cor fora do formato #RRGGBB", async () => {
    const db = await criarDbTeste();
    await expect(salvarCores(db, null, { ...PALETAS[0].cores, destaque: "amarelo" })).rejects.toThrow(/destaque/);
  });

  it("texto escolhido sozinho para ficar legível", () => {
    expect(textoSobre("#f5c542")).toBe("#111111"); // amarelo → texto escuro
    expect(textoSobre("#211d3a")).toBe("#ffffff"); // roxo escuro → texto claro
  });

  it("todas as paletas prontas têm texto legível nos botões e nos cartões (contraste ≥ 4,5)", () => {
    for (const p of PALETAS) {
      expect(contraste(p.cores.destaque, textoSobre(p.cores.destaque)), p.nome).toBeGreaterThanOrEqual(4.5);
      expect(contraste(p.cores.principal, textoSobre(p.cores.principal)), p.nome).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gera o CSS das variáveis", () => {
    const css = cssDasCores(PALETAS[0].cores);
    expect(css).toContain("--acao:#f5c542");
    expect(css).toContain("--papel:#111827");
    expect(css).toContain(':root[data-theme="light"]');
  });
});
