import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicas, clinicaWhatsapp } from "@/db/schema";
import { atualizarClinica, criarClinica, listarClinicas, obterClinica } from "./clinicas";
import {
  apagarDeVez,
  limparLixeira,
  listarLixeira,
  mandarParaLixeira,
  montarClinica,
  tirarDaLixeira,
} from "./orquestracao";
import { depsFalsas } from "./orquestracao.falsas";
import { listarEtapas } from "./provisao";
import { decifrar } from "./seguranca/cripto";

process.env.APP_SECRET_KEY ??= Buffer.alloc(32, 7).toString("base64");

let db: Db;
beforeEach(async () => {
  db = await criarDbTeste();
});

const etapas = async (id: string, op: "criar" | "sincronizar" | "excluir") =>
  (await listarEtapas(db, { tipo: "clinica", id }, op)).map((e) => [e.etapa, e.status]);

const whats = async (id: string) => (await db.select().from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, id)))[0];
const linha = async (id: string) => (await db.select().from(clinicas).where(eq(clinicas.id, id)))[0];

describe("criar cliente monta tudo lá fora", () => {
  it("instância + chave + webhook no motor + pasta + fluxo dentro da pasta", async () => {
    const f = depsFalsas();
    const id = await criarClinica(db, null, { nome: "Bella Estética", nicho: "estetica" });
    const r = await montarClinica(db, null, id, "criar", { deps: f.deps });
    expect(r.ok).toBe(true);
    expect((await etapas(id, "criar")).every(([, s]) => s === "ok")).toBe(true);

    const w = await whats(id);
    expect(w.instancia).toBe("syn-bella-estetica");
    expect(decifrar(w.instanciaChaveCifrada!)).toBe("chave-syn-bella-estetica");
    expect(w.webhookOk).toBe(true);
    expect(f.instancias.get("syn-bella-estetica")?.webhook?.url).toBe("https://webhook.teste/motor");

    const c = await linha(id);
    expect(f.pastas.get(c.n8nPastaId!)).toBe("Cliente — Bella Estética");
    expect(f.fluxos.get(c.n8nFluxoId!)).toEqual({ nome: "Lógica — Bella Estética", pasta: c.n8nPastaId });
  });

  it("rodar de novo não duplica nada", async () => {
    const f = depsFalsas();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await montarClinica(db, null, id, "criar", { deps: f.deps });
    await montarClinica(db, null, id, "criar", { deps: f.deps, recomecar: true });
    expect(f.chamadas.filter((c) => c.startsWith("criarInstancia"))).toHaveLength(1);
    expect(f.pastas.size).toBe(1);
    expect(f.fluxos.size).toBe(1);
  });

  it("sem o endereço do motor para no webhook; depois de cadastrar, continua dali", async () => {
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    const sem = depsFalsas({ motor: undefined });
    const r = await montarClinica(db, null, id, "criar", { deps: sem.deps });
    expect(r).toMatchObject({ ok: false, etapaComErro: "evolution.webhook" });
    expect(r.erro).toMatch(/Webhook do n8n para mensagens/);
    expect(sem.pastas.size).toBe(0);

    // "Tentar de novo" com o motor cadastrado: não recria a instância
    const com = depsFalsas();
    com.instancias.set("syn-bella", { webhook: null, conectada: false });
    expect((await montarClinica(db, null, id, "criar", { deps: com.deps })).ok).toBe(true);
    expect(com.chamadas.some((c) => c.startsWith("criarInstancia"))).toBe(false);
  });

  it("erro no n8n aparece na etapa e as seguintes esperam", async () => {
    const f = depsFalsas();
    f.falhar.add("criarPasta");
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    const r = await montarClinica(db, null, id, "criar", { deps: f.deps });
    expect(r).toMatchObject({ ok: false, etapaComErro: "n8n.pasta" });
    expect(await etapas(id, "criar")).toEqual([
      ["banco.clinica", "ok"],
      ["evolution.instancia", "ok"],
      ["evolution.webhook", "ok"],
      ["n8n.pasta", "erro"],
      ["n8n.fluxo", "pendente"],
      ["banco.ids", "pendente"],
    ]);
  });
});

describe("sincronizar (salvar os dados)", () => {
  it("nome novo renomeia pasta e fluxo; a instância continua com o nome de sempre", async () => {
    const f = depsFalsas();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await montarClinica(db, null, id, "criar", { deps: f.deps });
    await atualizarClinica(db, null, id, { nome: "Bella Centro", nicho: "estetica", status: "ativa" });
    expect((await montarClinica(db, null, id, "sincronizar", { deps: f.deps, recomecar: true })).ok).toBe(true);
    const c = await linha(id);
    expect(f.pastas.get(c.n8nPastaId!)).toBe("Cliente — Bella Centro");
    expect(f.fluxos.get(c.n8nFluxoId!)?.nome).toBe("Lógica — Bella Centro");
    expect((await whats(id)).instancia).toBe("syn-bella");
  });

  it("fluxo apagado à mão no n8n é recriado", async () => {
    const f = depsFalsas();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await montarClinica(db, null, id, "criar", { deps: f.deps });
    f.fluxos.clear();
    await montarClinica(db, null, id, "sincronizar", { deps: f.deps, recomecar: true });
    expect(f.fluxos.size).toBe(1);
    expect((await linha(id)).n8nFluxoId).toBe([...f.fluxos.keys()][0]);
  });
});

