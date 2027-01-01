import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import {
  clinicaIa,
  clinicaWhatsapp,
  contatos,
  conversas,
  enviosIa,
  mensagens,
} from "@/db/schema";
import { criarClinica } from "./clinicas";
import { rodarAtendente, type DepsAtendente } from "./ia-atendente";
import { rodarCarteiro } from "./carteiro-ia";
import type { Evolution } from "./integracoes/evolution";
import type { ClienteIa } from "./simulador";
import {
  BLOCO_PARTES,
  contatoRapido,
  dividirResposta,
  lerRitmo,
  planoPadrao,
  planoRealista,
  RITMO_PADRAO,
} from "./ritmo-ia";
import { extrairSinais } from "./sinais-ia";

const AGORA = new Date("2026-11-23T18:00:00Z");
const segAtras = (s: number) => new Date(AGORA.getTime() - s * 1000);
const LONGA = [
  "Oi! Tudo bem? 😊",
  "[[SYN:PARTE]]",
  "A limpeza custa R$ 150 e dura uns 40 minutos.",
  "[[SYN:PARTE]]",
  "Quer que eu veja um horário para você?",
].join("\n");

describe("cálculo do ritmo", () => {
  it("padrão: chega no fim do tempo escolhido; digita pelo menos 1,5 s", () => {
    const ultima = new Date(AGORA.getTime() - 3_000);
    expect(planoPadrao("Oi", ultima, 10, AGORA)[0].digitarMs).toBe(7_000);
    expect(planoPadrao("Oi", ultima, 2, AGORA)[0].digitarMs).toBe(1_500);
    // 11/12/2026: a IA demorou e não sobrou tempo? digita pelo tamanho da mensagem (7 letras/s, até 8 s)
    const media = "A limpeza custa R$ 150 e dura uns 40 minutos."; // 46 letras ≈ 6,6 s
    expect(planoPadrao(media, ultima, 2, AGORA)[0].digitarMs).toBe(Math.round((media.length / 7) * 1000));
    expect(planoPadrao("x".repeat(500), ultima, 2, AGORA)[0].digitarMs).toBe(8_000);
  });

  it("divide pela marca e por cada parágrafo (mesmo curto); junta o que passar do máximo", () => {
    expect(dividirResposta(LONGA, 4)).toHaveLength(3);
    expect(dividirResposta("Curta.\n\nOutra.", 4)).toEqual([
      "Curta.",
      "Outra.",
    ]);
    expect(dividirResposta("Oi!\nLinha junta.", 4)).toEqual([
      "Oi!\nLinha junta.",
    ]);
    expect(dividirResposta("a[[SYN:PARTE]]b\n\nc", 4)).toEqual(["a", "b", "c"]);
    expect(
      dividirResposta(`${"a".repeat(200)}\n\n${"b".repeat(200)}`, 4),
    ).toHaveLength(2);
    expect(dividirResposta("a[[SYN:PARTE]]b[[SYN:PARTE]]c", 2)).toEqual([
      "a",
      "b\n\nc",
    ]);
  });

  it("a marca de parte sobrevive à limpeza das outras marcas", () => {
    const { texto, agendamento } = extrairSinais(
      `${LONGA}\n[[SYN:AGENDADO|2026-12-03 09:00|Limpeza]]`,
      true,
    );
    expect(dividirResposta(texto, 4)).toHaveLength(3);
    expect(agendamento?.servico).toBe("Limpeza");
    expect(extrairSinais(LONGA).texto).not.toContain("[[");
  });

  it("rápido só dentro da janela; configuração fora dos limites volta para dentro", () => {
    expect(
      contatoRapido(AGORA, new Date(AGORA.getTime() + 30_000), {
        de: 0,
        ate: 40,
      }),
    ).toBe(true);
    expect(
      contatoRapido(AGORA, new Date(AGORA.getTime() + 90_000), {
        de: 0,
        ate: 40,
      }),
    ).toBe(false);
    expect(contatoRapido(null, AGORA, { de: 0, ate: 40 })).toBe(false);
    const r = lerRitmo({
      janelaRapida: { de: 50, ate: 10 },
      normal: { letrasPorSeg: 999 },
      maxPartes: 0,
    });
    expect(r.janelaRapida).toEqual({ de: 50, ate: 50 });
    expect(r.normal.letrasPorSeg).toBe(40);
    expect(r.maxPartes).toBe(1);
    expect(lerRitmo(null)).toEqual(RITMO_PADRAO);
  });

  it("realista: silêncio antes, digitando pelo tamanho com teto, pausa entre as partes", () => {
    const p = planoRealista(
      ["a".repeat(10), "b".repeat(500)],
      { juntarSeg: 0, silencioSeg: 2, letrasPorSeg: 5, maxDigitandoSeg: 20 },
      1,
      new Date(AGORA.getTime() - 1_000),
      AGORA,
    );
    expect(
      p.map((x) => [x.iniciarEm.getTime() - AGORA.getTime(), x.digitarMs]),
    ).toEqual([
      [1_000, 2_000],
      [4_000, 20_000],
    ]);
  });
});

