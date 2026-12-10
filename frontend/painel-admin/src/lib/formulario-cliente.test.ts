import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { admins, clinicas, gastosIa } from "@/db/schema";
import { comecarGeracao, lerGeracao, limparGeracao } from "./formulario-geracao";
import {
  enviarAoCliente,
  enviarFichaAgenda,
  fichaAgendaEstrutura,
  gerarFormularioIa,
  recolherFichaAgenda,
  lerFormulario,
  normalizarEstrutura,
  normalizarRespostas,
  progresso,
  respostasEmTexto,
  responder,
  salvarEstrutura,
} from "./formulario-cliente";
import type { ClienteIa } from "./simulador";

const ESTRUTURA = {
  titulo: "Formulário da Afiação",
  secoes: [
    {
      titulo: "Funcionamento",
      perguntas: [
        { id: "sab", texto: "Sábado funciona?", tipo: "unica", opcoes: ["Sim, horário: ___", "Não"] },
        { id: "pg", texto: "Formas aceitas", tipo: "varias", opcoes: ["Pix", "Débito", "Crédito"], outra: true },
      ],
    },
    {
      titulo: "Preços",
      perguntas: [
        { id: "alic", texto: "Alicate de cutícula: R$ ___  Prazo: ___ dias", tipo: "curta" },
        { id: "faq", texto: "Quanto custa afiar?", tipo: "sugestao", sugestao: "O alicate custa R$ ___." },
        { id: "nunca", texto: "Algo que NUNCA deve ser prometido", tipo: "longa" },
      ],
    },
  ],
};

