import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { auditoria } from "@/db/schema";
import {
  apagarClinica,
  filtrarClinicas,
  atualizarClinica,
  criarClinica,
  gerarSlug,
  listarClinicas,
  obterClinica,
} from "./clinicas";

describe("gerarSlug", () => {
  it("tira acento, espaço e maiúscula", () => {
    expect(gerarSlug("Clínica São José", [])).toBe("clinica-sao-jose");
  });
  it("evita repetido com -2, -3…", () => {
    expect(gerarSlug("Clínica São José", ["clinica-sao-jose"])).toBe("clinica-sao-jose-2");
    expect(gerarSlug("Clínica São José", ["clinica-sao-jose", "clinica-sao-jose-2"])).toBe(
      "clinica-sao-jose-3",
    );
  });
  it("símbolos viram hífen único e nome só de símbolos vira 'clinica'", () => {
    expect(gerarSlug("  Odonto & Cia  (Centro) ", [])).toBe("odonto-cia-centro");
    expect(gerarSlug("!!!", [])).toBe("clinica");
  });
  it("limita o tamanho", () => {
    expect(gerarSlug("a".repeat(100), []).length).toBeLessThanOrEqual(40);
  });
});

describe("clínicas no banco", () => {
  let db: Db;
  beforeEach(async () => {
    db = await criarDbTeste();
  });

  it("criar gera slug, linhas de configuração vazias e auditoria", async () => {
    const id = await criarClinica(db, null, { nome: "Clínica Sorriso", nicho: "odonto" });
    const c = await obterClinica(db, id);
    expect(c?.slug).toBe("clinica-sorriso");
    expect(c?.whatsapp.status).toBe("sem_instancia");
    expect(c?.ia.ligada).toBe(false);
    expect(c?.regras.pausaHumanaMinutos).toBe(120);
    expect(c?.telegram.chatId).toBeNull();
    const a = await db.select().from(auditoria);
    expect(a.map((l) => l.acao)).toEqual(["clinica.criar"]);
  });

  it("duas clínicas com o mesmo nome ganham slugs diferentes", async () => {
    await criarClinica(db, null, { nome: "Clínica Sorriso", nicho: "odonto" });
    const id2 = await criarClinica(db, null, { nome: "Clinica sorriso", nicho: "odonto" });
    expect((await obterClinica(db, id2))?.slug).toBe("clinica-sorriso-2");
  });

  it("lista em ordem alfabética com o resumo de status", async () => {
    await criarClinica(db, null, { nome: "Zeta Fisio", nicho: "fisio" });
    await criarClinica(db, null, { nome: "Alfa Estética", nicho: "estetica" });
    const lista = await listarClinicas(db);
    expect(lista.map((c) => c.nome)).toEqual(["Alfa Estética", "Zeta Fisio"]);
    expect(lista[0]).toMatchObject({ whatsapp: "sem_instancia", telegram: false, ia: false });
  });

  it("obter id inexistente ou inválido → null", async () => {
    expect(await obterClinica(db, "00000000-0000-0000-0000-000000000000")).toBeNull();
    expect(await obterClinica(db, "nao-e-uuid")).toBeNull();
  });

  it("atualizar grava antes e depois na auditoria", async () => {
    const id = await criarClinica(db, null, { nome: "Clínica Sorriso", nicho: "odonto" });
    await atualizarClinica(db, null, id, { nome: "Sorriso Centro", nicho: "odonto", status: "ativa" });
    const c = await obterClinica(db, id);
    expect(c?.nome).toBe("Sorriso Centro");
    expect(c?.slug).toBe("clinica-sorriso"); // slug não muda (é o nome da instância)
    const linhas = await db.select().from(auditoria);
    const at = linhas.find((l) => l.acao === "clinica.atualizar");
    expect(at?.antes).toMatchObject({ nome: "Clínica Sorriso", status: "implantacao" });
    expect(at?.depois).toMatchObject({ nome: "Sorriso Centro", status: "ativa" });
  });

  it("mensalidade em reais vira centavos; valor inválido é recusado", async () => {
    const id = await criarClinica(db, null, { nome: "Clínica Sorriso", nicho: "odonto" });
    const base = { nome: "Clínica Sorriso", nicho: "odonto", status: "ativa" as const };
    await atualizarClinica(db, null, id, { ...base, mensalidadeReais: "1.250,50" });
    expect((await obterClinica(db, id))?.mensalidadeCentavos).toBe(125050);
    await expect(atualizarClinica(db, null, id, { ...base, mensalidadeReais: "abc" })).rejects.toThrow();
  });
});