describe("realista de ponta a ponta (atendente + carteiro)", () => {
  let db: Db;
  let clinica: string;
  let conversa: string;
  const chegou = (texto: string, s: number) =>
    db
      .insert(mensagens)
      .values({
        clinicaId: clinica,
        conversaId: conversa,
        direcao: "entrada",
        origem: "paciente",
        texto,
        whatsappId: `IN-${Math.random()}`,
        criadaEm: segAtras(s),
      });
  const realista = (ritmo: object = {}) =>
    db
      .update(clinicaIa)
      .set({ ritmoModo: "realista", ritmo })
      .where(eq(clinicaIa.clinicaId, clinica));
  function deps(texto = LONGA) {
    const create = vi.fn(async (_p: unknown) => ({
      model: "claude-haiku-5-5",
      stop_reason: "end_turn",
      content: [{ type: "text", text: texto }],
      usage: { input_tokens: 10, output_tokens: 10 },
    }));
    let n = 0;
    const enviarTexto = vi.fn(
      async (_i: string, _n: string, _t: string, _a?: number) => `OUT-${++n}`,
    );
    const d: DepsAtendente = {
      evo: async () => ({ enviarTexto }) as unknown as Evolution,
      claude: () =>
        ({ beta: { messages: { create } } }) as unknown as ClienteIa,
      chave: async () => "sk-ant-teste",
      agora: () => AGORA,
      carteiroSeparado: true, // como no servidor: a rodada só agenda
    };
    const depois = (ms: number) => ({
      ...d,
      agora: () => new Date(AGORA.getTime() + ms),
    });
    return { d, create, enviarTexto, depois };
  }

  beforeEach(async () => {
    db = await criarDbTeste();
    clinica = await criarClinica(db, null, {
      nome: "Bella",
      nicho: "estetica",
    });
    await db
      .update(clinicaWhatsapp)
      .set({ instancia: "syn-bella", status: "conectado" })
      .where(eq(clinicaWhatsapp.clinicaId, clinica));
    await db
      .update(clinicaIa)
      .set({
        modoResposta: "ia",
        ligada: true,
        prompt: "Você é a Bia.",
        modelo: "claude-haiku-5-5",
      })
      .where(eq(clinicaIa.clinicaId, clinica));
    const [ct] = await db
      .insert(contatos)
      .values({ clinicaId: clinica, telefone: "5511999990000", nome: "Maria" })
      .returning();
    const [cv] = await db
      .insert(conversas)
      .values({ clinicaId: clinica, contatoId: ct.id })
      .returning();
    conversa = cv.id;
  });

  it("quebra em partes, cada uma com o digitando do tamanho dela, uma depois da outra e na ordem", async () => {
    await realista();
    const f = deps();
    await chegou("quanto custa a limpeza?", 20);
    expect((await rodarAtendente(db, f.d)).respondidas).toBe(1);
    const pedido = f.create.mock.calls[0][0] as { system: { text: string }[] };
    expect(pedido.system.some((b) => b.text === BLOCO_PARTES)).toBe(true);
    const fila = await db.select().from(enviosIa).orderBy(enviosIa.ordem);
    expect(fila.map((e) => e.texto)).toEqual([
      "Oi! Tudo bem? 😊",
      "A limpeza custa R$ 150 e dura uns 40 minutos.",
      "Quer que eu veja um horário para você?",
    ]);
    expect(fila.map((e) => e.digitarMs)).toEqual([3_200, 9_000, 7_600]); // 5 letras/s
    expect(fila[1].iniciarEm.getTime() - fila[0].iniciarEm.getTime()).toBe(
      3_200 + 1_500,
    );
    await rodarCarteiro(db, f.depois(0), true);
    expect(f.enviarTexto).toHaveBeenCalledTimes(1);
    await rodarCarteiro(db, f.depois(60_000), true);
    await rodarCarteiro(db, f.depois(60_000), true);
    expect(f.enviarTexto.mock.calls.map((c) => [c[2], c[3]])).toEqual(
      fila.map((e) => [e.texto, e.digitarMs]),
    );
    expect(
      (await db.select().from(mensagens)).filter((m) => m.origem === "ia"),
    ).toHaveLength(3);
  });

  it("o contato escreve no meio: o que ainda não saiu fica velho e é cancelado; a IA responde tudo junto, lendo tudo (11/12/2026)", async () => {
    await realista();
    const f = deps();
    await chegou("quanto custa a limpeza?", 20);
    await rodarAtendente(db, f.d);
    await rodarCarteiro(db, f.depois(0), true); // a 1ª parte sai
    expect(f.enviarTexto).toHaveBeenCalledTimes(1);
    await chegou("e o clareamento?", 1);
    await chegou("e aceitam pix?", 0);
    for (let i = 0; i < 3; i++) await rodarCarteiro(db, f.depois(60_000), true);
    expect(f.enviarTexto).toHaveBeenCalledTimes(1); // o resto não saiu
    const fila = await db.select().from(enviosIa).orderBy(enviosIa.ordem);
    expect(fila.map((e) => e.status)).toEqual(["enviada", "cancelada", "cancelada"]);
    expect(fila[1].motivo).toMatch(/escreveu de novo/);
    expect((await rodarAtendente(db, f.depois(60_000))).respondidas).toBe(1);
    const segundo = f.create.mock.calls[1][0] as {
      system: { text: string }[];
      messages: { role: string; content: string }[];
    };
    expect(segundo.messages.at(-1)?.content).toContain("e o clareamento?\ne aceitam pix?");
    expect(segundo.system.some((b) => b.text.startsWith("Conversa ao vivo"))).toBe(true);
    // a IA vê só o que de fato saiu
    expect(JSON.stringify(segundo.messages)).toContain("Oi! Tudo bem?");
    expect(JSON.stringify(segundo.messages)).not.toContain("Quer que eu veja um horário");
  });

  it("escreveu ENQUANTO a IA digitava: a resposta velha nem sai e vem uma só, sem repetir (01/01/2027, caso da Rock's)", async () => {
    await realista();
    const f = deps();
    await chegou("Ola td bem?", 20);
    await rodarAtendente(db, f.d);
    let pedacos = 0;
    const digitando = vi.fn(async () => {
      if (++pedacos === 1) await chegou("Gostaria de saber se estão atendendo hoje", 0);
    });
    const com = (ms: number) => ({ ...f.depois(ms), evo: async () => ({ enviarTexto: f.enviarTexto, digitando }) as unknown as Evolution });
    await db.update(enviosIa).set({ digitarMs: 8_000 });
    await rodarCarteiro(db, com(60_000), true);
    expect(f.enviarTexto).not.toHaveBeenCalled();
    expect(digitando).toHaveBeenCalledTimes(1);
    expect(new Set((await db.select().from(enviosIa)).map((e) => e.status))).toEqual(new Set(["cancelada"]));
    expect((await rodarAtendente(db, f.depois(60_000))).respondidas).toBe(1);
    const pedido = JSON.stringify((f.create.mock.calls[1][0] as { messages: unknown }).messages);
    expect(pedido).toContain("Ola td bem?");
    expect(pedido).toContain("atendendo hoje");
  });

  it("ninguém escreveu no meio: o tempo de digitando é o mesmo; se o digitando falhar, a mensagem sai igual", async () => {
    await realista();
    const f = deps();
    await chegou("quanto custa a limpeza?", 20);
    await rodarAtendente(db, f.d);
    await db.update(enviosIa).set({ digitarMs: 8_000 });
    const ms: number[] = [];
    const digitando = vi.fn(async (_i: string, _n: string, t: number) => void ms.push(t));
    const com = { ...f.depois(60_000), evo: async () => ({ enviarTexto: f.enviarTexto, digitando }) as unknown as Evolution };
    await rodarCarteiro(db, com, true);
    expect(f.enviarTexto).toHaveBeenCalledTimes(1);
    const fim = (f.enviarTexto.mock.calls[0] as unknown[])[3] as number;
    expect(fim).toBe(1_500);
    expect(ms.reduce((a, b) => a + b, 0) + fim).toBe(8_000);
    digitando.mockRejectedValue(new Error("fora"));
    await rodarCarteiro(db, com, true);
    expect(f.enviarTexto).toHaveBeenCalledTimes(2);
    expect((f.enviarTexto.mock.calls[1] as unknown[])[3]).toBe(8_000);
  });

  it("'Boa noite' dias depois de um pedido: a IA não recebe o pedido antigo (01/01/2027, Rock's)", async () => {
    const f = deps("Boa noite! Como posso ajudar?");
    const DIA = 86_400;
    await chegou("quanto tempo demora a entrega?", 6 * DIA);
    await db.insert(mensagens).values({
      clinicaId: clinica, conversaId: conversa, direcao: "saida", origem: "humano", texto: "80/90min", whatsappId: "H-1", criadaEm: segAtras(6 * DIA - 60),
    });
    await chegou("Boa noite", 20);
    expect((await rodarAtendente(db, f.d)).respondidas).toBe(1);
    const { messages } = f.create.mock.calls[0][0] as { messages: unknown };
    expect(messages).toEqual([{ role: "user", content: "Boa noite" }]);
  });

  it("mensagem antiga sem resposta (de antes da IA) não cancela nada", async () => {
    await realista();
    const f = deps();
    await chegou("mensagem velha, de antes da IA ligar", 3600);
    await chegou("quanto custa a limpeza?", 20);
    await rodarAtendente(db, f.d);
    for (let i = 0; i < 3; i++) await rodarCarteiro(db, f.depois(60_000), true);
    expect(f.enviarTexto).toHaveBeenCalledTimes(3);
  });

  it("contato rápido → ritmo rápido; humano assumiu no meio → o resto é cancelado", async () => {
    await realista({
      janelaRapida: { de: 0, ate: 40 },
      rapido: {
        juntarSeg: 2,
        silencioSeg: 0,
        letrasPorSeg: 10,
        maxDigitandoSeg: 3,
      },
    });
    await db
      .insert(mensagens)
      .values({
        clinicaId: clinica,
        conversaId: conversa,
        direcao: "saida",
        origem: "ia",
        texto: "Posso ajudar?",
        whatsappId: "IA-1",
        criadaEm: segAtras(30),
      });
    const f = deps();
    await chegou("sim, quanto custa?", 3); // 27 s depois da IA: rápido; 3 s ≥ juntar de 2 s
    expect((await rodarAtendente(db, f.d)).respondidas).toBe(1);
    expect(
      (await db.select().from(enviosIa).orderBy(enviosIa.ordem)).map(
        (e) => e.digitarMs,
      ),
    ).toEqual([1_600, 3_000, 3_000]);
    await rodarCarteiro(db, f.depois(60_000), true);
    await db
      .update(conversas)
      .set({ iaPausadaAte: new Date(AGORA.getTime() + 3_600_000) })
      .where(eq(conversas.id, conversa));
    await rodarCarteiro(db, f.depois(60_000), true);
    expect(f.enviarTexto).toHaveBeenCalledTimes(1);
    expect(
      (await db.select().from(enviosIa)).map((e) => e.status).sort(),
    ).toEqual(["cancelada", "cancelada", "enviada"]);
  });
});
