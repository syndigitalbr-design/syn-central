import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { atualizarClinica, criarClinica } from "./clinicas";
import { historicoDaClinica, oQueMudou } from "./historico";

describe("histórico da clínica", () => {
  it("mostra só o que mudou, com nomes simples, e nunca campos desconhecidos", () => {
    expect(oQueMudou({ nome: "A", status: "ativa", mensalidadeCentavos: 50000 }, { nome: "B", status: "ativa", mensalidadeCentavos: 60000, senha: "x" })).toEqual([
      "Nome: A → B",
      "Mensalidade: R$ 500,00 → R$ 600,00",
    ]);
    expect(oQueMudou(null, { chatId: "-100" })).toEqual(["Chat do Telegram: -100"]);
  });

  it("lista as ações da clínica, a mais nova primeiro", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await atualizarClinica(db, null, id, { nome: "Bella Centro", nicho: "estetica", status: "ativa" });
    const h = await historicoDaClinica(db, id);
    expect(h.map((l) => l.acao)).toEqual(["clinica.atualizar", "clinica.criar"]);
    expect(h[0].mudancas).toContain("Nome: Bella → Bella Centro");
  });
});
