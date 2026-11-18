import { describe, expect, it } from "vitest";
import { centavosParaCampo, formatarReais, lerReais, limparDigitacao, reaisParaCentavos } from "./dinheiro";

const sp = (s: string) => s.replace(/\s/g, " ");

describe("valores em reais", () => {
  it("entende o jeito que as pessoas digitam", () => {
    expect(lerReais("500")).toBe(500);
    expect(lerReais("500,00")).toBe(500);
    expect(lerReais("500,5")).toBe(500.5);
    expect(lerReais("1.500,00")).toBe(1500);
    expect(lerReais("1500")).toBe(1500);
    expect(lerReais("500.00")).toBe(500); // antes virava 50.000
    expect(lerReais("500.5")).toBe(500.5);
    expect(lerReais("1.500")).toBe(1500);
    expect(lerReais("1.500.000")).toBe(1500000);
    expect(lerReais("R$ 497,00")).toBe(497);
    expect(lerReais("")).toBeNull();
    expect(lerReais("   ")).toBeNull();
  });

  it("recusa o que não é número", () => {
    expect(lerReais("abc")).toBeNaN();
    expect(lerReais("5,0,0")).toBeNaN();
    expect(lerReais(",")).toBeNaN();
    expect(() => reaisParaCentavos("dez reais")).toThrow(/só números/);
  });

  it("formata para mostrar no campo", () => {
    expect(sp(formatarReais(500))).toBe("500,00");
    expect(sp(formatarReais(1500))).toBe("1.500,00");
    expect(centavosParaCampo(0)).toBe(""); // zero = campo vazio, sem "0,00" para apagar
    expect(centavosParaCampo(49700)).toBe("497,00");
  });

  it("digitação: letras somem na hora", () => {
    expect(limparDigitacao("5a0b0,0c0")).toBe("500,00");
    expect(limparDigitacao("R$ 1.500")).toBe("1.500");
  });

  it("vazio vale zero; valor vira centavos", () => {
    expect(reaisParaCentavos("")).toBe(0);
    expect(reaisParaCentavos("500")).toBe(50000);
    expect(reaisParaCentavos("0,1")).toBe(10);
    expect(() => reaisParaCentavos("2.000.000")).toThrow(/grande demais/);
  });
});
