import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaWhatsapp, contatos, conversas, eventos, mensagens, preferencias, recursosControle, reservas } from "@/db/schema";
import { criarDbTeste } from "@/db/teste";
import { criarClinica } from "./clinicas";
import { criarGrupoWhatsapp } from "./controle-whatsapp";
import type { Evolution } from "./integracoes/evolution";
import { RESERVAS_PADRAO, criarReserva, diaDe, inicioDoDia, salvarConfigReservas, textoAvisoReserva, type DadosReserva } from "./reservas";
import { mudarNoGrupoDeReservas } from "./reservas-grupo";
import { anotarReserva, ehDoSistema, lerLeituraJson, type LeituraAnotar, type LerAnotacao } from "./reservas-grupo-ia";
import { atenderPedidoPerdido } from "./reservas-novidade-mudar";
import { salvarConfigAvisos } from "./avisos-grupo";

// quarta, 30/12/2026, 14:29 em Brasília
const AGORA = new Date("2026-12-30T17:29:00Z");
const HOJE = "2026-12-30";
let db: Db;
let rocks: string;

beforeEach(async () => {
  db = await criarDbTeste();
  rocks = await criarClinica(db, null, { nome: "Rocks Pizzaria", nicho: "odontologia" });
  await salvarConfigReservas(db, null, rocks, { ...RESERVAS_PADRAO, ligado: true, lugares: 38, maxPorReserva: 8 });
});

const reservar = (nome: string, pessoas: number, dia = HOJE, teste = false) => criarReserva(db, rocks, { inicio: inicioDoDia(dia)!, pessoas, nome, origem: "grupo", forcar: true, teste }, { agora: AGORA });
const ler = (x: Partial<LeituraAnotar>): LerAnotacao => async () => ({ assunto: "alterar", dia: null, pessoas: null, nome: "valmor", telefone: null, obs: "", somar: null, novoDia: null, ...x });
const outro = ler({ assunto: "outro", nome: null });
const manda = (texto: string, l: LerAnotacao, extra: object = {}) => anotarReserva(db, rocks, texto, { agora: AGORA, quem: "1", autor: "Ana", ler: l, ...extra });
const pessoasDe = async (id: string) => (await db.select().from(reservas).where(eq(reservas.id, id)))[0].pessoas;

