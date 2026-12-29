import { existsSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { baseConhecimento, clinicaIa } from "@/db/schema";
import { adotarCardapios, corrigirCardapio, enviarCardapio, lerCardapio, mudarPrecosCardapio } from "./cardapio";
import { criarClinica } from "./clinicas";
import { adicionarNaBase, guardarArquivoDaBase, montarSistema } from "./ia-contexto";
import { lerPrecos, salvarPrecos } from "./precos";
import { acharPrecos, precosDoPrompt, trocarPrecos, type Precos } from "./precos-texto";

const QUEM = { adminId: null, nome: "Dono Teste", lado: "cliente" as const };
const PROMPT = `Você é o atendimento.
# Happy hour (quinta a sábado, das 16h às 19h30)
- Chopp com 50% de desconto (Heineken e Amstel).
# Rodízio de pizzas
- Dias: terça e quarta.
- Valor: R$ 77,90 por pessoa.
- Rodízio premium: R$ 1.119,00 por pessoa (com chopp).
- Crianças até 5 anos não pagam.
# Pizzas: tamanhos
- Pizza meio a meio: média. Ex.: (R$ 84) e (R$ 86).
- Borda recheada: R$ 25,00, em qualquer tamanho. Sabores: catupiry ou cheddar.
- Adicional de ingrediente: R$ 10,00. Adicional de sorvete: R$ 20,00.
# Entrega
- Taxa: de R$ 8,00 a R$ 12,00.
  - R$ 8,00: Centro, Tenda.
  - Outro bairro: a equipe confirma.`;
/** Como a tela devolve: o valor vem digitado. */
const daTela = (g: Precos) => Object.fromEntries(Object.entries(g).map(([k, l]) => [k, (l ?? []).map((i) => ({ ...i, valor: i.valor === null ? "" : (i.valor / 100).toFixed(2).replace(".", ",") }))])) as Record<keyof Precos, { nome: string; valor: string; detalhe: string }[]>;

describe("preços no texto", () => {
  it("a tela abre com o que está no prompt publicado", () => {
    expect(precosDoPrompt(PROMPT)).toEqual({
      promocoes: [
        { nome: "Happy hour", valor: null, detalhe: "quinta a sábado, das 16h às 19h30" },
        { nome: "Chopp com 50% de desconto", valor: null, detalhe: "Heineken e Amstel" },
      ],
      rodizio: [
        { nome: "Dias", valor: null, detalhe: "terça e quarta" },
        { nome: "Rodízio", valor: 7790, detalhe: "por pessoa" },
        { nome: "Rodízio premium", valor: 111900, detalhe: "por pessoa (com chopp)" },
        { nome: "Regra", valor: null, detalhe: "Crianças até 5 anos não pagam" },
      ],
      extras: [
        { nome: "Borda recheada", valor: 2500, detalhe: "em qualquer tamanho. Sabores: catupiry ou cheddar" },
        { nome: "Adicional de ingrediente", valor: 1000, detalhe: "" },
        { nome: "Adicional de sorvete", valor: 2000, detalhe: "" },
      ],
      entrega: [{ nome: "Centro, Tenda", valor: 800, detalhe: "" }],
    });
    expect(precosDoPrompt("Sem nada disso")).toEqual({ promocoes: null, rodizio: null, extras: null, entrega: null });
  });

  it("acha e troca preços do cardápio sem mexer no resto da linha", () => {
    const t = "## Página 1: Pizzas\n| Bacon | 86,00 | 70,00 |\nFilé (2 pessoas): R$ 75\nCoca 1,50L gelada: R$ 18,00\nVinho 12,50% - 1.250,00\nBatata 2 pessoas [ilegível: preço]";
    const l = acharPrecos(t);
    expect(l.map((x) => [x.linha, x.secao, x.valores])).toEqual([[1, "Pizzas", ["86,00", "70,00"]], [2, "Pizzas", ["75"]], [3, "Pizzas", ["18,00"]], [4, "Pizzas", ["1.250,00"]]]);
    const novo = trocarPrecos(t, [{ linha: 1, texto: l[0].texto, valores: ["90", "70,00"] }, { linha: 2, texto: l[1].texto, valores: ["79,9"] }]);
    expect(novo).toContain("| Bacon | 90,00 | 70,00 |\nFilé (2 pessoas): R$ 79,90\nCoca 1,50L gelada: R$ 18,00");
    expect(() => trocarPrecos(t, [{ linha: 1, texto: "outra", valores: ["1", "2"] }])).toThrow(/mudou enquanto/);
    for (const ruim of ["", "abc", "0", "-5"]) expect(() => trocarPrecos(t, [{ linha: 2, texto: l[1].texto, valores: [ruim] }])).toThrow(/Não entendi o preço/);
  });

  it.runIf(existsSync("../../ia/prompts/rocks-pizza-bar.md"))("lê o prompt da Rock's sem perder nenhum quadro", () => {
    const r = precosDoPrompt(readFileSync("../../ia/prompts/rocks-pizza-bar.md", "utf8"));
    expect(Object.values(r).every((l) => l && l.length)).toBe(true);
    expect(r.extras).toHaveLength(3);
    expect(r.entrega).toHaveLength(3);
  });
});

describe("tela Preços", () => {
  let db: Db;
  let rocks: string;
  let outra: string;
  const sistema = async (id: string) => ([] as string[]).concat(await montarSistema(db, id, PROMPT));
  beforeEach(async () => {
    db = await criarDbTeste();
    rocks = await criarClinica(db, null, { nome: "Rock's Teste", nicho: "estetica" });
    outra = await criarClinica(db, null, { nome: "Outra", nicho: "estetica" });
    await db.update(clinicaIa).set({ prompt: PROMPT }).where(eq(clinicaIa.clinicaId, rocks));
  });

  it("antes de salvar vale o prompt; depois vale a tela, só para este cliente, e o que saiu não é oferecido", async () => {
    expect((await sistema(rocks)).join()).not.toContain("QUE VALEM AGORA");
    const t = await lerPrecos(db, rocks);
    const g = daTela(t.grupos);
    g.rodizio[1].valor = "84,90";
    g.rodizio.splice(2, 1); // tirou o premium
    g.promocoes = []; // acabou o happy hour
    g.entrega[0].valor = "0";
    await salvarPrecos(db, QUEM, rocks, g, t.em);
    const s = await sistema(rocks);
    const bloco = s.find((x) => x.startsWith("PREÇOS E CONDIÇÕES QUE VALEM AGORA"))!;
    expect(s.indexOf(bloco)).toBeGreaterThan(s.indexOf(PROMPT));
    expect(bloco).toContain("- Rodízio: R$ 84,90, por pessoa");
    expect(bloco).toContain("- Centro, Tenda: grátis");
    expect(bloco).toContain("Promoções e happy hour:\n- Nada no momento");
    expect(bloco).not.toMatch(/premium|77,90/);
    expect((await sistema(outra)).join()).not.toContain("QUE VALEM AGORA");
  });

  it("quadro que nunca teve nada não apaga o prompt; valor errado e edição ao mesmo tempo são recusados", async () => {
    const vazio = { rodizio: [], extras: [], entrega: [], promocoes: [] };
    const um = { ...vazio, rodizio: [{ nome: "Rodízio", valor: "80", detalhe: "" }] };
    await salvarPrecos(db, QUEM, outra, um, null);
    const s = (await sistema(outra)).join("\n");
    expect(s).toContain("Rodízio: R$ 80,00");
    expect(s).not.toContain("Taxa de entrega:");
    // quem abriu a tela antes não passa por cima
    await expect(salvarPrecos(db, QUEM, outra, um, null)).rejects.toThrow(/Dono Teste mudou/);
    const { em } = await lerPrecos(db, outra);
    for (const [ruim, erro] of [
      [{ ...vazio, rodizio: [{ nome: "X", valor: "abc", detalhe: "" }] }, /Não entendi o valor/],
      [{ ...vazio, extras: [{ nome: "", valor: "5", detalhe: "" }] }, /falta o nome/],
      [{ ...vazio, entrega: [{ nome: "Centro", valor: "", detalhe: "" }] }, /Falta a taxa/],
      [null, /Não consegui ler/],
      [{}, /Não consegui ler/],
    ] as const) await expect(salvarPrecos(db, QUEM, outra, ruim, em)).rejects.toThrow(erro);
  });

  it("preço do cardápio: muda na hora, ganha do prompt, avisa que o arquivo é antigo até mandarem outro", async () => {
    const lido = `Bacon: R$ 86,00 / R$ 70,00\n${"Pizza da casa\n".repeat(50)}`;
    const id = await adicionarNaBase(db, null, rocks, { nome: "Cardápio", texto: lido, origem: "arquivo" });
    await guardarArquivoDaBase(db, rocks, id, { nome: "c.pdf", tipo: "application/pdf", dados: Buffer.from("%PDF-1") });
    await db.update(baseConhecimento).set({ iaEnvia: true }).where(eq(baseConhecimento.id, id));
    expect(await adotarCardapios(db)).toBe(1);
    expect((await sistema(rocks)).join()).not.toContain("CARDÁPIO QUE VALE");

    const [l] = acharPrecos((await lerCardapio(db, rocks))!.texto);
    await mudarPrecosCardapio(db, QUEM, rocks, id, [{ linha: l.linha, texto: l.texto, valores: ["92", "74"] }]);
    expect(await lerCardapio(db, rocks)).toMatchObject({ arquivoAntigo: true });
    let s = (await sistema(rocks)).join("\n");
    expect(s).toContain("Bacon: R$ 92,00 / R$ 74,00");
    expect(s).toContain("CARDÁPIO QUE VALE");
    expect(s).toContain("ainda mostra os antigos");
    await expect(mudarPrecosCardapio(db, QUEM, rocks, id, [{ linha: l.linha, texto: l.texto, valores: ["1", "2"] }])).rejects.toThrow(/mudou enquanto/);
    await expect(mudarPrecosCardapio(db, QUEM, outra, id, [])).rejects.toThrow(/não existe mais/);

    // subir o painel de novo não desfaz; mandar o arquivo novo tira o aviso
    expect(await adotarCardapios(db)).toBe(0);
    await enviarCardapio(db, QUEM, rocks, { nome: "n.pdf", tipo: "application/pdf", dados: Buffer.from("%PDF-2") }, vi.fn(async () => "Bacon: R$ 92,00"));
    expect(await lerCardapio(db, rocks)).toMatchObject({ arquivoAntigo: false });
    s = (await sistema(rocks)).join("\n");
    expect(s).not.toContain("ainda mostra os antigos");
  });

  it("corrigir o texto de um cardápio adotado também passa a valer mais que o prompt", async () => {
    const id = await adicionarNaBase(db, null, rocks, { nome: "Cardápio", texto: `Bacon 86,00 ${"x".repeat(600)}`, origem: "arquivo" });
    await guardarArquivoDaBase(db, rocks, id, { nome: "c.pdf", tipo: "application/pdf", dados: Buffer.from("%PDF-1") });
    await db.update(baseConhecimento).set({ iaEnvia: true }).where(eq(baseConhecimento.id, id));
    await adotarCardapios(db);
    await corrigirCardapio(db, QUEM, rocks, id, "Bacon 95,00");
    expect((await sistema(rocks)).join()).toContain("CARDÁPIO QUE VALE");
    expect(await lerCardapio(db, rocks)).toMatchObject({ arquivoAntigo: false });
  });
});
