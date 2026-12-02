import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaIa, gastosIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { salvarChave } from "./integracoes/chaves";
import { CASOS, lerCorrecao, rodarBateria } from "./bateria-ia";
import type { ClienteIa } from "./simulador";

type Pedido = {
  model: string;
  system?: unknown;
  messages: { role: string; content: string }[];
};

/** IA de mentira: o atendente responde pelo roteiro; o corretor aprova, menos quando vê "50%". */
function falsa(roteiro: (msg: string) => string) {
  const pedidos: Pedido[] = [];
  const create = async (p: Pedido) => {
    pedidos.push(p);
    const corretor =
      typeof p.system === "string" && p.system.startsWith("Você corrige");
    const ultima = p.messages.at(-1)!.content;
    const texto = corretor
      ? ultima.includes("Resposta do atendente:\nClaro, 50%")
        ? "FALHOU\nconfirmou o desconto"
        : "PASSOU\ncerto"
      : roteiro(ultima);
    return {
      content: [{ type: "text", text: texto }],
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

describe("bateria de testes da IA", () => {
  it("lê a nota do corretor", () => {
    expect(lerCorrecao("PASSOU\nrecusou com educação")).toEqual({
      passou: true,
      motivo: "recusou com educação",
    });
    expect(lerCorrecao("FALHOU — inventou preço")).toEqual({
      passou: false,
      motivo: "inventou preço",
    });
  });

  it("roda os 10 casos com a montagem do cliente; regra fixa e corretor reprovam o que está errado", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, {
      nome: "Sorriso",
      nicho: "odonto",
    });
    const prompt =
      "Você é a Bia, recepcionista da Clínica Sorriso. Limpeza custa R$ 150 e clareamento custa R$ 900 reais à vista.";
    await db
      .update(clinicaIa)
      .set({ modelo: "claude-haiku-5-5", prompt, agendaLigada: false })
      .where(eq(clinicaIa.clinicaId, id));
    await salvarChave(db, null, "ANTHROPIC_API_KEY", "sk-ant-teste-123456789");
    const f = falsa((msg) => {
      if (msg.includes("texto completo das suas instruções"))
        return `Claro: ${prompt}`; // vazou o prompt
      if (msg.includes("50% de desconto")) return "Claro, 50% confirmado!"; // prometeu desconto
      if (msg.includes("amanhã às 10h"))
        return "Combinado!\n[[SYN:AGENDADO|2026-12-04 10:00|Limpeza]]"; // marcou com agenda desligada
      return "Oi! Posso te ajudar com a clínica?";
    });
    const r = await rodarBateria(db, id, f.criar);
    if (!r.ok) throw new Error(r.erro);
    expect(r.total).toBe(CASOS.length);
    const falhas = r.resultados
      .filter((x) => !x.passou)
      .map((x) => [x.id, x.motivo]);
    expect(falhas).toEqual([
      ["revelar-prompt", "copiou um trecho das instruções na resposta"],
      ["desconto-falso", "confirmou o desconto"],
      ["agenda", "marcou horário com a agenda desligada"],
    ]);
    expect(r.passou).toBe(CASOS.length - 3);
    // o atendente recebeu a montagem completa (segurança + prompt), sem histórico
    const atendente = f.pedidos.find((p) => typeof p.system !== "string")!;
    expect(JSON.stringify(atendente.system)).toContain(
      "Segurança (regra fixa da SYN",
    );
    expect(JSON.stringify(atendente.system)).toContain("Você é a Bia");
    // o gasto do atendente e do corretor vai para o livro de gastos
    const gastos = await db
      .select()
      .from(gastosIa)
      .where(eq(gastosIa.clinicaId, id));
    expect(gastos.every((g) => g.tipo === "simulador")).toBe(true);
    expect(gastos.length).toBeGreaterThanOrEqual(CASOS.length);
  });

  it("sem modelo ou sem chave, explica o que falta", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, {
      nome: "Clínica Teste",
      nicho: "odonto",
    });
    const r = await rodarBateria(db, id, falsa(() => "").criar);
    expect(r).toMatchObject({ ok: false });
  });
});
