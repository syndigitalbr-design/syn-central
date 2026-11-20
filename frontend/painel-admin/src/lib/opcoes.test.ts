import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { criarClinica, obterClinica } from "./clinicas";
import { criarLancamento } from "./financeiro";
import { adicionarOpcao, listarOpcoes, moverOpcao, nomesDasOpcoes, removerOpcao, renomearOpcao, tipoDaCategoria } from "./opcoes";

describe("nichos e categorias", () => {
  it("começa com as listas de antes (nada muda na tela)", async () => {
    const db = await criarDbTeste();
    const n = await nomesDasOpcoes(db);
    expect(n.da("area").map((o) => o.nome)).toEqual(["Odontologia", "Estética", "Fisioterapia", "Outro"]);
    expect(n.categoria("mensalidade")).toBe("Mensalidades");
    expect(n.da("despesa")).toHaveLength(7);
  });

  it("adicionar, renomear e mudar a ordem; o código não muda ao renomear", async () => {
    const db = await criarDbTeste();
    const id = await adicionarOpcao(db, null, "area", "Pizzaria");
    let areas = await listarOpcoes(db, "area");
    expect(areas.at(-1)).toMatchObject({ nome: "Pizzaria", valor: "pizzaria" });
    await expect(adicionarOpcao(db, null, "area", "pizzaria")).rejects.toThrow(/Já existe/);

    const clinica = await criarClinica(db, null, { nome: "Bella", nicho: "pizzaria" });
    await renomearOpcao(db, null, id, "Restaurante");
    expect((await nomesDasOpcoes(db)).area("pizzaria")).toBe("Restaurante");
    expect((await obterClinica(db, clinica))?.nicho).toBe("pizzaria");

    await moverOpcao(db, null, id, -1);
    areas = await listarOpcoes(db, "area");
    expect(areas.map((a) => a.valor)).toEqual(["odonto", "estetica", "fisio", "pizzaria", "outro"]);
  });

  it("não remove o que está em uso nem as protegidas; remove o resto", async () => {
    const db = await criarDbTeste();
    await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    const areas = await listarOpcoes(db, "area");
    await expect(removerOpcao(db, null, areas.find((a) => a.valor === "estetica")!.id)).rejects.toThrow(/em uso \(1 cliente usa\)/);
    await removerOpcao(db, null, areas.find((a) => a.valor === "outro")!.id);
    expect((await listarOpcoes(db, "area")).map((a) => a.valor)).not.toContain("outro");

    const despesas = await listarOpcoes(db, "despesa");
    await expect(removerOpcao(db, null, despesas.find((d) => d.valor === "ia")!.id)).rejects.toThrow(/custo da IA/);
  });

  it("categoria nova de despesa vale nos lançamentos e não se mistura com receita", async () => {
    const db = await criarDbTeste();
    await adicionarOpcao(db, null, "despesa", "Aluguel");
    expect(await tipoDaCategoria(db, "aluguel")).toBe("despesa");
    await criarLancamento(db, null, { tipo: "despesa", categoria: "aluguel", descricao: "Sala", valorReais: "800", data: "2026-11-05" });
    await expect(
      criarLancamento(db, null, { tipo: "receita", categoria: "aluguel", descricao: "Teste", valorReais: "1", data: "2026-11-05" }),
    ).rejects.toThrow(/não combina/);
  });

  it("cliente com área desconhecida cai na primeira da lista", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "nao-existe" });
    expect((await obterClinica(db, id))?.nicho).toBe("odonto");
  });
});
