import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { baseArquivos, baseConhecimento } from "@/db/schema";
import { criarDbTeste } from "@/db/teste";
import { apagarVencidos, conferirLink, listarCatalogos, pausarCatalogo, removerCatalogo, salvarCatalogo, type Quem } from "./catalogos";
import { criarClinica } from "./clinicas";
import { arquivosEnviaveis, blocoBase, listarBase, adicionarNaBase } from "./ia-contexto";

const AGORA = new Date("2027-01-10T15:00:00Z");
const dia = (d: string) => new Date(`${d}T15:00:00Z`);
const PDF = Buffer.from("%PDF-1.4 catalogo");
const quem: Quem = { adminId: null, nome: "Rafael", lado: "cliente" };
const semRede = vi.fn(async () => new Response("", { status: 200 })) as unknown as typeof fetch;

describe("catálogos do cliente", () => {
  let db: Db;
  let c: string;
  const salvar = (d: Partial<Parameters<typeof salvarCatalogo>[3]>, agora = AGORA) => salvarCatalogo(db, quem, c, { nome: "Catálogo geral", resumo: "Utilidades e brinquedos", ...d }, agora, semRede);
  beforeEach(async () => {
    db = await criarDbTeste();
    c = await criarClinica(db, null, { nome: "Modenuti", nicho: "estetica" });
  });

  it("PDF e link juntos: a IA recebe os dois, cada um do seu jeito, com a validade", async () => {
    await salvar({ arquivo: { nome: "jan.pdf", dados: PDF }, nome: "Promoções", valeAte: "2027-01-31" });
    await salvar({ link: "https://drive.google.com/file/d/abc/view" });
    expect((await arquivosEnviaveis(db, c, AGORA)).map((a) => a.nome)).toEqual(["Promoções"]);
    const texto = await blocoBase(db, c, AGORA);
    expect(texto).toContain("Vale até 31/01/2027.");
    expect(texto).toContain("https://drive.google.com/file/d/abc/view");
    expect((await listarCatalogos(db, c, AGORA)).map((x) => [x.tipo, x.situacao])).toEqual([["pdf", "no ar"], ["link", "no ar"]]);
    expect(await listarBase(db, c)).toEqual([]); // não se mistura com a base da SYN
  });

  it("vale o dia inteiro do vencimento, no fuso do cliente; no dia seguinte a IA já não manda", async () => {
    await salvar({ arquivo: { nome: "jan.pdf", dados: PDF }, valeAte: "2027-01-31" });
    const quaseMeiaNoite = new Date("2027-02-01T02:59:00Z"); // 23:59 de 31/01 em Brasília
    expect(await arquivosEnviaveis(db, c, quaseMeiaNoite)).toHaveLength(1);
    expect(await apagarVencidos(db, quaseMeiaNoite)).toBe(0);
    const passou = new Date("2027-02-01T03:01:00Z");
    expect(await arquivosEnviaveis(db, c, passou)).toEqual([]);
    expect(await blocoBase(db, c, passou)).toBe("");
  });

  it("vencido: apaga o PDF e o link, deixa o nome, e só volta com um novo", async () => {
    await salvar({ arquivo: { nome: "jan.pdf", dados: PDF }, nome: "A", valeAte: "2027-01-31" });
    await salvar({ link: "https://drive.google.com/x", nome: "B", valeAte: "2027-01-31" });
    await salvar({ arquivo: { nome: "geral.pdf", dados: PDF }, nome: "Sem data" });
    const fev = dia("2027-02-02");
    expect(await apagarVencidos(db, fev)).toBe(2);
    expect(await apagarVencidos(db, fev)).toBe(0);
    expect(await db.select().from(baseArquivos)).toHaveLength(1);
    const [a, b] = await listarCatalogos(db, c, fev);
    expect([a.situacao, a.tipo, b.situacao, b.link]).toEqual(["vencido", null, "vencido", null]);
    await expect(salvar({ id: a.id, nome: "A", valeAte: "2027-02-28" }, fev)).rejects.toThrow(/venceu/);
    await salvar({ id: a.id, nome: "A", valeAte: "2027-02-28", arquivo: { nome: "fev.pdf", dados: PDF } }, fev);
    expect((await arquivosEnviaveis(db, c, fev)).map((x) => x.nome)).toEqual(["A", "Sem data"]);
  });

  it("trocar PDF por link tira o PDF; mudar só o texto mantém o arquivo", async () => {
    await salvar({ arquivo: { nome: "a.pdf", dados: PDF } });
    const [{ id }] = await listarCatalogos(db, c, AGORA);
    await salvar({ id, resumo: "novo texto" });
    expect(await arquivosEnviaveis(db, c, AGORA)).toHaveLength(1);
    await salvar({ id, link: "https://exemplo.com/cat" });
    expect(await arquivosEnviaveis(db, c, AGORA)).toEqual([]);
    expect(await db.select().from(baseArquivos)).toEqual([]);
    expect(await listarCatalogos(db, c, AGORA)).toMatchObject([{ id, tipo: "link", resumo: "Utilidades e brinquedos" }]);
  });

  it("pausar e remover; outro cliente não mexe no que não é dele", async () => {
    await salvar({ arquivo: { nome: "a.pdf", dados: PDF } });
    const [{ id }] = await listarCatalogos(db, c, AGORA);
    const outra = await criarClinica(db, null, { nome: "Outra", nicho: "estetica" });
    await expect(removerCatalogo(db, quem, outra, id)).rejects.toThrow(/não existe/);
    await expect(pausarCatalogo(db, quem, outra, id, true)).rejects.toThrow(/não existe/);
    await expect(salvarCatalogo(db, quem, outra, { id, nome: "X", resumo: "x", link: "https://a.com" }, AGORA, semRede)).rejects.toThrow(/não existe/);
    await pausarCatalogo(db, quem, c, id, true);
    expect(await arquivosEnviaveis(db, c, AGORA)).toEqual([]);
    await removerCatalogo(db, quem, c, id);
    expect(await db.select().from(baseConhecimento).where(eq(baseConhecimento.clinicaId, c))).toEqual([]);
  });

  it("um item da base da SYN não pode ser mudado por esta tela", async () => {
    const id = await adicionarNaBase(db, null, c, { nome: "Preços", texto: "x", origem: "texto" });
    await expect(removerCatalogo(db, quem, c, id)).rejects.toThrow(/não existe/);
    await expect(salvar({ nome: "precos", link: "https://a.com" })).rejects.toThrow(/Já existe/);
  });

  it("recusa o que não serve, com um motivo claro", async () => {
    await expect(salvar({})).rejects.toThrow(/PDF ou cole o link/);
    await expect(salvar({ arquivo: { nome: "a.pdf", dados: Buffer.from("oi") } })).rejects.toThrow(/não é um PDF/);
    await expect(salvar({ link: "https://a.com", valeAte: "2027-01-09" })).rejects.toThrow(/já passou/);
    await expect(salvar({ link: "https://a.com", resumo: " " })).rejects.toThrow(/o que tem/);
    await expect(salvar({ arquivo: { nome: "a.pdf", dados: Buffer.concat([PDF, Buffer.alloc(8 * 1024 * 1024)]) } })).rejects.toThrow(/8 MB/);
  });

  it("link: Drive fechado ou apagado é recusado; outros sites não são visitados", async () => {
    const drive = "https://drive.google.com/file/d/abc/view";
    const com = (status: number, location?: string) => vi.fn(async () => new Response(null, { status, headers: location ? { location } : {} })) as unknown as typeof fetch;
    await expect(conferirLink(drive, com(302, "https://accounts.google.com/ServiceLogin"))).rejects.toThrow(/fechado/);
    await expect(conferirLink(drive, com(404))).rejects.toThrow(/não achou/);
    expect(await conferirLink(` ${drive} `, com(200))).toBe(drive);
    const livre = com(200);
    expect(await conferirLink("https://10.0.0.1/x", livre)).toBe("https://10.0.0.1/x");
    expect(livre).not.toHaveBeenCalled();
    await expect(conferirLink("http://a.com")).rejects.toThrow(/https/);
    await expect(conferirLink("catalogo")).rejects.toThrow(/não parece/);
  });
});
