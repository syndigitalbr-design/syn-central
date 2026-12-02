import { describe, expect, it } from "vitest";
import { custoDoUso, tokensEscritos, tokensLidos } from "./ia-modelos";

describe("tokens e custo com o cache do prompt", () => {
  const uso = {
    input_tokens: 200,
    cache_creation_input_tokens: 1000,
    cache_read_input_tokens: 5000,
    output_tokens: 100,
  };

  it("tokens lidos somam a leitura normal e a do cache", () => {
    expect(tokensLidos(uso)).toBe(6200);
    expect(tokensEscritos(uso)).toBe(100);
    expect(
      tokensLidos({ input_tokens: 50, cache_read_input_tokens: null }),
    ).toBe(50);
  });

  it("custo: leitura normal, gravação no cache (1,25x), leitura do cache (preço próprio) e escrita", () => {
    // Haiku 5.5: 0,10 leitura · 0,125 gravação · 0,01 cache · 0,50 escrita (US$ por milhão)
    const esperado =
      (200 * 0.1 + 1000 * 0.125 + 5000 * 0.01 + 100 * 0.5) / 1_000_000;
    expect(custoDoUso("claude-haiku-5-5", uso)).toBeCloseTo(esperado, 12);
    // Sonnet 5.5: cache a 0,10
    expect(
      custoDoUso("claude-sonnet-5-5", { cache_read_input_tokens: 1_000_000 }),
    ).toBeCloseTo(0.1, 9);
    expect(custoDoUso("modelo-que-nao-existe", uso)).toBeNull();
  });

  it("Haiku 5.5 acima de 100 mil tokens lidos: tudo 5 vezes mais caro", () => {
    expect(
      custoDoUso("claude-haiku-5-5", { input_tokens: 100_001 }),
    ).toBeCloseTo((100_001 * 0.1 * 5) / 1_000_000, 12);
  });
});
