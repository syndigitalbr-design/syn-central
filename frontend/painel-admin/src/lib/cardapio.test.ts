import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { baseConhecimento } from "@/db/schema";
import { adotarCardapios, corrigirCardapio, enviarCardapio, lerCardapio, MAX_ENVIOS_POR_DIA } from "./cardapio";
import { criarClinica } from "./clinicas";
import { temExclusiva } from "./exclusivos";
import { adicionarNaBase, arquivosEnviaveis, guardarArquivoDaBase, lerArquivoDaBase, montarSistema } from "./ia-contexto";

/** O cliente manda o cardápio no painel dele e a IA inteira passa a usar (28/12/2026). */
const QUEM = { adminId: null, nome: "Dono Teste", lado: "cliente" as const };
const pdf = (t: string) => ({ nome: "novo.pdf", tipo: "application/pdf", dados: Buffer.from(`%PDF-${t}`) });
const ler = (t: string) => vi.fn(async () => t);
const PROMPT = "Você é o atendimento. Bacon: R$ 86,00. Rodízio: R$ 77,90.";

describe("cardápio do cliente", () => {
  let db: Db;
  let rocks: string;
  let outra: string;
  const sistema = async (id: string) => ([] as string[]).concat(await montarSistema(db, id, PROMPT));
  beforeEach(async () => {
    db = await criarDbTeste();
    rocks = await criarClinica(db, null, { nome: "Rock's Teste", nicho: "estetica" });
    outra = await criarClinica(db, null, { nome: "Outra", nicho: "estetica" });
  });

  it("só a Rock's e a SYN têm a tela", () => {
    expect(["Rock's Pizza Bar", "Rock´s Pizzaria", "SYN", "Clínica Sorriso"].map((n) => temExclusiva(n, "cardapio"))).toEqual([true, true, true, false]);
  });

  it("troca tudo de uma vez: texto, arquivo e o que vale para a IA; o antigo da SYN desliga sem apagar", async () => {
    // como está hoje: texto antigo sem arquivo, PDF à parte, e outro item que não é cardápio
    await adicionarNaBase(db, null, rocks, { nome: "Cardápio", texto: "Bacon 86", origem: "arquivo" });
    const velho = await adicionarNaBase(db, null, rocks, { nome: "Cardápio completo em PDF", texto: "8 páginas", origem: "arquivo" });
    await guardarArquivoDaBase(db, rocks, velho, pdf("velho"));
    await db.update(baseConhecimento).set({ iaEnvia: true }).where(eq(baseConhecimento.id, velho));
    await adicionarNaBase(db, null, rocks, { nome: "Equipe", texto: "Garçons", origem: "texto" });
    expect((await sistema(rocks)).join()).not.toContain("CARDÁPIO QUE VALE");

    await enviarCardapio(db, QUEM, rocks, pdf("v1"), ler("Bacon 95,00"));
    const c = await lerCardapio(db, rocks);
    expect(c).toMatchObject({ texto: "Bacon 95,00", tipo: "pdf", quem: "Dono Teste" });
    expect((await lerArquivoDaBase(db, rocks, c!.id))?.dados.toString()).toBe("%PDF-v1");
    expect(await arquivosEnviaveis(db, rocks)).toEqual([{ id: c!.id, nome: "Cardápio" }]);
    const itens = await db.select().from(baseConhecimento).where(eq(baseConhecimento.clinicaId, rocks));
    expect(Object.fromEntries(itens.map((i) => [i.nome, i.ativo]))).toEqual({ Cardápio: true, "Cardápio completo em PDF": false, Equipe: true });
    const s = await sistema(rocks);
    expect(s.join()).toContain("### Cardápio\nBacon 95,00");
    expect(s.findIndex((x) => x.startsWith("CARDÁPIO QUE VALE"))).toBeGreaterThan(s.indexOf(PROMPT));

    // de novo: continua um só
    await enviarCardapio(db, QUEM, rocks, pdf("v2"), ler("Bacon 99,00 e [ilegível]"));
    expect(await lerCardapio(db, rocks)).toMatchObject({ id: c!.id, texto: "Bacon 99,00 e [ilegível]", ilegiveis: 1 });
    await corrigirCardapio(db, QUEM, rocks, "Bacon 99,00 e Atum 97,00");
    expect((await sistema(rocks)).join()).toContain("Atum 97,00");
    // nada disso aparece no outro cliente
    expect(await lerCardapio(db, outra)).toBeNull();
    expect((await sistema(outra)).join()).not.toMatch(/Atum|CARDÁPIO QUE VALE/);
    await expect(corrigirCardapio(db, QUEM, outra, "x")).rejects.toThrow(/primeiro/);
  });

  it("o cardápio que a IA já mandava aparece anexado nas duas telas, sem mandar de novo", async () => {
    const lido = `Bacon 86,00 ${"x".repeat(600)}`;
    // nada na base: não inventa
    expect(await adotarCardapios(db)).toBe(0);
    for (const c of [rocks, outra]) {
      await adicionarNaBase(db, null, c, { nome: "Cardápio", texto: lido, origem: "arquivo" });
      const p = await adicionarNaBase(db, null, c, { nome: "Cardápio completo em PDF", texto: "8 páginas", origem: "arquivo" });
      await guardarArquivoDaBase(db, c, p, pdf("atual"));
      await db.update(baseConhecimento).set({ iaEnvia: true }).where(eq(baseConhecimento.id, p));
    }
    expect(await adotarCardapios(db)).toBe(1); // só a Rock's
    expect(await adotarCardapios(db)).toBe(0); // subir de novo não mexe
    const c = await lerCardapio(db, rocks);
    expect(c).toMatchObject({ texto: lido, tipo: "pdf", quem: "SYN" });
    expect((await lerArquivoDaBase(db, rocks, c!.id))?.dados.toString()).toBe("%PDF-atual");
    expect(await arquivosEnviaveis(db, rocks)).toEqual([{ id: c!.id, nome: "Cardápio" }]);
    expect((await arquivosEnviaveis(db, outra)).map((a) => a.nome)).toEqual(["Cardápio completo em PDF"]);
    // o prompt já confere com este; a regra "vale o cardápio" só entra quando mandarem um novo
    expect((await sistema(rocks)).join()).not.toContain("CARDÁPIO QUE VALE");
    await enviarCardapio(db, QUEM, rocks, pdf("novo"), ler("Bacon 95"));
    expect((await sistema(rocks)).join()).toContain("CARDÁPIO QUE VALE");
    expect(await adotarCardapios(db)).toBe(0);
    expect((await lerCardapio(db, rocks))?.texto).toBe("Bacon 95");
  });

  it("arquivo errado, leitura que falha e excesso de envios não mexem no que vale", async () => {
    await enviarCardapio(db, QUEM, rocks, pdf("v1"), ler("Bacon 95"));
    const nao = ler("x");
    await expect(enviarCardapio(db, QUEM, rocks, { nome: "a.txt", tipo: "text/plain", dados: Buffer.from("oi") }, nao)).rejects.toThrow(/PDF ou em foto/);
    await expect(enviarCardapio(db, QUEM, rocks, { nome: "a.pdf", tipo: "application/pdf", dados: Buffer.from("oi") }, nao)).rejects.toThrow(/não é um PDF/);
    await expect(enviarCardapio(db, QUEM, rocks, pdf("v2"), vi.fn(async () => Promise.reject(new Error("fora"))))).rejects.toThrow("fora");
    expect((await lerCardapio(db, rocks))?.texto).toBe("Bacon 95");
    for (let i = 1; i < MAX_ENVIOS_POR_DIA; i++) await enviarCardapio(db, QUEM, rocks, pdf(`${i}`), ler(`Bacon ${i}`));
    await expect(enviarCardapio(db, QUEM, rocks, pdf("z"), nao)).rejects.toThrow(/por dia/);
    expect(nao).not.toHaveBeenCalled();
    await enviarCardapio(db, QUEM, rocks, pdf("z"), ler("Bacon amanhã"), new Date(Date.now() + 86_400_000));
    expect((await lerCardapio(db, rocks))?.texto).toBe("Bacon amanhã");
  });
});
