import { describe, expect, it } from "vitest";
import { CONTATO, DEMONSTRACAO, descontoPercentual, linkWhatsapp, MENSAGENS, PERGUNTAS, PLANOS, reais, TESTE_GRATIS } from "./conteudo";

describe("site: link do WhatsApp comercial", () => {
  it("sem número cadastrado, usa o link curto (sem mensagem pronta)", () => {
    expect(linkWhatsapp("Oi", { whatsappNumero: "", whatsappLinkCurto: "https://wa.me/message/X" })).toBe("https://wa.me/message/X");
  });

  it("com número, abre a conversa com a mensagem do plano escolhido", () => {
    const link = linkWhatsapp(MENSAGENS.plano("SYN PRO"), { whatsappNumero: "+55 (11) 99999-8888", whatsappLinkCurto: "x" });
    expect(link.startsWith("https://wa.me/5511999998888?text=")).toBe(true);
    expect(decodeURIComponent(link.split("text=")[1])).toContain("plano SYN PRO");
  });

  it("preços da promoção de inauguração (tabela do Matheus, 27/11/2026)", () => {
    expect(PLANOS.map((p) => p.nome)).toEqual(["SYN START", "SYN PRO", "SYN ELITE", "SYN PERSONALIZADO"]);
    expect(PLANOS.filter((p) => p.recomendado).map((p) => p.id)).toEqual(["elite"]);
    const tabela = Object.fromEntries(PLANOS.map((p) => [p.id, [p.precoCheio ?? null, p.precoMensal]]));
    expect(tabela).toEqual({ start: [249.9, 199.9], pro: [359.9, 299.9], elite: [419.9, 349.9], personalizado: [null, null] });
    expect(descontoPercentual(249.9, 199.9)).toBe(20);
    expect(descontoPercentual(359.9, 299.9)).toBe(17);
    expect(descontoPercentual(419.9, 349.9)).toBe(17);
    expect(reais(199.9)).toBe("199,90");
  });

  it("simulação: cada negócio mostra um exemplo de agenda e um de follow-up", () => {
    for (const c of DEMONSTRACAO) {
      const tipos = c.perguntas.map((p) => p.efeito?.tipo).filter(Boolean);
      expect(tipos, c.nome).toContain("agenda");
      expect(tipos, c.nome).toContain("followup");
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

  it("teste grátis: abre o WhatsApp com a mensagem certa e não promete prazo", () => {
    expect(TESTE_GRATIS.ativo).toBe(true);
    expect(MENSAGENS.testeGratis).toMatch(/testar a SYN grátis/);
    // prazo do teste ainda não foi decidido pelos sócios: nada de "7 dias" etc. no site
    expect(Object.values(TESTE_GRATIS).join(" ")).not.toMatch(/\d+\s*dias?/i);
  });

  it("FAQ fala dos quatro planos", () => {
    const r = PERGUNTAS.find((p) => p.pergunta.startsWith("Quais são os planos"))?.resposta ?? "";
    for (const p of PLANOS) expect(r).toContain(p.nome);
  });

  it("contato do rodapé: e-mail e telefone", () => {
    expect(CONTATO.email).toBe("syndigital.br@gmail.com");
    expect(CONTATO.telefoneDigitos).toBe("5515991000380");
  });
});
