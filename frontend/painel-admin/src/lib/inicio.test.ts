import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicas, clinicaTelegram, clinicaWhatsapp, contatos, conversas, eventos, mensagens } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { criarClinica } from "./clinicas";
import { alertas, numerosDoDia, progressoImplantacao, ultimasAtividades } from "./inicio";

// 18/11/2026, 15:00 em Brasília
const agora = new Date("2026-11-18T18:00:00Z");
const minAtras = (m: number) => new Date(agora.getTime() - m * 60_000);

let db: Db;
let ativa: string;
let implantacao: string;

beforeEach(async () => {
  db = await criarDbTeste();
  ativa = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
  implantacao = await criarClinica(db, null, { nome: "Sorriso", nicho: "odonto" });
  await db.update(clinicas).set({ status: "ativa" }).where(eq(clinicas.id, ativa));
});

let telefones = 0;
async function conversaComHumano(ultimaDoPaciente: Date, respondeu = false) {
  const telefone = `551199999${String(telefones++).padStart(4, "0")}`;
  const [ct] = await db.insert(contatos).values({ clinicaId: ativa, telefone, nome: "Maria" }).returning();
  const [cv] = await db.insert(conversas).values({ clinicaId: ativa, contatoId: ct.id, transferida: true }).returning();
  await db.insert(mensagens).values({ clinicaId: ativa, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "Quero falar com alguém", criadaEm: ultimaDoPaciente });
  if (respondeu) {
    await db.insert(mensagens).values({ clinicaId: ativa, conversaId: cv.id, direcao: "saida", origem: "humano", texto: "Oi!", criadaEm: agora });
  }
  return cv.id;
}

describe("números do dia", () => {
  it("conta só o que é de hoje (horário de Brasília)", async () => {
    const cv = await conversaComHumano(minAtras(5));
    // ontem às 23:30 em Brasília não conta
    await db.insert(mensagens).values({ clinicaId: ativa, conversaId: cv, direcao: "entrada", origem: "paciente", texto: "ontem", criadaEm: new Date("2026-11-18T02:30:00Z") });
    await db.insert(eventos).values([
      { clinicaId: ativa, tipo: "lead", criadoEm: minAtras(30) },
      { clinicaId: ativa, tipo: "lead", criadoEm: new Date("2026-11-17T12:00:00Z") },
    ]);
    expect(await numerosDoDia(db, agora)).toEqual({ mensagensHoje: 1, mensagensControleHoje: 0, humanosEsperando: 1, clinicasAtivas: 1 });
  });

  it("pedido de humano já respondido não conta; clínica na lixeira não conta", async () => {
    await conversaComHumano(minAtras(5), true);
    expect((await numerosDoDia(db, agora)).humanosEsperando).toBe(0);
    await conversaComHumano(minAtras(5));
    expect((await numerosDoDia(db, agora)).humanosEsperando).toBe(1);
    await db.update(clinicas).set({ excluidaEm: agora }).where(eq(clinicas.id, ativa));
    expect(await numerosDoDia(db, agora)).toMatchObject({ mensagensHoje: 0, humanosEsperando: 0, clinicasAtivas: 0 });
  });

  it("mensagens do Controle contam à parte; banco vazio dá tudo zero", async () => {
    expect(await numerosDoDia(db, agora)).toEqual({ mensagensHoje: 0, mensagensControleHoje: 0, humanosEsperando: 0, clinicasAtivas: 1 });
    const { recursosControle } = await import("@/db/schema");
    const [grupo] = await db.select().from(recursosControle).where(eq(recursosControle.tipo, "grupo_whatsapp"));
    const [ct] = await db.insert(contatos).values({ recursoId: grupo.id, telefone: "1@g.us" }).returning();
    const [cv] = await db.insert(conversas).values({ recursoId: grupo.id, contatoId: ct.id }).returning();
    await db.insert(mensagens).values({ recursoId: grupo.id, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "oi", criadaEm: minAtras(1) });
    expect(await numerosDoDia(db, agora)).toMatchObject({ mensagensHoje: 0, mensagensControleHoje: 1 });
  });
});