describe("mudar a reserva pelo grupo (30/12/2026)", () => {
  it("lê o JSON com o total, a diferença e o dia novo", () => {
    expect(lerLeituraJson('{"assunto":"alterar","nome":"Valmor","somar":-2,"novoDia":"2027-01-02"}')).toMatchObject({ assunto: "alterar", somar: -2, novoDia: "2027-01-02", pessoas: null });
    expect(lerLeituraJson('{"assunto":"alterar","somar":"x","novoDia":"amanhã"}')).toMatchObject({ somar: null, novoDia: null });
  });

  it("'para 40' muda na hora, mesmo passando do limite; 'aumenta 5' em seguida não soma de novo", async () => {
    const r = await reservar("Valmor Lima", 35);
    const t = await manda("Aumentar a reserva do valmor para hoje para 40lugares", ler({ dia: HOJE, pessoas: 40 }));
    expect(t).toMatch(/^🟡 ✅ \*Reserva alterada!\*[\s\S]*40 pessoas[\s\S]*Valmor Lima[\s\S]*Antes era: 35 pessoas[\s\S]*limite: 40 de 38/);
    expect(ehDoSistema(t!)).toBe(true);
    expect(await manda("Reserva do valmor aumeta 5 lugares", ler({ somar: 5 }))).toMatch(/já está feita\*: eram 35, agora são \*40 pessoas/);
    expect(await pessoasDe(r.id)).toBe(40);
    const evs = (await db.select().from(eventos).where(eq(eventos.tipo, "reserva"))).map((e) => e.dados as DadosReserva).filter((d) => d.acao === "alterada");
    expect(evs).toHaveLength(1);
    expect(textoAvisoReserva(evs[0], { cliente: "Rocks" })).toMatch(/ALTERADA[\s\S]*35 pessoas[\s\S]*40 pessoas[\s\S]*✏️ Mudada por: \*Ana\*$/);
  });

  it("soma, tira, repete o mesmo total e não deixa ficar sem ninguém", async () => {
    const r = await reservar("Valmor", 10);
    await manda("aumenta 5", ler({ somar: 5 }));
    expect(await pessoasDe(r.id)).toBe(15);
    await manda("tira 2", ler({ somar: -2 }));
    expect(await pessoasDe(r.id)).toBe(13);
    expect(await manda("valmor para 13", ler({ pessoas: 13 }))).toMatch(/já está assim/);
    expect(await manda("tira 20", ler({ somar: -20 }))).toMatch(/não dá para tirar 20/);
    expect(await pessoasDe(r.id)).toBe(13);
  });

  it("troca o dia e recusa dia que já passou", async () => {
    const r = await reservar("Valmor", 4);
    expect(await manda("passa o valmor para sábado", ler({ novoDia: "2027-01-02" }))).toMatch(/alterada[\s\S]*sábado, 02\/01[\s\S]*Antes era: quarta, 30\/12/);
    expect(diaDe((await db.select().from(reservas).where(eq(reservas.id, r.id)))[0].inicio)).toBe("2027-01-02");
    expect(await manda("passa para ontem", ler({ novoDia: "2026-12-29" }))).toMatch(/já passou/);
  });

  it("duas com o mesmo nome: pergunta qual e muda só a escolhida; outra conversa encerra a pergunta", async () => {
    const a = await reservar("João Silva", 4);
    const b = await reservar("João Souza", 6);
    const pede = ler({ nome: "joão", pessoas: 9 });
    expect(await manda("joão para 9", pede)).toMatch(/\*1\* · 🙋 \*João Silva\*[\s\S]*\*2\* · 🙋 \*João Souza\*/);
    expect(await manda("2", outro, { quem: "outra pessoa" })).toBeNull();
    expect(await manda("chegou o gás", outro)).toBeNull();
    expect(await manda("2", outro)).toBeNull();
    await manda("joão para 9", pede);
    expect(await manda("a 2", outro)).toMatch(/alterada[\s\S]*João Souza/);
    expect([await pessoasDe(a.id), await pessoasDe(b.id)]).toEqual([4, 9]);
    await manda("joão para 7", ler({ nome: "joão", pessoas: 7 }));
    expect(await manda("não", outro)).toMatch(/não mudei nada/);
  });

  it("faltou o número, faltou o nome ou nome que não existe: pergunta, nunca adivinha", async () => {
    const r = await reservar("Valmor", 35);
    expect(await manda("aumenta a do valmor", ler({}))).toMatch(/Para \*quantas pessoas\*/);
    expect(await manda("40 lugares", outro)).toMatch(/alterada[\s\S]*40 pessoas/);
    expect(await manda("aumenta 5", ler({ nome: null, somar: 5 }))).toMatch(/de \*quem\*/);
    expect(await manda("walmir para 8 hoje", ler({ nome: "Walmir", dia: HOJE, pessoas: 8 }))).toMatch(/Não achei \*Walmir\*[\s\S]*\*1\* · 🙋 \*Valmor\*/);
    expect(await manda("zé para 8", ler({ nome: "Zé", pessoas: 8 }))).toMatch(/Não achei reserva de \*Zé\*/);
    expect(await pessoasDe(r.id)).toBe(40);
  });

  it("no teste não enxerga a reserva de verdade", async () => {
    const r = await reservar("Valmor", 35);
    expect(await manda("valmor para 40", ler({ pessoas: 40 }), { teste: true })).toMatch(/Não achei/);
    expect(await pessoasDe(r.id)).toBe(35);
  });
});

async function grupo(jid: string, modelo: "reservas" | "anotar") {
  await db.update(clinicaWhatsapp).set({ instancia: "syn-rocks", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, rocks));
  const id = await criarGrupoWhatsapp(db, { criarGrupo: async () => jid } as unknown as Evolution, null, { nome: modelo, origem: rocks, funcao: "avisos", clinicaId: rocks, participantes: "11988887777" });
  if (modelo === "reservas") await salvarConfigAvisos(db, null, id, { tipos: ["reserva"] } as never).catch(() => {});
  const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, id));
  const c = g.config as { avisos?: { tipos?: object } };
  await db.update(recursosControle).set({ config: { ...g.config, modelo, instancia: "syn-rocks", avisos: { ...c.avisos, desde: AGORA.toISOString(), tipos: { ...c.avisos?.tipos, reserva: modelo === "reservas" } } } }).where(eq(recursosControle.id, id));
  return id;
}

