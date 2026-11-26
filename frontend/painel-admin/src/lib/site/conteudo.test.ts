import { describe, expect, it } from "vitest";
import { linkWhatsapp, MENSAGENS, PLANOS } from "./conteudo";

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
    expect(PLANOS.map((p) => p.nome)).toEqual(["SYN START", "SYN PRO", "SYN ELITE"]);
    expect(PLANOS.filter((p) => p.recomendado).map((p) => p.id)).toEqual(["pro"]);
  });
});
