import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { criarClinica, filtrarClinicas, listarClinicas, salvarOrdemClinicas } from "./clinicas";

describe("ordem arrastada em Clientes", () => {
  it("salva a ordem e a lista padrão segue ela; 'Nome' continua A–Z", async () => {
    const db = await criarDbTeste();
    const a = await criarClinica(db, null, { nome: "Alfa", nicho: "estetica" });
    const b = await criarClinica(db, null, { nome: "Beta", nicho: "estetica" });
    const c = await criarClinica(db, null, { nome: "Gama", nicho: "estetica" });
    await salvarOrdemClinicas(db, null, [c, a, b]);
    const todas = await listarClinicas(db);
    expect(filtrarClinicas(todas, {}).map((x) => x.nome)).toEqual(["Gama", "Alfa", "Beta"]);
    expect(filtrarClinicas(todas, { ordem: "nome" }).map((x) => x.nome)).toEqual(["Alfa", "Beta", "Gama"]);
    await expect(salvarOrdemClinicas(db, null, ["x"])).rejects.toThrow(/inválida/);
  });
});
