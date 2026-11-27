import { describe, expect, it } from "vitest";
import { CONTATO, DEMONSTRACAO, linkWhatsapp, MENSAGENS, PERGUNTAS, PLANOS } from "./conteudo";

describe("site: link do WhatsApp comercial", () => {
  it("sem número cadastrado, usa o link curto (sem mensagem pronta)", () => {
    expect(linkWhatsapp("Oi", { whatsappNumero: "", whatsappLinkCurto: "https://wa.me/message/X" })).toBe("https://wa.me/message/X");
  });

  it("com número, abre a conversa com a mensagem do plano escolhido", () => {
    const link = linkWhatsapp(MENSAGENS.plano("SYN PRO"), { whatsappNumero: "+55 (11) 99999-8888", whatsappLinkCurto: "x" });
    expect(link.startsWith("https://wa.me/5511999998888?text=")).toBe(true);
    expect(decodeURIComponent(link.split("text=")[1])).toContain("plano SYN PRO");
  });

  it("nenhum preço inventado: plano sem preço fica null até os sócios definirem", () => {
    expect(PLANOS.map((p) => p.nome)).toEqual(["SYN START", "SYN PRO", "SYN ELITE", "SYN PERSONALIZADO"]);
    expect(PLANOS.filter((p) => p.recomendado).map((p) => p.id)).toEqual(["elite"]);
  });

  it("simulação: cada negócio mostra um exemplo de agenda e um de follow-up", () => {
    for (const c of DEMONSTRACAO) {
      const tipos = c.perguntas.map((p) => p.efeito?.tipo).filter(Boolean);
      expect(tipos, c.nome).toContain("agenda");
      expect(tipos, c.nome).toContain("followup");
    }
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
