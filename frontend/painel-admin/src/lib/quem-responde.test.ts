import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaIa, clinicas, contatos } from "@/db/schema";
import { alternarGrupo, contatosParaEscolher, definirModoGrupos, definirOnde, definirSoGrupos, ondeResponde, grupoLiberado, gruposDoCliente, ignorarNumero, lerGrupos, lerIgnorados, mudarListaContatosIa } from "./quem-responde";

const G1 = "120363000000000001@g.us";
const G2 = "120363000000000002@g.us";

describe("quem a IA responde", () => {
  it("grupos: nenhum (padrão), todos menos os desligados, ou só os escolhidos", async () => {
    const db = await criarDbTeste();
    const [c] = await db.insert(clinicas).values({ nome: "Clínica", slug: "cli", nicho: "outro" }).returning();
    let cfg = await lerGrupos(db, c.id);
    expect(cfg.modo).toBe("nenhum");
    expect(grupoLiberado(cfg, G1)).toBe(false);

    await definirModoGrupos(db, null, c.id, "todos");
    await alternarGrupo(db, null, c.id, G2, false); // grupo da família
    cfg = await lerGrupos(db, c.id);
    expect(grupoLiberado(cfg, G1)).toBe(true);
    expect(grupoLiberado(cfg, G2)).toBe(false);

    await definirModoGrupos(db, null, c.id, "escolhidos");
    await alternarGrupo(db, null, c.id, G1, true);
    cfg = await lerGrupos(db, c.id);
    expect(grupoLiberado(cfg, G1)).toBe(true);
    expect(grupoLiberado(cfg, G2)).toBe(false);

    // modo teste "só nos grupos": liga e desliga sem perder os grupos escolhidos
    expect(cfg.soGrupos).toBe(false);
    await definirSoGrupos(db, null, c.id, true);
    cfg = await lerGrupos(db, c.id);
    expect(cfg.soGrupos).toBe(true);
    expect(grupoLiberado(cfg, G1)).toBe(true);
    await definirSoGrupos(db, null, c.id, false);
    expect((await lerGrupos(db, c.id)).soGrupos).toBe(false);

    // a pergunta da tela: onde a IA responde
    await definirOnde(db, null, c.id, "privado");
    cfg = await lerGrupos(db, c.id);
    expect([ondeResponde(cfg), grupoLiberado(cfg, G1)]).toEqual(["privado", false]);
    await definirOnde(db, null, c.id, "so_grupos");
    cfg = await lerGrupos(db, c.id);
    expect([ondeResponde(cfg), cfg.modo, grupoLiberado(cfg, G1)]).toEqual(["so_grupos", "escolhidos", true]); // o grupo marcado continua marcado
    await definirOnde(db, null, c.id, "privado_grupos");
    cfg = await lerGrupos(db, c.id);
    expect([ondeResponde(cfg), cfg.soGrupos]).toEqual(["privado_grupos", false]);
    await expect(definirOnde(db, null, c.id, "lua")).rejects.toThrow();

    await expect(definirModoGrupos(db, null, c.id, "talvez")).rejects.toThrow();
    await expect(alternarGrupo(db, null, c.id, "5511999990000", true)).rejects.toThrow(/inválido/);
  });

  it("contatos pessoais: entra e sai da lista sem repetir; grupos e contatos separados", async () => {
    const db = await criarDbTeste();
    const [c] = await db.insert(clinicas).values({ nome: "Clínica", slug: "cli", nicho: "outro" }).returning();
    await db.insert(contatos).values([
      { clinicaId: c.id, telefone: "5511988887777", nome: "Mãe" },
      { clinicaId: c.id, telefone: G1, nome: "Família" },
    ]);
    await ignorarNumero(db, null, c.id, "(11) 98888-7777", true);
    await ignorarNumero(db, null, c.id, "5511988887777", true);
    expect((await lerIgnorados(db, c.id)).length).toBe(1);
    await ignorarNumero(db, null, c.id, "11988887777", false);
    expect(await lerIgnorados(db, c.id)).toEqual([]);
    await expect(ignorarNumero(db, null, c.id, "abc", true)).rejects.toThrow(/DDD/);

    expect((await contatosParaEscolher(db, c.id)).map((x) => x.nome)).toEqual(["Mãe"]);
    expect((await gruposDoCliente(db, c.id)).map((g) => g.nome)).toEqual(["Família"]);
  });
});

describe("as duas listas no painel do cliente (28/12/2026)", () => {
  async function preparar() {
    const db = await criarDbTeste();
    const [a, b] = await db.insert(clinicas).values([{ nome: "A", slug: "a", nicho: "outro" }, { nome: "B", slug: "b", nicho: "outro" }]).returning();
    await db.insert(clinicaIa).values([{ clinicaId: a.id }, { clinicaId: b.id, numerosIa: ["5511900000000"] }]);
    const so = async (id: string) => (await db.select({ n: clinicaIa.numerosIa }).from(clinicaIa).where(eq(clinicaIa.clinicaId, id)))[0].n;
    const mudar = (lista: "so" | "nunca", numero: string, por: boolean, confirmado = false) => mudarListaContatosIa(db, a.id, { lista, numero, por, confirmado, quem: "cliente" });
    return { db, a, b, so, mudar };
  }

  it("só estes: pergunta antes de calar a IA para os outros e antes de liberar todo mundo", async () => {
    const { db, a, b, so, mudar } = await preparar();
    await db.insert(contatos).values({ clinicaId: a.id, telefone: "5511988887777", nome: "Ana", iaLigada: false });
    expect(await mudar("so", "(11) 98888-7777", true)).toHaveProperty("confirmar");
    expect(await so(a.id)).toEqual([]);
    expect(await mudar("so", "(11) 98888-7777", true, true)).toEqual({ ok: true });
    // o contato tinha a IA desligada: na lista "só estes" ela volta a responder
    expect((await db.select().from(contatos))[0].iaLigada).toBe(true);
    // o segundo não muda nada para os outros: não pergunta; repetido não entra duas vezes
    await mudar("so", "11977776666", true);
    await mudar("so", "11977776666", true);
    expect(await so(a.id)).toEqual(["5511988887777", "5511977776666"]);
    await mudar("so", "11977776666", false);
    expect(await mudar("so", "11988887777", false)).toHaveProperty("confirmar");
    expect(await so(a.id)).toEqual(["5511988887777"]);
    await mudar("so", "11988887777", false, true);
    expect(await so(a.id)).toEqual([]);
    expect(await so(b.id)).toEqual(["5511900000000"]); // outro cliente não muda
  });

  it("nunca responde: põe e tira; o mesmo número não fica nas duas; número errado é recusado", async () => {
    const { db, a, b, mudar } = await preparar();
    await mudar("nunca", "11988887777", true);
    expect(await lerIgnorados(db, a.id)).toEqual(["5511988887777"]);
    expect(await lerIgnorados(db, b.id)).toEqual([]);
    await expect(mudar("so", "11988887777", true, true)).rejects.toThrow(/nunca responde/);
    await mudar("so", "11977776666", true, true);
    await expect(mudar("nunca", "11977776666", true)).rejects.toThrow(/só responde/);
    await mudar("nunca", "11988887777", false);
    expect(await lerIgnorados(db, a.id)).toEqual([]);
    await expect(mudar("nunca", "123", true)).rejects.toThrow(/DDD/);
  });
});
