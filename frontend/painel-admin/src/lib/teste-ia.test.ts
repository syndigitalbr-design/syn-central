import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import * as conversa from "./conversa-teste";
import { responderTeste } from "./teste-ia";
import type { PedidoSimulacao } from "./simulador";

/** Relógio de mentira: esperar só avança o tempo (o teste roda na hora). */
function relogio() {
  let t = Date.UTC(2026, 11, 3, 15);
  const esperas: number[] = [];
  return {
    esperas,
    agora: () => new Date(t),
    esperar: async (ms: number) => {
      esperas.push(Math.round(ms));
      t += ms;
    },
    avancar: (ms: number) => (t += ms),
  };
}

describe("teste da IA com o ritmo do WhatsApp", () => {
  it("modo padrão: espera 30% do tempo, junta as mensagens seguidas e digita o resto", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, {
      nome: "Bella",
      nicho: "estetica",
    });
    await db
      .update(clinicaIa)
      .set({ esperaSegundos: 10, ritmoModo: "padrao" })
      .where(eq(clinicaIa.clinicaId, id));
    const r = relogio();
    const pedidos: PedidoSimulacao[] = [];
    const deps = {
      ...r,
      avisar: () => {},
      simular: async (_db: unknown, _id: string, p: PedidoSimulacao) => {
        pedidos.push(p);
        return {
          ok: true as const,
          resposta: "Olá! Temos sim.",
          partes: ["Olá! Temos sim."],
          modelo: "x",
          custoUsd: 0.001,
          tokensEntrada: 10,
          tokensSaida: 5,
        };
      },
    };
    conversa.adicionarFala(id, {
      de: "cliente",
      texto: "oi",
      em: r.agora().toISOString(),
    });
    const primeira = conversa.novaRodada(id);
    conversa.adicionarFala(id, {
      de: "cliente",
      texto: "tem horário amanhã?",
      em: r.agora().toISOString(),
    });
    const segunda = conversa.novaRodada(id);
    // a primeira rodada vê que chegou outra mensagem e não responde
    await responderTeste(
      db,
      id,
      primeira,
      { prompt: "p", versaoPrompt: "rascunho", quem: "Teste" },
      deps,
    );
    expect(pedidos).toHaveLength(0);
    await responderTeste(
      db,
      id,
      segunda,
      { prompt: "p", versaoPrompt: "rascunho", quem: "Teste" },
      deps,
    );
    // as duas mensagens viram um pedido só
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].mensagem).toBe("oi\ntem horário amanhã?");
    // cada rodada espera 3 s (30% de 10 s); a resposta chega 10 s depois da última mensagem do
    // contato (aqui as esperas correm uma depois da outra no relógio de mentira: 6 s + 4 s digitando)
    expect(r.esperas.slice(0, 2)).toEqual([3000, 3000]);
    expect(r.esperas.at(-1)).toBe(4000);
    const falas = conversa.lerConversaTeste(id).falas;
    expect(falas.at(-1)).toMatchObject({ de: "ia", texto: "Olá! Temos sim." });
    expect(falas.at(-1)!.aviso).toContain("tempo de resposta 10 s");
    expect(conversa.lerConversaTeste(id).situacao).toBeNull();
  });

  it("modo humanizado: cada parte chega separada, com digitando do tamanho dela", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, {
      nome: "Sorriso",
      nicho: "odonto",
    });
    await db
      .update(clinicaIa)
      .set({ ritmoModo: "realista", ritmo: {} })
      .where(eq(clinicaIa.clinicaId, id));
    const r = relogio();
    conversa.adicionarFala(id, {
      de: "cliente",
      texto: "quanto custa a limpeza?",
      em: r.agora().toISOString(),
    });
    const rodada = conversa.novaRodada(id);
    await responderTeste(
      db,
      id,
      rodada,
      { prompt: "p", versaoPrompt: "publicado", quem: "Teste" },
      {
        ...r,
        avisar: () => {},
        simular: async () => ({
          ok: true as const,
          resposta: "",
          partes: ["Oi! Tudo bem?", "A limpeza sai por R$ 150."],
          modelo: "x",
          custoUsd: null,
          tokensEntrada: 1,
          tokensSaida: 1,
        }),
      },
    );
    const ia = conversa.lerConversaTeste(id).falas.filter((f) => f.de === "ia");
    expect(ia.map((f) => f.texto)).toEqual([
      "Oi! Tudo bem?",
      "A limpeza sai por R$ 150.",
    ]);
    expect(ia[1].aviso).toContain("humanizado");
    // 8 s juntando (ritmo normal) antes de pensar
    expect(r.esperas[0]).toBe(8000);
  });

  it("mensagem mandada enquanto a IA prepara a resposta: a velha não sai e a IA responde tudo junto (11/12/2026)", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Pet", nicho: "outro" });
    await db
      .update(clinicaIa)
      .set({ esperaSegundos: 4 })
      .where(eq(clinicaIa.clinicaId, id));
    const r = relogio();
    const pedidos: PedidoSimulacao[] = [];
    let rodada2 = 0;
    const deps = {
      ...r,
      avisar: () => {},
      simular: async (_db: unknown, _id: string, p: PedidoSimulacao) => {
        pedidos.push(p);
        // enquanto a IA prepara a 1ª resposta, o contato manda mais uma
        if (pedidos.length === 1) {
          conversa.adicionarFala(id, {
            de: "cliente",
            texto: "e quanto custa?",
            em: r.agora().toISOString(),
          });
          rodada2 = conversa.novaRodada(id);
        }
        return {
          ok: true as const,
          resposta: `resposta ${pedidos.length}`,
          partes: [`resposta ${pedidos.length}`],
          modelo: "x",
          custoUsd: null,
          tokensEntrada: 1,
          tokensSaida: 1,
        };
      },
    };
    conversa.adicionarFala(id, {
      de: "cliente",
      texto: "tem banho hoje?",
      em: r.agora().toISOString(),
    });
    const rodada1 = conversa.novaRodada(id);
    await responderTeste(
      db,
      id,
      rodada1,
      { prompt: "p", versaoPrompt: "rascunho", quem: "Teste" },
      deps,
    );
    await responderTeste(
      db,
      id,
      rodada2,
      { prompt: "p", versaoPrompt: "rascunho", quem: "Teste" },
      deps,
    );
    expect(pedidos.map((p) => p.mensagem)).toEqual([
      "tem banho hoje?",
      "e quanto custa?",
    ]);
    // a 1ª resposta ficou velha e não saiu: a 2ª vê a 1ª pergunta (sem resposta) e responde tudo
    expect(pedidos[1].historico.map((f) => f.texto)).toEqual([
      "tem banho hoje?",
    ]);
    expect(
      conversa
        .lerConversaTeste(id)
        .falas.filter((f) => f.de === "ia")
        .map((f) => f.texto),
    ).toEqual(["resposta 2"]);
  });
});
