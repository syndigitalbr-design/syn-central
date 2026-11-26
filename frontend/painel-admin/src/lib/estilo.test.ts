import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { criarClinica } from "./clinicas";
import { estiloAdmin, estiloCliente, estiloPadraoClientes, salvarEstiloAdmin, salvarEstiloCliente, salvarEstiloClientes } from "./estilo";

describe("estilos de visual", () => {
  it("admin, padrão dos clientes e o de cada cliente", async () => {
    const db = await criarDbTeste();
    const alfa = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
    expect(await estiloAdmin(db)).toBe("cartoon");
    expect(await estiloPadraoClientes(db)).toBe("suave");
    expect(await estiloCliente(db, alfa)).toEqual({ estilo: "suave", proprio: null, padrao: "suave" });

    await salvarEstiloAdmin(db, null, "profissional");
    await salvarEstiloClientes(db, null, "simples");
    expect(await estiloAdmin(db)).toBe("profissional");
    expect((await estiloCliente(db, alfa)).estilo).toBe("simples");

    await salvarEstiloCliente(db, null, alfa, "cartoon");
    expect(await estiloCliente(db, alfa)).toEqual({ estilo: "cartoon", proprio: "cartoon", padrao: "simples" });
    await salvarEstiloCliente(db, null, alfa, "padrao");
    expect((await estiloCliente(db, alfa)).estilo).toBe("simples");

    await expect(salvarEstiloAdmin(db, null, "neon")).rejects.toThrow(/Escolha/);
  });
});
