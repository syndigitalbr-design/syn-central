import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { baseArquivos, baseConhecimento } from "@/db/schema";
import { adotarCardapios, corrigirCardapio, enviarCardapio, lerCardapio, listarCardapios, MAX_ENVIOS_POR_DIA, removerCardapio } from "./cardapio";
import { acharIlegiveis, corrigirIlegivel } from "./cardapio-texto";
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
    expect(await lerCardapio(db, rocks)).toMatchObject({ id: c!.id, texto: "Bacon 99,00 e [ilegível]" });
    await corrigirCardapio(db, QUEM, rocks, c!.id, "Bacon 99,00 e Atum 97,00");
    expect((await sistema(rocks)).join()).toContain("Atum 97,00");
    // nada disso aparece no outro cliente
    expect(await lerCardapio(db, outra)).toBeNull();
    expect((await sistema(outra)).join()).not.toMatch(/Atum|CARDÁPIO QUE VALE/);
    await expect(corrigirCardapio(db, QUEM, outra, c!.id, "x")).rejects.toThrow(/não existe mais/);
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

  it("remover tira o cardápio TODO e adicionar de novo já funciona", async () => {
    const SYN = { adminId: null, nome: "Matheus", lado: "admin" as const };
    await enviarCardapio(db, QUEM, rocks, pdf("v1"), ler(`Bacon 95,00 ${"x".repeat(600)}`));
    await enviarCardapio(db, QUEM, outra, pdf("outra"), ler("Bacon da outra"));
    // sobras: um PDF antigo ligado, um "catálogo" com o cardápio e um item que não tem nada a ver
    const velho = await adicionarNaBase(db, null, rocks, { nome: "Cardápio completo em PDF", texto: "Bacon 86,00", origem: "arquivo" });
    await guardarArquivoDaBase(db, rocks, velho, pdf("velho"));
    const cat = await adicionarNaBase(db, null, rocks, { nome: "Cardapio 2026", texto: "resumo", origem: "arquivo" });
    await guardarArquivoDaBase(db, rocks, cat, pdf("cat"));
    await db.update(baseConhecimento).set({ iaEnvia: true }).where(eq(baseConhecimento.id, velho));
    await db.update(baseConhecimento).set({ iaEnvia: true, catalogo: true }).where(eq(baseConhecimento.id, cat));
    // o PDF antigo está desligado, como a tela deixa
    await db.update(baseConhecimento).set({ ativo: false }).where(eq(baseConhecimento.id, velho));
    await adicionarNaBase(db, null, rocks, { nome: "Equipe", texto: "Garçons", origem: "texto" });

    const antigo = (await lerCardapio(db, rocks))!.id;
    await expect(removerCardapio(db, SYN, outra, antigo)).rejects.toThrow(/não existe mais/);
    await removerCardapio(db, SYN, rocks, antigo);
    expect(await lerCardapio(db, rocks)).toBeNull();
    expect(await arquivosEnviaveis(db, rocks)).toEqual([]);
    expect((await db.select().from(baseArquivos).where(eq(baseArquivos.clinicaId, rocks))).length).toBe(0);
    const sem = (await sistema(rocks)).join("\n");
    expect(sem).toContain("SEM CARDÁPIO NO MOMENTO");
    expect(sem).toContain("Garçons");
    expect(sem).not.toMatch(/Bacon 95|### Card/);
    // o painel subir de novo não traz o antigo de volta, e o outro cliente não foi tocado
    expect(await adotarCardapios(db)).toBe(0);
    expect((await lerCardapio(db, outra))?.texto).toBe("Bacon da outra");
    await expect(removerCardapio(db, SYN, rocks, antigo)).rejects.toThrow(/não existe mais/);

    await enviarCardapio(db, SYN, rocks, pdf("v2"), ler("Bacon 99,00"));
    const c = await lerCardapio(db, rocks);
    expect(c).toMatchObject({ texto: "Bacon 99,00", tipo: "pdf", quem: "Matheus" });
    expect(await arquivosEnviaveis(db, rocks)).toEqual([{ id: c!.id, nome: "Cardápio" }]);
    const com = (await sistema(rocks)).join("\n");
    expect(com).toContain("CARDÁPIO QUE VALE");
    expect(com).toContain("### Cardápio\nBacon 99,00");
    expect(com).not.toContain("SEM CARDÁPIO");
  });

  it("se precisar, mais de um: cada um com o seu arquivo; remover um não mexe no outro", async () => {
    const mandar = (t: string, qual: { trocar?: string; outro?: string }) => enviarCardapio(db, QUEM, rocks, pdf(t), ler(t), new Date(), qual);
    await mandar("Bacon 95", {});
    await mandar("Gin 34", { outro: "Bebidas" });
    const [comida, bebidas] = await listarCardapios(db, rocks);
    expect([comida.nome, bebidas.nome]).toEqual(["Cardápio", "Cardápio Bebidas"]);
    await expect(mandar("x", { outro: "bebidas" })).rejects.toThrow(/Já existe/);
    await mandar("Gin 36", { trocar: bebidas.id });
    expect((await listarCardapios(db, rocks)).map((c) => c.texto)).toEqual(["Bacon 95", "Gin 36"]);
    expect((await arquivosEnviaveis(db, rocks)).map((a) => a.nome).sort()).toEqual(["Cardápio", "Cardápio Bebidas"]);
    expect((await sistema(rocks)).join()).toContain("mande todos os arquivos de cardápio");
    await removerCardapio(db, QUEM, rocks, comida.id);
    expect((await listarCardapios(db, rocks)).map((c) => c.texto)).toEqual(["Gin 36"]);
    expect((await sistema(rocks)).join()).toContain('o item "### Cardápio Bebidas"');
  });

  it("mostra onde está o que não deu para ler e corrige só aquilo", () => {
    const t = "## Página 3: Pizzas\n\n- BACON: 86,00\n\n## Página 4: Porções\n\n### Fritas\n\n- BATATA: 45,00\n- [ilegível: nome da porção, coberto pela foto]: 68,00\n- POLENTA: 40,00\n\n## Página 5: Vinhos\n- [ilegível]: 90,00";
    const f = acharIlegiveis(t);
    expect(f).toHaveLength(2);
    expect(f[0]).toMatchObject({ pagina: 4, onde: "Página 4: Porções › Fritas", motivo: "nome da porção, coberto pela foto", antes: "BATATA: 45,00", depois: "POLENTA: 40,00" });
    expect(f[1]).toMatchObject({ pagina: 5, onde: "Página 5: Vinhos", motivo: null, antes: null, depois: null });
    const certo = corrigirIlegivel(t, f[0].linha, "Isca de peixe $& ");
    expect(certo).toContain("- Isca de peixe $&: 68,00\n- POLENTA");
    expect(acharIlegiveis(certo)).toHaveLength(1);
    expect(corrigirIlegivel(t, f[0].linha, null)).toContain("- BATATA: 45,00\n- POLENTA");
  });

  it("a Rock's não vê Catálogos nem se alguém ligar; a SYN e os outros veem", async () => {
    const syn = await criarClinica(db, null, { nome: "SYN", nicho: "estetica" });
    const { catalogosLigados } = await import("./catalogos");
    const { preferencias } = await import("@/db/schema");
    for (const c of [rocks, outra, syn]) await db.insert(preferencias).values({ chave: `catalogos:${c}`, valor: { ligado: true } });
    expect([await catalogosLigados(db, rocks), await catalogosLigados(db, outra), await catalogosLigados(db, syn)]).toEqual([false, true, true]);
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
