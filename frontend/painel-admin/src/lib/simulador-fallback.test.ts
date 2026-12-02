import { describe, expect, it } from "vitest";
import { montarPedidoIa } from "./simulador";

describe("troca de modelo quando um filtro recusa (03/12/2026)", () => {
  it("vai só para os modelos que aceitam; o Haiku 5.5 não recebe (o pedido falhava)", () => {
    expect(montarPedidoIa("claude-haiku-5-5", "P", [], "oi")).not.toHaveProperty("fallbacks");
    expect(montarPedidoIa("claude-haiku-5-5", "P", [], "oi")).not.toHaveProperty("betas");
    expect(montarPedidoIa("claude-opus-5-5", "P", [], "oi")).toMatchObject({ fallbacks: "default", betas: ["server-side-fallback-2026-07-01"] });
    expect(montarPedidoIa("claude-sonnet-5-5", "P", [], "oi")).toMatchObject({ fallbacks: "default" });
  });
});
