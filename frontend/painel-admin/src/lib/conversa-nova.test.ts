import { describe, expect, it } from "vitest";
import { separarConversaNova, soCumprimento, type FalaSimulada } from "./simulador";

const f = (de: "cliente" | "ia", texto: string, em: string, nota?: string): FalaSimulada => ({ de, texto, em, ...(nota ? { nota } : {}) });
const nova = (texto: string, em: string) => ({ texto, em: new Date(em) });
// horários em UTC; Brasília = -3 h
const PEDIDO = [f("cliente", "quanto tempo demora a entrega?", "2026-12-26T23:03:00Z"), f("ia", "80/90min", "2026-12-26T23:04:00Z")];

describe("conversa nova (01/01/2027)", () => {
  it("só cumprimentou dias depois: a IA não recebe o assunto antigo", () => {
    expect(separarConversaNova(PEDIDO, nova("Boa noite", "2027-01-01T22:02:00Z"))).toEqual([]);
  });

  it("disse mais alguma coisa: o antigo vai só para consulta, com dia e quem falou", () => {
    const l = separarConversaNova(
      [...PEDIDO, f("cliente", "Boa noite", "2027-01-01T22:02:00Z"), f("ia", "Boa noite! Como posso ajudar?", "2027-01-01T22:02:30Z")],
      nova("quero uma mesa amanhã", "2027-01-01T22:03:00Z"),
    );
    expect(l).toHaveLength(3);
    expect(l[0].de).toBe("cliente");
    expect(l[0].texto).toContain("[CONVERSA ANTERIOR, só para consulta]");
    expect(l[0].texto).toContain("sábado, 26/12 | Empresa: 80/90min");
    expect(l[1].texto).toBe("Boa noite");
  });

  it("responde no dia seguinte: a pergunta e o que foi feito continuam à vista", () => {
    const l = separarConversaNova(
      [f("cliente", "tem quinta?", "2026-12-29T21:00:00Z"), f("ia", "Pode ser quinta às 10h?", "2026-12-29T21:01:00Z", "reserva feita")],
      nova("pode ser", "2026-12-30T12:00:00Z"),
    );
    expect(l[0].texto).toContain("Empresa: Pode ser quinta às 10h? (feito no sistema: reserva feita)");
  });

  it("nosso lembrete abriu a conversa nova: vai sempre, e sem o assunto antigo se ela só cumprimentou", () => {
    const l = separarConversaNova([...PEDIDO, f("ia", "Lembrete: sua mesa é hoje às 20h", "2027-01-01T12:00:00Z")], nova("Bom dia", "2027-01-01T12:10:00Z"));
    expect(l).toHaveLength(1);
    expect(l[0].texto).toContain("sua mesa é hoje às 20h");
    expect(l[0].texto).not.toContain("80/90min");
  });

  it("mesma conversa não muda: virou a meia-noite em poucos minutos, ou horas depois no mesmo dia", () => {
    expect(separarConversaNova(PEDIDO, nova("oi", "2026-12-27T03:30:00Z"))).toBe(PEDIDO);
    const cedo = [f("cliente", "abre hoje?", "2026-12-26T13:00:00Z")];
    expect(separarConversaNova(cedo, nova("oi", "2026-12-26T23:00:00Z"))).toBe(cedo);
  });

  it("conversa antiga enorme: fica o mais novo e cabe no limite de uma fala", () => {
    const l = separarConversaNova(
      Array.from({ length: 30 }, (_, i) => f(i % 2 ? "ia" : "cliente", `n${i} ${"x".repeat(450)}`, "2026-12-26T23:03:00Z")),
      nova("quero uma mesa", "2027-01-01T22:02:00Z"),
    );
    expect(l[0].texto.length).toBeLessThan(4_000);
    expect(l[0].texto).toContain("n29 ");
    expect(l[0].texto).not.toContain("n0 ");
  });

  it("o que é só cumprimento", () => {
    for (const t of ["Boa noite", "Ola td bem?", "Oiii 😊", "Bom dia, tudo bom?", "oi\nboa tarde"]) expect(soCumprimento(t), t).toBe(true);
    for (const t of ["ok", "beleza", "tudo bem", "Boa noite, quero reservar", "obrigado, boa noite", "sim", "[áudio]", ""]) expect(soCumprimento(t), t).toBe(false);
  });
});
