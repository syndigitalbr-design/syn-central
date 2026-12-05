import { describe, expect, it } from "vitest";
import { NICHOS, nichoPorSlug } from "./nichos";
import { PERGUNTAS } from "./conteudo";

describe("site: páginas por nicho (04/12/2026)", () => {
  it("contabilidade e clínicas, com endereço válido e que não briga com as páginas fixas", () => {
    expect(NICHOS.map((n) => n.slug)).toEqual(["contabilidade", "clinicas"]);
    for (const n of NICHOS) {
      expect(n.slug).toMatch(/^[a-z][a-z-]*$/);
      expect(["privacidade", "termos", "marca", "api", "robots.txt", "sitemap.xml"]).not.toContain(n.slug);
      expect(n.dores).toHaveLength(3);
      // a simulação do nicho mostra a agenda e o follow-up, como as outras
      const efeitos = n.demo.perguntas.map((p) => p.efeito?.tipo);
      expect(efeitos).toContain("agenda");
      expect(efeitos).toContain("followup");
    }
    expect(nichoPorSlug("clinicas")?.categoriaDemo).toBe("clinicas");
    expect(nichoPorSlug("nada")).toBeNull();
  });

  it("FAQ com as 6 perguntas pedidas, sem preço", () => {
    expect(PERGUNTAS.map((p) => p.pergunta)).toEqual([
      "Preciso trocar de número?",
      "Meu WhatsApp corre risco de ser bloqueado?",
      "E se a IA não souber responder?",
      "Minha equipe ainda pode responder?",
      "Tem fidelidade?",
      "Como funciona o teste grátis?",
    ]);
    expect(JSON.stringify(PERGUNTAS)).not.toMatch(/R\$/);
  });
});
