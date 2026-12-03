import { describe, expect, it } from "vitest";
import { conferirEstadoCliente, novoEstadoCliente } from "./google-estado";

const A = "aaaaaaaa-0000-0000-0000-000000000000";
const B = "bbbbbbbb-0000-0000-0000-000000000000";

describe("estado da conexão com o Google (painel do cliente)", () => {
  it("estado certo da mesma clínica passa", () => {
    const e = novoEstadoCliente(A);
    expect(e.startsWith(`${A}.`)).toBe(true);
    expect(e.length).toBeGreaterThan(A.length + 40);
    expect(novoEstadoCliente(A)).not.toBe(e);
    expect(conferirEstadoCliente(e, e, A)).toBeNull();
  });

  it("estado de outra clínica é recusado", () => {
    const e = novoEstadoCliente(A);
    expect(conferirEstadoCliente(e, e, B)).toMatch(/Tente de novo/);
  });

  it("sem cookie ou estado diferente é recusado", () => {
    const e = novoEstadoCliente(A);
    expect(conferirEstadoCliente(undefined, e, A)).toMatch(/Tente de novo/);
    expect(conferirEstadoCliente(e, null, A)).toMatch(/Tente de novo/);
    expect(conferirEstadoCliente(e, novoEstadoCliente(A), A)).toMatch(/Tente de novo/);
    expect(conferirEstadoCliente("", "", A)).toMatch(/Tente de novo/);
  });
});