describe("excluir, lixeira e restaurar", () => {
  it("exige o nome; vai para a lixeira, some das listas e desmonta tudo lá fora", async () => {
    const f = depsFalsas();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await montarClinica(db, null, id, "criar", { deps: f.deps });

    await expect(mandarParaLixeira(db, null, id, "outra")).rejects.toThrow(/digite exatamente/);
    await mandarParaLixeira(db, null, id, " bella ");
    expect(await obterClinica(db, id)).toBeNull();
    expect(await listarClinicas(db)).toHaveLength(0);
    expect((await listarLixeira(db)).map((c) => c.nome)).toEqual(["Bella"]);

    const r = await montarClinica(db, null, id, "excluir", { deps: f.deps, recomecar: true });
    expect(r.ok).toBe(true);
    expect(f.instancias.size).toBe(0);
    expect(f.pastas.size).toBe(0);
    expect(f.fluxos.size).toBe(0);
    const c = await linha(id);
    expect([c.n8nPastaId, c.n8nFluxoId]).toEqual([null, null]);
    expect((await whats(id)).instancia).toBeNull();
    // a lixeira dura 30 dias
    expect(Math.round((c.apagarEm!.getTime() - c.excluidaEm!.getTime()) / 86_400_000)).toBe(30);
  });

  it("restaurar volta para as listas e monta de novo (instância nova)", async () => {
    const f = depsFalsas();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await montarClinica(db, null, id, "criar", { deps: f.deps });
    await mandarParaLixeira(db, null, id, "Bella");
    await montarClinica(db, null, id, "excluir", { deps: f.deps, recomecar: true });

    await tirarDaLixeira(db, null, id);
    expect((await montarClinica(db, null, id, "criar", { deps: f.deps, recomecar: true, restaurada: true })).ok).toBe(true);
    expect(await obterClinica(db, id)).not.toBeNull();
    expect(f.instancias.has("syn-bella")).toBe(true);
    expect(f.fluxos.size).toBe(1);
  });

  it("nunca apaga instância do Controle nem uma vinculada à mão", async () => {
    const f = depsFalsas();
    f.instancias.set("syn-teste", { webhook: null, conectada: true });
    f.instancias.set("numero-antigo", { webhook: null, conectada: true });
    const a = await criarClinica(db, null, { nome: "Antiga A", nicho: "estetica" });
    const b = await criarClinica(db, null, { nome: "Antiga B", nicho: "estetica" });
    await db.update(clinicaWhatsapp).set({ instancia: "syn-teste" }).where(eq(clinicaWhatsapp.clinicaId, a));
    await db.update(clinicaWhatsapp).set({ instancia: "numero-antigo" }).where(eq(clinicaWhatsapp.clinicaId, b));
    for (const [id, nome] of [[a, "Antiga A"], [b, "Antiga B"]]) {
      await mandarParaLixeira(db, null, id, nome);
      expect((await montarClinica(db, null, id, "excluir", { deps: f.deps, recomecar: true })).ok).toBe(true);
      expect((await whats(id)).instancia).toBeNull(); // só desligou da clínica
    }
    expect(f.instancias.get("syn-teste")?.conectada).toBe(true);
    expect(f.instancias.has("numero-antigo")).toBe(true);
    expect(f.chamadas.some((c) => c.startsWith("apagar:") || c.startsWith("desconectar:"))).toBe(false);
  });

  it("apagar de vez só da lixeira; a limpeza apaga só o que venceu", async () => {
    const f = depsFalsas();
    const velha = await criarClinica(db, null, { nome: "Velha", nicho: "estetica" });
    const nova = await criarClinica(db, null, { nome: "Nova", nicho: "estetica" });
    await expect(apagarDeVez(db, null, velha, f.deps)).rejects.toThrow(/lixeira/);
    await mandarParaLixeira(db, null, velha, "Velha");
    await mandarParaLixeira(db, null, nova, "Nova");
    await db.update(clinicas).set({ apagarEm: new Date(Date.now() - 1000) }).where(eq(clinicas.id, velha));

    expect(await limparLixeira(db, new Date(), f.deps)).toBe(1);
    expect(await linha(velha)).toBeUndefined();
    expect(await linha(nova)).toBeDefined();
  });

  it("não apaga de vez se a desmontagem lá fora falhou", async () => {
    const f = depsFalsas();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await montarClinica(db, null, id, "criar", { deps: f.deps });
    await mandarParaLixeira(db, null, id, "Bella");
    f.falhar.add("apagarFluxo");
    await expect(apagarDeVez(db, null, id, f.deps)).rejects.toThrow(/desmontar/);
    expect(await linha(id)).toBeDefined();
  });
});
