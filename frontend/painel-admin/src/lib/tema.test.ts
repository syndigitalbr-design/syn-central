import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { apagarPaleta, contraste, cssDasCores, guardarCoresAtuais, lerCores, lerPaletas, limparPaletasRepetidas, PALETAS, salvarCores, salvarPaleta, textoSobre } from "./tema";

describe("cores do painel", () => {
  it("salva, lê e volta ao padrão", async () => {
    const db = await criarDbTeste();
    expect(await lerCores(db)).toBeNull();
    const oceano = PALETAS.find((p) => p.id === "oceano")!.cores;
    await salvarCores(db, null, oceano);
    expect(await lerCores(db)).toEqual(oceano);
    await salvarCores(db, null, null);
    expect(await lerCores(db)).toBeNull();
  });

  it("recusa cor fora do formato #RRGGBB", async () => {
    const db = await criarDbTeste();
    await expect(salvarCores(db, null, { ...PALETAS[0].cores, destaque: "amarelo" })).rejects.toThrow(/destaque/);
  });

  it("texto escolhido sozinho para ficar legível", () => {
    expect(textoSobre("#f5c542")).toBe("#111111"); // amarelo → texto escuro
    expect(textoSobre("#211d3a")).toBe("#ffffff"); // roxo escuro → texto claro
  });

  it("todas as paletas prontas têm texto legível nos botões e nos cartões (contraste ≥ 4,5)", () => {
    for (const p of PALETAS) {
      expect(contraste(p.cores.destaque, textoSobre(p.cores.destaque)), p.nome).toBeGreaterThanOrEqual(4.5);
      expect(contraste(p.cores.principal, textoSobre(p.cores.principal)), p.nome).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gera o CSS das variáveis", () => {
    const css = cssDasCores(PALETAS[0].cores);
    expect(css).toContain("--acao:#f5c542");
    expect(css).toContain("--papel:#111827");
    expect(css).toContain(':root[data-theme="light"]');
  });
});

describe("paletas com nome (salvar, renomear, editar, apagar)", () => {
  const azul = { fundo: "#000011", principal: "#112244", destaque: "#3366ff", secundaria: "#22cc88" };

  it("começa com as prontas; cria, renomeia, edita e apaga", async () => {
    const db = await criarDbTeste();
    expect((await lerPaletas(db)).map((p) => p.nome)).toEqual(PALETAS.map((p) => p.nome));
    const id = await salvarPaleta(db, null, { nome: "  Azul SYN ", cores: azul });
    let lista = await lerPaletas(db);
    expect(lista.at(-1)).toMatchObject({ id, nome: "Azul SYN", cores: azul });
    await expect(salvarPaleta(db, null, { nome: "azul syn", cores: azul })).rejects.toThrow(/já existe/i);
    await expect(salvarPaleta(db, null, { nome: " ", cores: azul })).rejects.toThrow(/nome/i);
    await salvarPaleta(db, null, { id, nome: "Azul novo", cores: { ...azul, destaque: "#ff0000" } });
    lista = await lerPaletas(db);
    expect(lista.find((p) => p.id === id)).toMatchObject({ nome: "Azul novo", cores: { destaque: "#ff0000" } });
    // as prontas também podem ser renomeadas
    await salvarPaleta(db, null, { id: "oceano", nome: "Mar", cores: PALETAS[1].cores });
    expect((await lerPaletas(db)).find((p) => p.id === "oceano")?.nome).toBe("Mar");
    await apagarPaleta(db, null, id);
    expect((await lerPaletas(db)).some((p) => p.id === id)).toBe(false);
  });

  it("as cores em uso que não estão em nenhuma paleta são guardadas como 'Minhas cores'", async () => {
    const db = await criarDbTeste();
    await guardarCoresAtuais(db);
    expect((await lerPaletas(db)).length).toBe(PALETAS.length); // sem cores próprias, nada muda
    await salvarCores(db, null, azul);
    await guardarCoresAtuais(db);
    await guardarCoresAtuais(db); // não duplica
    const minhas = (await lerPaletas(db)).filter((p) => p.nome.startsWith("Minhas cores"));
    expect(minhas).toHaveLength(1);
    expect(minhas[0].cores).toEqual(azul);
  });

  it("limpa só as 'Minhas cores N' repetidas; as de nome próprio ficam", async () => {
    const db = await criarDbTeste();
    const oceano = PALETAS.find((p) => p.id === "oceano")!.cores;
    await salvarPaleta(db, null, { nome: "Minhas cores 2", cores: oceano });
    await salvarPaleta(db, null, { nome: "Minhas cores 3", cores: { ...oceano, destaque: "#123456" } });
    await salvarPaleta(db, null, { nome: "Oceano do Breno", cores: oceano });
    await limparPaletasRepetidas(db);
    const nomes = (await lerPaletas(db)).map((p) => p.nome);
    expect(nomes).not.toContain("Minhas cores 2");
    expect(nomes).toContain("Minhas cores 3");
    expect(nomes).toContain("Oceano do Breno");
  });

  it("cores extras (texto, menu, sinais) são salvas e valem nos dois temas", async () => {
    const db = await criarDbTeste();
    const c = { ...PALETAS[0].cores, menu: "#101010", ok: "#00ff00", falha: "#ff0000" };
    await salvarCores(db, null, c);
    expect(await lerCores(db)).toEqual(c);
    const css = cssDasCores(c);
    expect(css).toContain("--lateral:#101010");
    expect(css.split("--ok:#00ff00").length).toBe(3); // escuro e claro
  });
});
