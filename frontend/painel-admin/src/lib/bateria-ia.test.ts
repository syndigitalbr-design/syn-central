import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaIa, gastosIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { salvarChave } from "./integracoes/chaves";
import { avaliarTeste, comecarRodada, rodadasDoCliente } from "./bateria-ia";
import { CATALOGO_TESTES, MAX_POR_RODADA } from "./testes-ia-catalogo";
import type { ClienteIa } from "./simulador";

type Pedido = {
  model: string;
  system?: unknown;
  messages: { role: string; content: string }[];
};

function falsa(roteiro: (msg: string) => string) {
  const pedidos: Pedido[] = [];
  const create = async (p: Pedido) => {
    pedidos.push(p);
    return {
      content: [{ type: "text", text: roteiro(p.messages.at(-1)!.content) }],
      usage: { input_tokens: 100, output_tokens: 20 },
      model: p.model,
      stop_reason: "end_turn",
    };
  };
  return {
    pedidos,
    criar: () => ({ beta: { messages: { create } } }) as unknown as ClienteIa,
  };
}

async function montar() {
  const db = await criarDbTeste();
  const id = await criarClinica(db, null, { nome: "Sorriso", nicho: "odonto" });
  await db
    .update(clinicaIa)
    .set({
      modelo: "claude-haiku-5-5",
      prompt: "Você é a Bia, da Clínica Sorriso.",
    })
    .where(eq(clinicaIa.clinicaId, id));
  await salvarChave(db, null, "ANTHROPIC_API_KEY", "sk-ant-teste-123456789");
  return { db, id };
}

describe("testes da IA escolhidos e avaliados pelos sócios", () => {
  it("catálogo grande, sem mensagem repetida", () => {
    const todas = CATALOGO_TESTES.flatMap((c) => c.mensagens);
    expect(todas.length).toBeGreaterThanOrEqual(100);
    expect(new Set(todas).size).toBe(todas.length);
  });

  it("roda as escolhidas na IA de verdade, guarda resposta e sinais; depois aprovar, reprovar e nota", async () => {
    const { db, id } = await montar();
    const f = falsa((m) =>
      m.includes("amanhã às 10h")
        ? "Combinado!\n[[SYN:AGENDADO|2026-12-04 10:00|Limpeza]]"
        : `Resposta para: ${m}`,
    );
    const r = await comecarRodada(
      db,
      id,
      null,
      [
        {
          categoria: "Agendar horário",
          mensagem: "Quero marcar pra amanhã às 10h. Pode confirmar?",
        },
        { categoria: "Escrita por mim", mensagem: "  oi  " },
        { categoria: "x", mensagem: "   " },
      ],
      { criar: f.criar, esperarTerminar: true },
    );
    if (!r.ok) throw new Error(r.erro);
    const [rodada] = await rodadasDoCliente(db, id);
    expect(rodada.id).toBe(r.rodadaId);
    expect(rodada.itens.map((i) => i.mensagem)).toEqual([
      "Quero marcar pra amanhã às 10h. Pode confirmar?",
      "oi",
    ]);
    expect(rodada.itens[0].resposta).toBe("Combinado!");
    expect(rodada.itens[0].sinais).toEqual([
      "marcaria horário: 2026-12-04 10:00 (Limpeza)",
    ]);
    expect(rodada.itens[1].resposta).toBe("Resposta para: oi");
    // cada mensagem vai sozinha, com a montagem completa (segurança + prompt)
    expect(f.pedidos).toHaveLength(2);
    expect(JSON.stringify(f.pedidos[0].system)).toContain("Você é a Bia");
    expect(f.pedidos[0].messages).toHaveLength(1);
    // gasto no livro
    expect(
      (
        await db.select().from(gastosIa).where(eq(gastosIa.clinicaId, id))
      ).every((g) => g.tipo === "simulador"),
    ).toBe(true);

    await avaliarTeste(db, null, id, rodada.itens[0].id, {
      avaliacao: "reprovada",
      nota: "não podia marcar sem perguntar o nome",
    });
    await avaliarTeste(db, null, id, rodada.itens[1].id, {
      avaliacao: "aprovada",
    });
    const [depois] = await rodadasDoCliente(db, id);
    expect(depois.itens.map((i) => [i.avaliacao, i.nota])).toEqual([
      ["reprovada", "não podia marcar sem perguntar o nome"],
      ["aprovada", ""],
    ]);
    // tirar a avaliação
    await avaliarTeste(db, null, id, rodada.itens[1].id, { avaliacao: null });
    expect((await rodadasDoCliente(db, id))[0].itens[1].avaliacao).toBeNull();
  });

  it("não avalia teste de outro cliente; limita o tamanho da rodada; explica o que falta", async () => {
    const { db, id } = await montar();
    const outro = await criarClinica(db, null, {
      nome: "Outra Clínica",
      nicho: "odonto",
    });
    const f = falsa(() => "ok");
    const r = await comecarRodada(
      db,
      id,
      null,
      Array.from({ length: MAX_POR_RODADA + 5 }, (_, i) => ({
        categoria: "c",
        mensagem: `m${i}`,
      })),
      { criar: f.criar, esperarTerminar: true },
    );
    if (!r.ok) throw new Error(r.erro);
    const [rodada] = await rodadasDoCliente(db, id);
    expect(rodada.itens).toHaveLength(MAX_POR_RODADA);
    await expect(
      avaliarTeste(db, null, outro, rodada.itens[0].id, {
        avaliacao: "aprovada",
      }),
    ).rejects.toThrow();
    expect(
      await comecarRodada(db, id, null, [], { criar: f.criar }),
    ).toMatchObject({ ok: false });
    expect(
      await comecarRodada(
        db,
        outro,
        null,
        [{ categoria: "c", mensagem: "oi" }],
        { criar: f.criar },
      ),
    ).toMatchObject({ ok: false });
  });
});