describe("formulário do cliente", () => {
  it("limpa a estrutura: tipo inválido vira curta, escolha sem opções vira curta, ids repetidos mudam", () => {
    const e = normalizarEstrutura({
      secoes: [{ titulo: "A", perguntas: [{ id: "x", texto: "P1", tipo: "zzz" }, { id: "x", texto: "P2", tipo: "unica", opcoes: [] }, { texto: "" }] }],
    });
    expect(e.titulo).toBe("Formulário");
    expect(e.secoes[0].perguntas).toHaveLength(2);
    expect(e.secoes[0].perguntas[0].tipo).toBe("curta");
    expect(e.secoes[0].perguntas[1].tipo).toBe("curta");
    expect(e.secoes[0].perguntas[0].id).not.toBe(e.secoes[0].perguntas[1].id);
  });

  it("só guarda respostas de perguntas que existem, e escolha única fica com uma", () => {
    const e = normalizarEstrutura(ESTRUTURA);
    const r = normalizarRespostas(e, { sab: { escolhas: [0, 1, 9] }, nada: { texto: "x" }, pg: { escolhas: [0, 2] } });
    expect(r.sab.escolhas).toEqual([0]);
    expect(r.pg.escolhas).toEqual([0, 2]);
    expect(r.nada).toBeUndefined();
  });

  it("monta o texto das respostas com os campos preenchidos", () => {
    const e = normalizarEstrutura(ESTRUTURA);
    const texto = respostasEmTexto({
      ...e,
      status: "respondido",
      respostas: {
        sab: { escolhas: [0], lacunas: { "o0.0": "8h às 12h" } },
        pg: { escolhas: [0, 2], outra: "Vale" },
        alic: { lacunas: { t0: "15", t1: "2" } },
        faq: { ok: true, lacunas: { s0: "15" } },
      },
    });
    expect(texto).toContain("1.1 Sábado funciona? → Sim, horário: 8h às 12h");
    expect(texto).toContain("1.2 Formas aceitas → Pix; Crédito; Outra: Vale");
    expect(texto).toContain("2.1 Alicate de cutícula: R$ 15  Prazo: 2 dias");
    expect(texto).toContain("2.2 Quanto custa afiar? → O alicate custa R$ 15.");
    expect(texto).toContain("2.3 Algo que NUNCA deve ser prometido → (sem resposta)");
  });

  it("fluxo: salvar, enviar, o cliente responder e o progresso", async () => {
    const db = await criarDbTeste();
    const [c] = await db.insert(clinicas).values({ nome: "Afiação Silva", slug: "afiacao", nicho: "outro" }).returning();
    const [a] = await db.insert(admins).values({ nome: "Matheus", email: "m@x.com", senhaHash: "x", totpSegredoCifrado: "x" }).returning();
    await salvarEstrutura(db, a.id, c.id, ESTRUTURA);
    await expect(responder(db, c.id, {}, { finalizar: false, quem: "Ana" })).rejects.toThrow(/não está disponível/);
    await enviarAoCliente(db, a.id, c.id, true);
    await responder(db, c.id, { sab: { escolhas: [1] } }, { finalizar: false, quem: "Ana" });
    expect((await lerFormulario(db, c.id))?.status).toBe("enviado");
    await responder(db, c.id, { sab: { escolhas: [1] }, nunca: { texto: "Prazo fixo" } }, { finalizar: true, quem: "Ana" });
    const f = await lerFormulario(db, c.id);
    expect(f?.status).toBe("respondido");
    expect(progresso(f!)).toEqual({ feitas: 2, total: 5 });
    // mudar a estrutura mantém as respostas das perguntas que ficaram
    await salvarEstrutura(db, a.id, c.id, { ...ESTRUTURA, secoes: [ESTRUTURA.secoes[0]] });
    expect(Object.keys((await lerFormulario(db, c.id))?.respostas ?? {})).toEqual(["sab"]);
  });

  it("gera com IA pela ferramenta e limpa o resultado", async () => {
    const cliente = {
      beta: {
        messages: {
          create: async () => ({
            stop_reason: "tool_use",
            content: [{ type: "tool_use", id: "t", name: "salvar_formulario", input: ESTRUTURA }],
          }),
        },
      },
    } as unknown as ClienteIa;
    const e = await gerarFormularioIa(cliente, "afiação", { nome: "Afiação Silva" });
    expect(e.secoes).toHaveLength(2);
    expect(e.secoes[1].perguntas[1].sugestao).toBe("O alicate custa R$ ___.");
  });

  it("não obriga a ferramenta (o Sonnet 5.5 recusa) e aceita o formulário vindo em texto", async () => {
    let pedido: { tool_choice?: { type: string } } = {};
    const cliente = {
      beta: {
        messages: {
          create: async (p: typeof pedido) => {
            pedido = p;
            return { stop_reason: "end_turn", content: [{ type: "text", text: `Aqui está:\n${JSON.stringify(ESTRUTURA)}` }] };
          },
        },
      },
    } as unknown as ClienteIa;
    const e = await gerarFormularioIa(cliente, "afiação", { nome: "Afiação Silva" });
    expect(pedido.tool_choice?.type).toBe("auto");
    expect(e.secoes).toHaveLength(2);
  });

  it("gera em segundo plano: fica 'gerando' até ficar pronto, com os tokens reais no livro de gastos", async () => {
    const db = await criarDbTeste();
    const [c] = await db.insert(clinicas).values({ nome: "Afiação Silva", slug: "afiacao2", nicho: "outro" }).returning();
    let soltar: () => void = () => undefined;
    const espera = new Promise<void>((r) => (soltar = r));
    const cliente = {
      beta: {
        messages: {
          create: async () => {
            await espera;
            return {
              stop_reason: "tool_use",
              usage: { input_tokens: 1200, output_tokens: 3400, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
              content: [{ type: "tool_use", id: "t", name: "salvar_formulario", input: ESTRUTURA }],
            };
          },
        },
      },
    } as unknown as ClienteIa;
    const { pronto } = await comecarGeracao(db, c.id, "afiação", "Matheus", cliente);
    expect((await lerGeracao(db, c.id))?.status).toBe("gerando");
    // clicar de novo enquanto gera não começa outra
    expect((await comecarGeracao(db, c.id, "afiação", "Matheus", cliente)).jaEstava).toBe(true);
    soltar();
    await pronto;
    const g = await lerGeracao(db, c.id);
    expect(g?.status).toBe("pronto");
    expect(g?.estrutura?.secoes).toHaveLength(2);
    expect(g?.tokens).toEqual({ entrada: 1200, saida: 3400, total: 4600 });
    expect(g?.custoUsd).toBeGreaterThan(0);
    const [gasto] = await db.select().from(gastosIa);
    expect(gasto).toMatchObject({ clinicaId: c.id, tokensEntrada: 1200, tokensSaida: 3400 });
    await limparGeracao(db, c.id);
    expect(await lerGeracao(db, c.id)).toBeNull();
  });

  it("gerando há mais de 12 minutos vira erro (o painel reiniciou no meio)", async () => {
    const db = await criarDbTeste();
    const [c] = await db.insert(clinicas).values({ nome: "X", slug: "x-gera", nicho: "outro" }).returning();
    const cliente = { beta: { messages: { create: () => new Promise(() => undefined) } } } as unknown as ClienteIa;
    await comecarGeracao(db, c.id, "", "Matheus", cliente, new Date("2026-12-09T10:00:00Z"));
    expect((await lerGeracao(db, c.id, new Date("2026-12-09T10:13:00Z")))?.status).toBe("erro");
  });
});

describe("ficha da agenda (10/12/2026)", () => {
  it("vira formulário próprio no painel do cliente, separado do formulário geral", async () => {
    const db = await criarDbTeste();
    const [a] = await db.insert(admins).values({ nome: "Matheus", email: "m@syn.com", senhaHash: "x", totpSegredoCifrado: "x" }).returning();
    const [c] = await db.insert(clinicas).values({ nome: "Bella", slug: "bella", nicho: "estetica" }).returning();
    expect(fichaAgendaEstrutura("Bella").secoes.length).toBe(7);

    await enviarFichaAgenda(db, a.id, c.id, "Bella");
    let f = await lerFormulario(db, c.id, "agenda");
    expect(f?.status).toBe("enviado");
    expect(f?.titulo).toBe("Ficha da agenda");
    expect(await lerFormulario(db, c.id)).toBeNull(); // o geral não muda

    await responder(db, c.id, { dias: { texto: "Seg a sex, 8h às 18h" } }, { finalizar: true, quem: "Ana", qual: "agenda" });
    f = await lerFormulario(db, c.id, "agenda");
    expect(f?.status).toBe("respondido");
    expect(respostasEmTexto(f!)).toContain("Seg a sex, 8h às 18h");

    // reenviar não apaga as respostas; tirar do painel também não
    await enviarFichaAgenda(db, a.id, c.id, "Bella");
    await recolherFichaAgenda(db, a.id, c.id);
    f = await lerFormulario(db, c.id, "agenda");
    expect(f?.status).toBe("rascunho");
    expect(progresso(f!).feitas).toBe(1);
    await expect(responder(db, c.id, {}, { finalizar: true, quem: "Ana", qual: "agenda" })).rejects.toThrow(/não está disponível/);
  });
});
