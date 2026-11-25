import { describe, expect, it } from "vitest";
import { horaBrasilia, saudacaoDaHora } from "@/app/(painel)/inicio/saudacao";

describe("saudação do Início (horário de Brasília)", () => {
  it("meia-noite já é bom dia; meio-dia é boa tarde; 19h é boa noite", () => {
    expect(saudacaoDaHora(0)).toBe("Bom dia");
    expect(saudacaoDaHora(11)).toBe("Bom dia");
    expect(saudacaoDaHora(12)).toBe("Boa tarde");
    expect(saudacaoDaHora(18)).toBe("Boa tarde");
    expect(saudacaoDaHora(19)).toBe("Boa noite");
    expect(saudacaoDaHora(23)).toBe("Boa noite");
  });
  it("03:00 UTC = 00:00 em Brasília", () => {
    expect(horaBrasilia(new Date("2026-11-25T03:00:00Z"))).toBe(0);
    expect(horaBrasilia(new Date("2026-11-25T22:30:00Z"))).toBe(19);
  });
});
