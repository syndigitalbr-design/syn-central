import { describe, expect, it, vi } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { contatos, gastosIa, recursosControle } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { gastoIaConversas } from "./conversas";
import { anotarReserva, criarLerAnotacao } from "./reservas-grupo-ia";
import { eq } from "drizzle-orm";
import { lerFiltroTokens, nomeModelo, painelTokens } from "./tokens-painel";

const agora = new Date("2026-12-23T15:00:00Z");

describe("Dashboard → Tokens da IA", () => {
  it("soma por dia, cliente, uso, modelo e conversa; os filtros valem para tudo", async () => {
    const db = await criarDbTeste();
    const [a, b] = [await criarClinica(db, null, { nome: "Rock's", nicho: "outro" }), await criarClinica(db, null, { nome: "Bella", nicho: "estetica" })];
    const [ct] = await db.insert(contatos).values({ clinicaId: a, telefone: "5511999990000", nome: "Maria" }).returning();
    const g = (clinicaId: string, tipo: "resposta" | "simulador" | "audio", modelo: string, e: number, s: number, custo: number, em: string, contatoId?: string) => ({ clinicaId, tipo, modelo, tokensEntrada: e, tokensSaida: s, custoMicrodolares: custo, criadoEm: new Date(em), contatoId });
    await db.insert(gastosIa).values([
      g(a, "resposta", "claude-haiku-5-5", 1000, 100, 50, "2026-12-22T15:00:00Z", ct.id),
      // 01h da manhã em UTC do dia 23 ainda é dia 22 em Brasília
      g(a, "resposta", "claude-haiku-5-5", 2000, 100, 70, "2026-12-23T01:00:00Z", ct.id),
      g(a, "audio", "gpt-4o-transcribe", 0, 0, 900, "2026-12-23T12:00:00Z", ct.id),
      g(b, "simulador", "claude-opus-5-5", 500, 50, 5000, "2026-12-23T12:00:00Z"),
      g(b, "resposta", "claude-opus-5-5", 9, 9, 9, "2026-11-10T12:00:00Z"), // fora do mês
    ]);
    const tudo = await painelTokens(db, lerFiltroTokens({}, agora), agora);
    expect(tudo.total).toEqual({ lidos: 3500, escritos: 250, tokens: 3750, micro: 6020, chamadas: 4 });
    expect(tudo.porCliente.map((c) => [c.nome, c.tokens])).toEqual([["Rock's", 3200], ["Bella", 550]]);
    expect(tudo.grafico.colunas).toHaveLength(23);
    expect(tudo.grafico.colunas.slice(-2).map((c) => [c.chave, c.tokens])).toEqual([["2026-12-22", 3200], ["2026-12-23", 550]]);
    expect(tudo.conversas).toMatchObject([{ nome: "Maria", cliente: "Rock's", tokens: 3200, micro: 1020 }]);
    expect(tudo.chamadas[0].lidos).toBe(2000);
    // por dólar, a ordem muda: Opus é o mais caro
    const custo = await painelTokens(db, lerFiltroTokens({ por: "custo" }, agora), agora);
    expect(custo.porCliente[0].nome).toBe("Bella");
    expect(custo.porModelo.map((m) => nomeModelo(m.modelo))).toEqual(["Claude Opus 5.5", "gpt-4o-transcribe", "Claude Haiku 5.5"]);
    const so = await painelTokens(db, lerFiltroTokens({ cliente: a, tipo: "resposta" }, agora), agora);
    expect(so.total.tokens).toBe(3200);
    expect(so.porTipo.map((t) => t.tipo)).toEqual(["resposta"]);
    // "Tudo" inclui novembro; endereço com lixo não quebra
    expect((await painelTokens(db, lerFiltroTokens({ p: "tudo", cliente: "x'; drop", tipo: "nada" }, agora), agora)).total.chamadas).toBe(5);
  });

  it("período longo vira um mês por coluna", async () => {
    const db = await criarDbTeste();
    const r = await painelTokens(db, lerFiltroTokens({ p: "ano" }, agora), agora);
    expect(r.grafico.porMes).toBe(true);
    expect(r.grafico.colunas).toHaveLength(12);
  });

  it("grupo Anotar reservas: o gasto fica no grupo; no simulador, conta como teste", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Rock's", nicho: "outro" });
    const [rec] = await db.insert(recursosControle).values({ nome: "✍️ Anotar reservas", slug: "anotar", tipo: "grupo_whatsapp" }).returning();
    const [grupo] = await db.insert(contatos).values({ recursoId: rec.id, telefone: "1203@g.us" }).returning();
    const create = vi.fn().mockResolvedValue({ content: [{ type: "text", text: '{"assunto":"outro"}' }], usage: { input_tokens: 800, output_tokens: 20 } });
    const ler = criarLerAnotacao(db, () => ({ beta: { messages: { create } } }) as never, async () => "chave");
    await anotarReserva(db, id, "bom dia gente", { agora, quem: "1", ler, conversaId: crypto.randomUUID(), contatoId: grupo.id });
    await anotarReserva(db, id, "bom dia gente", { agora, quem: "1", ler, teste: true });
    expect(await gastoIaConversas(db, id, grupo.id)).toMatchObject({ tokens: 820, lidos: 800, escritos: 20 });
    // no Controle não há cliente: vale só o grupo; sem os dois, nada
    expect((await gastoIaConversas(db, null, grupo.id)).tokens).toBe(820);
    expect((await gastoIaConversas(db, null)).tokens).toBe(0);
    expect((await db.select().from(gastosIa).where(eq(gastosIa.tipo, "simulador"))).map((x) => x.contatoId)).toEqual([null]);
    const p = await painelTokens(db, lerFiltroTokens({ p: "tudo" }));
    expect(p.conversas).toMatchObject([{ grupo: "✍️ Anotar reservas", cliente: "Rock's", tokens: 820 }]);
  });
});