describe("Precisa de você", () => {
  it("clínica ativa sem WhatsApp é urgente; em implantação não alerta", async () => {
    const lista = await alertas(db, { agora, acessoProtegido: true });
    expect(lista[0]).toMatchObject({ urgencia: 1, titulo: "WhatsApp de Bella desconectado", href: `/clinicas/${ativa}/whatsapp` });
    expect(lista.some((a) => a.titulo.includes("Sorriso"))).toBe(false);
  });

  it("humano esperando há mais de 10 min aparece primeiro, com link para a conversa", async () => {
    const cv = await conversaComHumano(minAtras(25));
    const lista = await alertas(db, { agora, acessoProtegido: true });
    expect(lista[0]).toMatchObject({ urgencia: 1, titulo: "Maria espera um humano há 25 min", href: `/clinicas/${ativa}/conversas?c=${cv}` });
  });

  it("humano que já respondeu, ou espera curta, não alerta", async () => {
    await conversaComHumano(minAtras(25), true);
    await conversaComHumano(minAtras(3));
    const lista = await alertas(db, { agora, acessoProtegido: true });
    expect(lista.some((a) => a.id.startsWith("humano-"))).toBe(false);
  });

  it("falta de Telegram e de prompt numa clínica ativa vira pendência", async () => {
    const lista = await alertas(db, { agora, acessoProtegido: true });
    expect(lista.find((a) => a.id === `config-${ativa}`)).toMatchObject({ urgencia: 3, titulo: "Bella: falta Telegram e prompt da IA" });
  });

  it("tudo configurado e conectado = nada a fazer", async () => {
    await db.update(clinicaWhatsapp).set({ status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, ativa));
    await db.update(clinicaTelegram).set({ chatId: "-100123" }).where(eq(clinicaTelegram.clinicaId, ativa));
    await db.update(clinicaIa).set({ prompt: "Você é a recepcionista.", ligada: true }).where(eq(clinicaIa.clinicaId, ativa));
    expect(await alertas(db, { agora, acessoProtegido: true })).toEqual([]);
  });

  it("segurança: Cloudflare Access desligada e muitas senhas erradas", async () => {
    for (let i = 0; i < 5; i++) await registrarAuditoria(db, { adminId: null, acao: "login.senha", alvo: "x@y.com", sucesso: false });
    await registrarAuditoria(db, { adminId: null, acao: "whatsapp.conectar", sucesso: false });
    const ids = (await alertas(db, { agora: new Date(), acessoProtegido: false })).map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(["cloudflare-access", "logins-errados", "falhas"]));
    // no PC (não dá para saber): sem alerta de Cloudflare
    const noPc = (await alertas(db, { agora: new Date(), acessoProtegido: null })).map((a) => a.id);
    expect(noPc).not.toContain("cloudflare-access");
  });
});

describe("atividades e implantação", () => {
  it("últimas atividades em frases, sem logins", async () => {
    await registrarAuditoria(db, { adminId: null, acao: "login.senha", sucesso: true });
    await registrarAuditoria(db, { adminId: null, acao: "clinica.atualizar", alvo: ativa, sucesso: true });
    const { criarContato, moverEtapa } = await import("./crm");
    const contato = await criarContato(db, null, { empresa: "Odonto Prime" });
    await moverEtapa(db, null, contato, "proposta");
    const lista = await ultimasAtividades(db);
    expect(lista[0]).toMatchObject({ frase: "moveu Odonto Prime para “Proposta enviada”", tipo: "alterou" });
    expect(lista[2]).toMatchObject({ frase: "alterou os dados da clínica Bella", tipo: "alterou" });
    expect(lista.some((a) => a.frase.includes("senha"))).toBe(false);
  });

  it("progresso mostra os 4 passos de cada clínica", async () => {
    await db.update(clinicaTelegram).set({ chatId: "-100123" }).where(eq(clinicaTelegram.clinicaId, implantacao));
    const sorriso = (await progressoImplantacao(db)).find((c) => c.id === implantacao)!;
    expect(sorriso.passos.map((p) => [p.nome, p.feito])).toEqual([
      ["WhatsApp", false],
      ["Telegram", true],
      ["Prompt", false],
      ["IA ligada", false],
    ]);
  });
});
