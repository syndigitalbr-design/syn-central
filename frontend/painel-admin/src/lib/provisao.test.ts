import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { auditoria, etapasProvisao } from "@/db/schema";
import { assinar, type EventoAoVivo } from "./ao-vivo";
import { executarEtapas, JaEmAndamento, listarEtapas, prepararEtapas, ultimaMontagem, type Alvo } from "./provisao";

let db: Db;
const alvo: Alvo = { tipo: "clinica", id: "11111111-1111-4111-8111-111111111111" };
const ordem = ["a", "b", "c"];

beforeEach(async () => {
  db = await criarDbTeste();
});

const situacao = async (operacao: "criar" | "sincronizar" = "criar") =>
  (await listarEtapas(db, alvo, operacao)).map((l) => [l.etapa, l.status, l.detalhe, l.tentativas]);

describe("executor de etapas", () => {
  it("roda tudo na ordem e registra cada etapa na Auditoria", async () => {
    const feitas: string[] = [];
    const passo = (n: string) => async () => (feitas.push(n), `${n} feito`);
    const r = await executarEtapas(db, null, alvo, "criar", ordem, { a: passo("a"), b: async () => ({ pulada: "já existia" }), c: passo("c") });
    expect(r).toEqual({ ok: true, etapaComErro: null, erro: null });
    expect(feitas).toEqual(["a", "c"]);
    expect(await situacao()).toEqual([
      ["a", "ok", "a feito", 1],
      ["b", "pulada", "já existia", 1],
      ["c", "ok", "c feito", 1],
    ]);
    const acoes = (await db.select().from(auditoria)).map((l) => [l.acao, l.sucesso]);
    expect(acoes).toEqual([["provisao.a", true], ["provisao.b", true], ["provisao.c", true]]);
  });

  it("para na etapa que falhou; as seguintes ficam pendentes", async () => {
    const r = await executarEtapas(db, null, alvo, "criar", ordem, {
      a: async () => "ok",
      b: async () => {
        throw new Error("n8n não respondeu");
      },
      c: async () => "não deveria rodar",
    });
    expect(r).toEqual({ ok: false, etapaComErro: "b", erro: "n8n não respondeu" });
    expect(await situacao()).toEqual([
      ["a", "ok", "ok", 1],
      ["b", "erro", "n8n não respondeu", 1],
      ["c", "pendente", null, 0],
    ]);
  });

  it("“Tentar de novo” continua da que falhou, sem refazer o que deu certo", async () => {
    let chamadasA = 0;
    let falhar = true;
    const passos = {
      a: async () => (chamadasA++, "ok"),
      b: async () => {
        if (falhar) throw new Error("caiu");
        return "agora foi";
      },
      c: async () => "ok",
    };
    await executarEtapas(db, null, alvo, "criar", ordem, passos);
    falhar = false;
    const r = await executarEtapas(db, null, alvo, "criar", ordem, passos);
    expect(r.ok).toBe(true);
    expect(chamadasA).toBe(1);
    expect(await situacao()).toEqual([
      ["a", "ok", "ok", 1],
      ["b", "ok", "agora foi", 2],
      ["c", "ok", "ok", 1],
    ]);
    // nunca duplica linhas
    expect(await db.select().from(etapasProvisao).where(eq(etapasProvisao.alvoId, alvo.id))).toHaveLength(3);
  });

  it("recomeçar (sincronizar) refaz todas", async () => {
    let n = 0;
    const passos = { a: async () => `vez ${++n}` };
    await executarEtapas(db, null, alvo, "sincronizar", ["a"], passos, { recomecar: true });
    await executarEtapas(db, null, alvo, "sincronizar", ["a"], passos, { recomecar: true });
    expect(await situacao("sincronizar")).toEqual([["a", "ok", "vez 2", 2]]);
  });

  it("não deixa rodar duas vezes ao mesmo tempo para o mesmo alvo", async () => {
    let soltar!: () => void;
    const segura = new Promise<void>((ok) => (soltar = ok));
    const primeira = executarEtapas(db, null, alvo, "criar", ["a"], { a: async () => (await segura, "ok") });
    await new Promise((ok) => setTimeout(ok, 30));
    await expect(executarEtapas(db, null, alvo, "criar", ["a"], { a: async () => "ok" })).rejects.toBeInstanceOf(JaEmAndamento);
    soltar();
    expect((await primeira).ok).toBe(true);
  });

  it("avisa as telas a cada passo, sem virar aviso no canto", async () => {
    const eventos: EventoAoVivo[] = [];
    const parar = assinar((e) => eventos.push(e));
    await executarEtapas(db, null, alvo, "criar", ["a"], { a: async () => "ok" });
    parar();
    expect(eventos.length).toBeGreaterThan(0);
    expect(eventos.every((e) => e.evento === "tela")).toBe(true);
  });

  it("última montagem mostra a operação mais recente", async () => {
    expect(await ultimaMontagem(db, alvo)).toBeNull();
    await executarEtapas(db, null, alvo, "criar", ["a"], { a: async () => "ok" });
    await new Promise((ok) => setTimeout(ok, 5));
    await executarEtapas(db, null, alvo, "sincronizar", ["x"], { x: async () => "ok" }, { recomecar: true });
    expect((await ultimaMontagem(db, alvo))?.operacao).toBe("sincronizar");
  });
});

describe("preparar etapas", () => {
  it("deixa o quadro pronto como 'esperando' e não estraga uma montagem que já andou", async () => {
    await prepararEtapas(db, alvo, "criar", ordem);
    expect(await situacao()).toEqual([
      ["a", "pendente", null, 0],
      ["b", "pendente", null, 0],
      ["c", "pendente", null, 0],
    ]);
    await executarEtapas(db, null, alvo, "criar", ordem, { a: async () => "ok", b: async () => "ok", c: async () => "ok" });
    await prepararEtapas(db, alvo, "criar", ordem);
    expect((await situacao()).map((l) => l[1])).toEqual(["ok", "ok", "ok"]);
  });
});
