import { describe, expect, it } from "vitest";
import { fraseDeBoasVindas, situacaoDe, TOTAL_FRASES } from "./boas-vindas";

const agora = new Date("2026-11-25T15:00:00Z"); // 12:00 em Brasília
const antes = (min: number) => new Date(agora.getTime() - min * 60_000);

describe("frase de boas-vindas", () => {
  it("escolhe a situação pelo tempo fora", () => {
    expect(situacaoDe(null, agora)).toBe("primeira");
    expect(situacaoDe(antes(10), agora)).toBe("minutos");
    expect(situacaoDe(antes(120), agora)).toBe("horas");
    expect(situacaoDe(antes(60 * 20), agora)).toBe("outro_dia");
    expect(situacaoDe(antes(60 * 24 * 4), agora)).toBe("dias");
    expect(situacaoDe(antes(60 * 24 * 12), agora)).toBe("semanas");
    expect(situacaoDe(antes(60 * 24 * 45), agora)).toBe("meses");
  });

  it("tem mais de 20 jeitos de falar e sempre põe o nome", () => {
    expect(TOTAL_FRASES).toBeGreaterThanOrEqual(20);
    for (const s of [0, 0.3, 0.6, 0.99]) {
      expect(fraseDeBoasVindas("Matheus", antes(60 * 24 * 4), agora, s)).toContain("Matheus");
    }
    expect(fraseDeBoasVindas("Matheus", antes(60 * 24 * 4), agora, 0.4)).not.toMatch(/\{/);
  });
});
