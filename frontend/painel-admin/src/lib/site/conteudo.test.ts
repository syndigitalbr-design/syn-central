import { describe, expect, it } from "vitest";
import { CONTATO, DEMONSTRACAO, linkWhatsapp, MENSAGENS, PERGUNTAS, PLANOS, TESTE_GRATIS } from "./conteudo";

describe("site: link do WhatsApp comercial", () => {
  it("sem número cadastrado, usa o link curto (sem mensagem pronta)", () => {
    expect(linkWhatsapp("Oi", { whatsappNumero: "", whatsappLinkCurto: "https://wa.me/message/X" })).toBe("https://wa.me/message/X");
  });

  it("com número, abre a conversa com a mensagem pronta", () => {
    const link = linkWhatsapp(MENSAGENS.testeGratis, { whatsappNumero: "+55 (11) 99999-8888", whatsappLinkCurto: "x" });
    expect(link.startsWith("https://wa.me/5511999998888?text=")).toBe(true);
    expect(decodeURIComponent(link.split("text=")[1])).toContain("testar a SYN");
  });

  it("sem preço no site (02/12/2026): valores só com o time", () => {
    expect(PLANOS.map((p) => p.nome)).toEqual(["SYN START", "SYN PRO", "SYN ELITE", "SYN PERSONALIZADO"]);
    expect(PLANOS.filter((p) => p.recomendado).map((p) => p.id)).toEqual(["elite"]);
    const tudo = JSON.stringify({ PLANOS, PERGUNTAS, TESTE_GRATIS, MENSAGENS: Object.values(MENSAGENS) });
    expect(tudo).not.toMatch(/R\$\s*\d/);
    expect(tudo).not.toMatch(/\d+,\d{2}/);
    expect(tudo).not.toMatch(/promoç/i);
    expect(PLANOS.some((p) => "precoMensal" in p)).toBe(false);
  });

  it("simulação: Restaurantes, Clínicas e Lojas, com vários exemplos; cada um mostra agenda e follow-up", () => {
    expect(DEMONSTRACAO.map((c) => c.nome)).toEqual(["Restaurantes", "Clínicas", "Lojas"]);
    const ids = DEMONSTRACAO.flatMap((c) => c.exemplos.map((e) => e.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const cat of DEMONSTRACAO) {
      expect(cat.exemplos.length, cat.nome).toBeGreaterThanOrEqual(3);
      for (const c of cat.exemplos) {
        const tipos = c.perguntas.map((p) => p.efeito?.tipo).filter(Boolean);
        expect(tipos, c.contato).toContain("agenda");
        expect(tipos, c.contato).toContain("followup");
      }
    }
  });

  it("recursos dos planos (revisão do Breno, 28/11/2026)", () => {
    const texto = (r: (typeof PLANOS)[number]["recursos"][number]) => (typeof r === "string" ? r : "nao" in r ? r.nao : r.emBreve);
    const tem = (id: string) => (PLANOS.find((p) => p.id === id)?.recursos ?? []).filter((r) => typeof r === "string");
    const todos = PLANOS.flatMap((p) => p.recursos.map(texto)).join(" | ");
    expect(todos).not.toMatch(/telegram/i);
    expect(todos).not.toMatch(/lembrete/i);
    expect(tem("start")).toContain("Painel do Cliente básico");
    expect(tem("pro")).toContain("Painel do Cliente intermediário");
    expect(tem("elite")).toContain("Painel do Cliente completo");
    expect(tem("start")).toContain("Pacote de conversas (10/dia)");
    expect(tem("pro")).toContain("Pacote de conversas (25/dia)");
    expect(tem("elite")).toContain("Pacote de conversas ilimitado");
    const comFollowup = PLANOS.filter((p) => p.recursos.some((r) => typeof r === "string" && r.startsWith("Follow-up"))).map((p) => p.id);
    expect(comFollowup).toEqual(["elite"]);
    expect(PLANOS.find((p) => p.id === "elite")?.recursos).toContainEqual({ emBreve: "IA no Instagram" });
  });

  it("teste grátis de 3 dias", () => {
    expect(TESTE_GRATIS.ativo).toBe(true);
    expect(TESTE_GRATIS.dias).toBe(3);
    expect(TESTE_GRATIS.titulo).toContain("3 dias");
    expect(MENSAGENS.testeGratis).toMatch(/testar a SYN grátis/);
    expect(PERGUNTAS.some((p) => p.pergunta.startsWith("Posso testar"))).toBe(true);
  });

  it("FAQ fala dos quatro planos", () => {
    const r = PERGUNTAS.find((p) => p.pergunta.startsWith("Quais são os planos"))?.resposta ?? "";
    for (const p of PLANOS) expect(r).toContain(p.nome);
  });

  it("contato do rodapé: e-mail e telefone", () => {
    expect(CONTATO.email).toBe("syndigital.br@gmail.com");
    expect(CONTATO.telefoneDigitos).toBe("5515981674395");
  });
});
