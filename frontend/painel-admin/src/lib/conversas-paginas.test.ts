import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { contatos, conversas, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { fotosDosContatos, resumoConversas } from "./cliente/painel";
import { contarContatos, historicoPaginado, listarContatos, quantasVer } from "./conversas";

describe("conversas pesadas abrem aos poucos", () => {
  it("?ver= vira 100, 200, 300… (nunca menos de 100 nem mais de 5000)", () => {
    expect([
      quantasVer(undefined),
      quantasVer("abc"),
      quantasVer("50"),
      quantasVer("200"),
      quantasVer("250"),
      quantasVer("999999"),
    ]).toEqual([100, 100, 100, 200, 300, 5000]);
  });

  it("mostra as mais recentes e avisa quando existem mais antigas", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, {
      nome: "Bella",
      nicho: "estetica",
    });
    const [c] = await db
      .insert(contatos)
      .values({ clinicaId: id, telefone: "5511999990000" })
      .returning();
    const [cv] = await db
      .insert(conversas)
      .values({ clinicaId: id, contatoId: c.id })
      .returning();
    const inicio = Date.UTC(2026, 11, 1);
    await db
      .insert(mensagens)
      .values(
        Array.from({ length: 130 }, (_, i) => ({
          clinicaId: id,
          conversaId: cv.id,
          direcao: "entrada" as const,
          origem: "paciente" as const,
          texto: `m${i}`,
          criadaEm: new Date(inicio + i * 60_000),
        })),
      );
    const dono = { tipo: "clinica" as const, id };
    const primeira = await historicoPaginado(db, dono, c.id);
    expect(primeira.temMais).toBe(true);
    expect(primeira.mensagens).toHaveLength(100);
    expect(primeira.mensagens[0].texto).toBe("m30");
    expect(primeira.mensagens.at(-1)!.texto).toBe("m129");
    const tudo = await historicoPaginado(db, dono, c.id, 200);
    expect(tudo.temMais).toBe(false);
    expect(tudo.mensagens).toHaveLength(130);
  });
});

describe("a lista de conversas abre com 30 e cresce ao rolar (22/12/2026)", () => {
  it("traz as 30 mais recentes, conta todas e acha a conversa aberta que ficou de fora, só deste cliente", async () => {
    const db = await criarDbTeste();
    const [id, outro] = [await criarClinica(db, null, { nome: "Bella", nicho: "estetica" }), await criarClinica(db, null, { nome: "Outra", nicho: "estetica" })];
    const cts = await db
      .insert(contatos)
      .values(Array.from({ length: 45 }, (_, i) => ({ clinicaId: id, nome: `C${i}`, telefone: `55119${String(i).padStart(8, "0")}`, foto: "data:image/png;base64,x" })))
      .returning();
    const cvs = await db.insert(conversas).values(cts.map((c) => ({ clinicaId: id, contatoId: c.id }))).returning();
    const quando = (i: number, min: number) => new Date(Date.UTC(2026, 11, 1) + (i * 60 + min) * 60_000);
    // cada conversa: contato, IA, contato, contato (2 esperando resposta)
    await db.insert(mensagens).values(
      cvs.flatMap((cv, i) =>
        (["paciente", "ia", "paciente", "paciente"] as const).map((origem, m) => ({ clinicaId: id, conversaId: cv.id, direcao: origem === "ia" ? ("saida" as const) : ("entrada" as const), origem, texto: `m${m}-${"z".repeat(500)}`, criadaEm: quando(i, m) })),
      ),
    );
    const dono = { tipo: "clinica" as const, id };
    const l = await listarContatos(db, dono, 30, { so: "contatos" });
    expect(l).toHaveLength(30);
    expect([l[0].nome, l[29].nome]).toEqual(["C44", "C15"]);
    expect(await contarContatos(db, dono, "contatos")).toBe(45);
    expect((await listarContatos(db, dono, 1, { so: "contatos", id: cts[0].id })).map((c) => c.nome)).toEqual(["C0"]);
    expect(await listarContatos(db, { tipo: "clinica", id: outro }, 1, { so: "contatos", id: cts[0].id })).toEqual([]);
    expect((await listarContatos(db, dono, 1, { semFoto: true }))[0].foto).toBeNull();

    // 23/12/2026: blocos de 30 lidos sozinhos, e a busca procura em todas (nome sem acento ou telefone)
    const { blocoDeConversas } = await import("./conversas-lista");
    const b1 = await blocoDeConversas(db, dono, { so: "contatos", bloco: 1 });
    expect([b1.total, b1.linhas.length, b1.linhas[0].nome, b1.linhas[14].nome]).toEqual([45, 15, "C14", "C0"]);
    expect(b1.linhas[0].texto).toHaveLength(160);
    expect((await blocoDeConversas(db, dono, { so: "contatos", bloco: 2 })).linhas).toEqual([]);
    await db.update(contatos).set({ nome: "João da Conceição 100%", telefone: "5515999990001" }).where(eq(contatos.id, cts[0].id));
    const achar = async (busca: string, d: { tipo: "clinica"; id: string } = dono) => (await blocoDeConversas(db, d, { so: "contatos", bloco: 0, busca })).linhas.map((l) => l.nome);
    for (const busca of ["joao", "CONCEICAO joão", "(15) 99999-0001", "100%", "99990001"]) expect(await achar(busca), busca).toEqual(["João da Conceição 100%"]);
    expect(await achar("ninguém")).toEqual([]);
    expect(await achar("joao", { tipo: "clinica", id: outro })).toEqual([]);
    await db.update(contatos).set({ nome: "C0" }).where(eq(contatos.id, cts[0].id));

    // painel do cliente: só o resumo de cada conversa (sem o texto inteiro nem as fotos)
    const agora = quando(45, 0);
    const lista = await resumoConversas(db, id, "", agora);
    expect(lista).toHaveLength(45);
    expect(lista[0]).toMatchObject({ nome: "C44", naoLidas: 2, ultimaOrigem: "paciente", status: "ia" });
    expect(lista[0]).not.toHaveProperty("foto");
    // 28/12/2026: a lista do cliente também vem em blocos de 30, com texto e foto só dessas linhas
    const { blocoDoCliente } = await import("./cliente/conversas-lista");
    const doCliente = (bloco: number, busca?: string, dona = id) => blocoDoCliente(db, dona, { filtro: "todas", bloco, busca }, agora);
    const [p0, p1] = [await doCliente(0), await doCliente(1)];
    expect([p0.total, p0.linhas.length, p1.linhas.length, p0.linhas[0].nome, p1.linhas[0].nome, p1.linhas[14].nome]).toEqual([45, 30, 15, "C44", "C14", "C0"]);
    expect(p0.linhas[0].texto).toHaveLength(200);
    expect(p0.linhas[0].foto).toMatch(/^data:/);
    expect((await doCliente(2)).linhas).toEqual([]);
    expect((await doCliente(0, "c44")).linhas.map((l) => l.nome)).toEqual(["C44"]);
    expect((await doCliente(0, "", outro)).total).toBe(0);
    expect((await fotosDosContatos(db, id, [cts[0].id])).size).toBe(1);
    expect((await fotosDosContatos(db, outro, [cts[0].id])).size).toBe(0);
  });
});
