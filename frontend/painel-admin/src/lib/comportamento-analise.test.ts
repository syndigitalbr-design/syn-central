import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { criarClinica } from "./clinicas";
import { analisarComportamento, limparAnalise } from "./comportamento-analise";
import { arvoreComportamento, lerComportamento } from "./ia-contexto";
import type { ClienteIa } from "./simulador";

let db: Db;
let cli: string;
beforeEach(async () => {
  db = await criarDbTeste();
  cli = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
});

const conversa = "[10:00] Maria: oi, quanto é a limpeza?\n[10:02] Atendente (humano): Oi Maria! R$ 150 😊 Quer marcar?\n".repeat(10);

describe("comportamento a partir das conversas", () => {
  it("a IA recebe o catálogo e as conversas; só voltam opções que existem (e uma só em 'escolha uma')", async () => {
    const nichos = arvoreComportamento(await lerComportamento(db)).filter((n) => n.subs.length);
    const uma = nichos.find((n) => n.escolha === "uma" && n.subs.length >= 2)!;
    const varias = nichos.find((n) => n.escolha !== "uma" && n.subs.length >= 1 && n.id !== uma.id);
    const create = vi.fn(async (_p: unknown) => ({
      content: [{ type: "tool_use", name: "comportamento", input: { resumo: "Clientes escrevem curto; a equipe responde direto, com emoji.", escolhas: [
        { nichoId: uma.id, subIds: [uma.subs[0].id, uma.subs[1].id], motivo: "Respostas curtas." },
        ...(varias ? [{ nichoId: varias.id, subIds: [varias.subs[0].id, "inventado"], motivo: "x" }] : []),
        { nichoId: "nicho-que-nao-existe", subIds: ["a"], motivo: "x" },
      ] } }],
      usage: { input_tokens: 1000, output_tokens: 100 },
      stop_reason: "tool_use",
    }));
    const r = await analisarComportamento(db, cli, conversa, { criar: () => ({ beta: { messages: { create } } }) as unknown as ClienteIa, chave: async () => "k" });
    const pedido = create.mock.calls[0][0] as { messages: { content: string }[] };
    expect(pedido.messages[0].content).toContain("=== CATÁLOGO (JSON) ===");
    expect(pedido.messages[0].content).toContain("R$ 150 😊");
    expect(r.resumo).toContain("direto");
    expect(r.escolhas[0]).toMatchObject({ nichoId: uma.id, subIds: [uma.subs[0].id] });
    if (varias) expect(r.escolhas[1]).toMatchObject({ nichoId: varias.id, subIds: [varias.subs[0].id] });
    expect(r.escolhas.some((e) => e.nichoId === "nicho-que-nao-existe")).toBe(false);
  });

  it("conversa curta demais: pede mais", async () => {
    await expect(analisarComportamento(db, cli, "oi", {})).rejects.toThrow(/curta demais/);
  });

  it("limparAnalise sem nada: vazio", () => {
    expect(limparAnalise(undefined, [])).toEqual({ resumo: "", escolhas: [] });
  });
});