describe("no grupo 🍽️ Reservas", () => {
  it("muda por texto livre com resposta curta; conversa comum nem chama a IA; lançar continua fora", async () => {
    const r = await reservar("Valmor", 35);
    const id = await grupo("1@g.us", "reservas");
    const enviar = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    let leu = 0;
    const conta = (l: LerAnotacao): LerAnotacao => (p) => (leu++, l(p));
    const base = { agora: AGORA, quem: "1", autor: "Ana" };
    expect(await mudarNoGrupoDeReservas(db, id, "bom dia pessoal", enviar, { ...base, ler: conta(outro) })).toBe(false);
    expect(leu).toBe(0);
    expect(await mudarNoGrupoDeReservas(db, id, "reserva pra 6 sábado Carla", enviar, { ...base, ler: conta(ler({ assunto: "reserva", nome: "Carla", pessoas: 6, dia: "2027-01-02" })) })).toBe(false);
    expect(await mudarNoGrupoDeReservas(db, id, "Reserva do valmor aumeta 5 lugares", enviar, { ...base, ler: conta(ler({ somar: 5 })) })).toBe(true);
    expect(enviar.mock.calls).toHaveLength(1);
    expect(enviar.mock.calls[0]).toEqual(["syn-rocks", "1@g.us", expect.stringMatching(/^✅ Reserva de \*Valmor\* mudada: era 35 pessoas, agora é 40 pessoas/)]);
    expect(await pessoasDe(r.id)).toBe(40);
    expect(await db.select().from(reservas)).toHaveLength(1);
  });
});

describe("o pedido de 30/12 que ficou sem resposta (uma vez só)", () => {
  const preparar = async () => {
    const r = await reservar("Valmor", 35);
    const recursoId = await grupo("2@g.us", "anotar");
    const [ct] = await db.insert(contatos).values({ recursoId, telefone: "2@g.us" }).returning();
    const [cv] = await db.insert(conversas).values({ recursoId, contatoId: ct.id }).returning();
    for (const [texto, whatsappId] of [["Aumentar a reserva do valmor para hoje para 40lugares", "a"], ["Reserva do valmor aumeta 5 lugares", "b"]])
      await db.insert(mensagens).values({ recursoId, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto, whatsappId, autorNome: "Ana", autorNumero: "1", criadaEm: AGORA });
    return r;
  };
  const l = ler({ dia: HOJE, pessoas: 40 });

  it("atende no mesmo grupo com a novidade, e nunca mais", async () => {
    const r = await preparar();
    const enviar = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    expect(await atenderPedidoPerdido(db, enviar, { agora: AGORA, ler: l })).toBe(true);
    expect(await atenderPedidoPerdido(db, enviar, { agora: AGORA, ler: l })).toBe(true);
    expect(enviar.mock.calls).toHaveLength(1);
    expect(enviar.mock.calls[0]).toEqual(["syn-rocks", "2@g.us", expect.stringMatching(/Reserva alterada[\s\S]*40 pessoas[\s\S]*desenvolvedores da SYN \*acabou de criar/)]);
    expect(await pessoasDe(r.id)).toBe(40);
    expect(await manda("valmor para 41", ler({ pessoas: 41 }))).not.toMatch(/acabou de criar/);
  });

  it("WhatsApp fora do ar: tenta de novo sem somar; no dia seguinte não faz nada", async () => {
    const r = await preparar();
    expect(await atenderPedidoPerdido(db, async () => Promise.reject(new Error("fora")), { agora: AGORA, ler: l })).toBe(false);
    expect((await db.select().from(preferencias)).some((p) => p.chave.startsWith("novidade:"))).toBe(false);
    const enviar = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    expect(await atenderPedidoPerdido(db, enviar, { agora: new Date(AGORA.getTime() + 86_400_000), ler: l })).toBe(true);
    expect(enviar).not.toHaveBeenCalled();
    expect(await atenderPedidoPerdido(db, enviar, { agora: AGORA, ler: l })).toBe(true);
    expect(enviar.mock.calls[0][2]).toMatch(/já está assim[\s\S]*acabou de criar/);
    expect(await pessoasDe(r.id)).toBe(40);
  });
});
