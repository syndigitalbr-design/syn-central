import { describe, expect, it } from "vitest";
import { estiloAdmin, estiloCliente, estiloPadraoClientes } from "./estilo";

describe("estilo do visual (fixo)", () => {
  it("admin sempre Cartoon e painel do cliente sempre SYN", async () => {
    expect(await estiloAdmin()).toBe("cartoon");
    expect(await estiloPadraoClientes()).toBe("syn");
    expect((await estiloCliente(undefined, "qualquer")).estilo).toBe("syn");
  });
});