describe("apagar clínica", () => {
  it("exige o nome certo, apaga tudo dela e mantém lançamentos e CRM sem a ligação", async () => {
    const db = await criarDbTeste();
    const { lancamentos, crmContatos } = await import("@/db/schema");
    const { criarLancamento } = await import("./financeiro");
    const { criarContato, virarClinica } = await import("./crm");
    const contato = await criarContato(db, null, { empresa: "Clínica Bye" });
    const id = await virarClinica(db, null, contato);
    await criarLancamento(db, null, { tipo: "receita", categoria: "mensalidade", descricao: "Mensalidade", valorReais: "100", data: "2026-11-01", clinicaId: id });
    await expect(apagarClinica(db, null, id, "outro nome")).rejects.toThrow(/digite exatamente/);
    await apagarClinica(db, null, id, "  clínica bye ");
    expect(await obterClinica(db, id)).toBeNull();
    const [l] = await db.select().from(lancamentos);
    expect(l.clinicaId).toBeNull();
    const [c] = await db.select().from(crmContatos);
    expect(c.clinicaId).toBeNull();
    const a = await db.select().from(auditoria);
    expect(a.some((x) => x.acao === "clinica.apagar")).toBe(true);
  });
});

describe("filtrarClinicas", () => {
  const base = {
    nicho: "odonto", status: "ativa" as const, whatsapp: "conectado", telegram: false, ia: true,
    foto: null, numeroWhatsapp: null, responsavel: null, telefone: null, mensalidade: 0, criadaEm: new Date("2026-01-01"),
  };
  const lista = [
    { ...base, id: "1", nome: "Clínica São José", responsavel: "Dra. Ana", mensalidade: 50000, criadaEm: new Date("2026-03-01") },
    { ...base, id: "2", nome: "Estética Bella", nicho: "estetica", status: "pausada" as const, ia: false, whatsapp: "sem_instancia", numeroWhatsapp: "5511987650000" },
    { ...base, id: "3", nome: "Fisio Move", nicho: "fisio", whatsapp: "desconectado", telefone: "(19) 3333-4444", mensalidade: 90000, criadaEm: new Date("2026-06-01") },
  ];
  const nomes = (f: Parameters<typeof filtrarClinicas>[1]) =>
    filtrarClinicas(lista as Parameters<typeof filtrarClinicas>[0], f).map((c) => c.id);

  it("busca sem acento e sem maiúscula, por nome, responsável e telefone", () => {
    expect(nomes({ busca: "sao jose" })).toEqual(["1"]);
    expect(nomes({ busca: "ana" })).toEqual(["1"]);
    expect(nomes({ busca: "98765" })).toEqual(["2"]);
    expect(nomes({ busca: "3333-4444" })).toEqual(["3"]);
  });

  it("filtra por situação, área, WhatsApp e IA", () => {
    expect(nomes({ status: "pausada" })).toEqual(["2"]);
    expect(nomes({ nicho: "fisio" })).toEqual(["3"]);
    expect(nomes({ whatsapp: "conectado" })).toEqual(["1"]);
    expect(nomes({ whatsapp: "sem" })).toEqual(["2"]);
    expect(nomes({ ia: "desligada" })).toEqual(["2"]);
  });

  it("ordena por nome, mais novas ou mensalidade", () => {
    expect(nomes({})).toEqual(["1", "2", "3"]);
    expect(nomes({ ordem: "novas" })).toEqual(["3", "1", "2"]);
    expect(nomes({ ordem: "mensalidade" })).toEqual(["3", "1", "2"]);
  });
});
