import { describe, expect, it } from "vitest";
import { entradaDaFerramenta } from "./ia-ferramenta";

describe("entradaDaFerramenta", () => {
  it("pega da ferramenta, ou o JSON do texto; sem nada, dá erro", () => {
    expect(entradaDaFerramenta([{ type: "tool_use", input: { a: 1 } } as never])).toEqual({ a: 1 });
    expect(entradaDaFerramenta([{ type: "text", text: 'Aqui: {"itens": []}' } as never])).toEqual({ itens: [] });
    expect(() => entradaDaFerramenta([{ type: "text", text: "não sei" } as never])).toThrow(/formato certo/);
  });
});
