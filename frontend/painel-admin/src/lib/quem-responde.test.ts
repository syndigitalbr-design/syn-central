import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { clinicas, contatos } from "@/db/schema";
import { alternarGrupo, contatosParaEscolher, definirModoGrupos, definirOnde, definirSoGrupos, ondeResponde, grupoLiberado, gruposDoCliente, ignorarNumero, lerGrupos, lerIgnorados } from "./quem-responde";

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
