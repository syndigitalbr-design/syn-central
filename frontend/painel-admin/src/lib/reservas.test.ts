import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicaWhatsapp, contatos, conversas, enviosIa, eventos, preferencias, recursosControle, mensagens, reservas } from "@/db/schema";
import { rodarAvisos, salvarConfigAvisos, type DepsAvisos } from "./avisos-grupo";
import { executarReserva } from "./reservas-ferramentas";
import { anotarNoGrupo, comandoDeReserva } from "./reservas-grupo";
import { anotarReserva, ehDoSistema, lerLeituraJson, salvarAnotarPedeTelefone, type LerAnotacao, type LeituraAnotar } from "./reservas-grupo-ia";
import { criarClinica } from "./clinicas";
import { criarGrupoWhatsapp } from "./controle-whatsapp";
import type { Evolution } from "./integracoes/evolution";
import {
  RESERVAS_PADRAO,
  alterarReserva,
  cancelarReserva,
  conferirReserva,
  criarReserva,
  definirLimiteDoDia,
  fecharDia,
  lembreteFoiDesligado,
  lerConfigReservas,
  lugaresDoDia,
  salvarConfigReservas,
  textoDisponibilidade,
  reservasDoDia,
  textoAvisoReserva,
  textoListaDoDia,
  validarConfig,
  type ConfigReservas,
  type DadosReserva,
} from "./reservas";

// sexta, 18/12/2026, 12:00 em Brasília
const AGORA = new Date("2026-12-18T15:00:00Z");
/** "2026-12-19 20:00" em Brasília → Date */
const bra = (dia: string, hora: string) => new Date(`${dia}T${hora}:00-03:00`);
const SAB_20H = bra("2026-12-19", "20:00");

const CFG: ConfigReservas = { ...RESERVAS_PADRAO, ligado: true, lugares: 10, maxPorReserva: 8, lembreteHoras: 3, dias: RESERVAS_PADRAO.dias.map((d, i) => (i === 1 ? null : d)) };

let db: Db;
let rocks: string;
const o = { agora: AGORA };

async function contato(nome: string) {
  const [ct] = await db.insert(contatos).values({ clinicaId: rocks, nome, telefone: `55159${Math.floor(1e7 + Math.random() * 8e7)}` }).returning();
  const [cv] = await db.insert(conversas).values({ clinicaId: rocks, contatoId: ct.id }).returning();
  return { contatoId: ct.id, conversaId: cv.id, telefone: ct.telefone };
}

beforeEach(async () => {
  db = await criarDbTeste();
  rocks = await criarClinica(db, null, { nome: "Rocks Pizzaria", nicho: "odontologia" });
  await salvarConfigReservas(db, null, rocks, CFG);
});

describe("regras da reserva (conferirReserva)", () => {
  const c = (inicio: Date, pessoas: number, ocupados = 0, cfg: ConfigReservas = CFG) => conferirReserva(cfg, inicio, pessoas, ocupados, AGORA);
  it("aceita dia com lugar, sem olhar a hora", () => expect(c(SAB_20H, 4)).toBeNull());
  it("recusa quando lota, dizendo quantos lugares restam", () => {
    expect(c(SAB_20H, 4, 8)).toMatch(/só tem 2 pessoas livres/);
    expect(c(SAB_20H, 1, 10)).toMatch(/lotado/);
  });
  it("recusa dia sem reserva, fechado, passado e hoje depois da hora de encerrar (só a IA; a equipe pode)", () => {
    expect(c(bra("2026-12-21", "20:00"), 2)).toMatch(/segunda/); // segunda desligada
    expect(c(bra("2026-12-19", "23:30"), 2)).toBeNull(); // a hora não importa
    expect(c(SAB_20H, 2, 0, { ...CFG, fechados: ["2026-12-19"] })).toMatch(/fechado/);
    expect(c(bra("2026-12-17", "20:00"), 2)).toMatch(/já passou/);
    // hoje: a casa aceita até as 23:00, com 1 h de antecedência = a IA para as 22:00
    const hoje = (hora: string, equipe = false) => conferirReserva(CFG, bra("2026-12-18", "12:00"), 2, 0, bra("2026-12-18", hora), undefined, equipe);
    expect(hoje("21:59")).toBeNull();
    expect(hoje("22:01")).toMatch(/já encerraram/);
    expect(hoje("22:01", true)).toBeNull();
  });
  it("recusa mais pessoas que o máximo por reserva e reservas desligadas", () => {
    expect(c(SAB_20H, 9)).toMatch(/até 8 pessoas/);
    expect(c(SAB_20H, 2, 0, { ...CFG, ligado: false })).toMatch(/desligadas/);
  });
  it("configuração inválida dá erro em português", () => {
    expect(() => validarConfig({ ...CFG, lugares: 0 })).toThrow(/Lugares/);
    expect(() => validarConfig({ ...CFG, dias: [{ abre: "23:00", fecha: "18:00" }, null, null, null, null, null, null] })).toThrow(/domingo/);
  });
});

describe("reservas no banco", () => {
  it("cria com código de 4 números, registra o aviso e agenda o lembrete", async () => {
    const p = await contato("Ana");
    const r = await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 4, nome: "Ana Souza", obs: "aniversário", origem: "ia", ...p }, o);
    expect(r.codigo).toMatch(/^\d{4}$/);
    const [ev] = await db.select().from(eventos).where(eq(eventos.tipo, "reserva"));
    expect(ev.dados).toMatchObject({ acao: "nova", pessoas: 4, nome: "Ana Souza", codigo: r.codigo });
    const [lem] = await db.select().from(enviosIa).where(eq(enviosIa.id, r.lembreteId!));
    expect(lem.iniciarEm.toISOString()).toBe(bra("2026-12-19", "15:00").toISOString()); // 3 h antes de abrir (18:00)
    expect(lem.texto).toContain("Ana");
    expect(lem.texto).toContain("4 pessoas");
  });

  it("lembrete desligado: reserva nova não agenda e o que já estava na fila não sai (23/12/2026)", async () => {
    expect(RESERVAS_PADRAO.lembreteHoras).toBe(0);
    const p = await contato("Ana");
    const r = await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 4, nome: "Ana", origem: "ia", ...p }, o);
    expect(await lembreteFoiDesligado(db, rocks, r.lembreteId!)).toBe(false);
    await salvarConfigReservas(db, null, rocks, { ...CFG, lembreteHoras: 0 });
    const { rodarCarteiro } = await import("./carteiro-ia");
    await db.update(clinicaIa).set({ modoResposta: "ia" }).where(eq(clinicaIa.clinicaId, rocks));
    await db.update(clinicaWhatsapp).set({ instancia: "syn-rocks", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, rocks));
    const enviarTexto = vi.fn(async () => "x");
    await rodarCarteiro(db, { evo: async () => ({ enviarTexto }) as never, agora: () => new Date(SAB_20H.getTime() - 2 * 3600_000) }, true);
    const [lem] = await db.select().from(enviosIa).where(eq(enviosIa.id, r.lembreteId!));
    expect(lem).toMatchObject({ status: "cancelada", motivo: "o lembrete de reserva foi desligado" });
    expect(enviarTexto).not.toHaveBeenCalled();
    expect((await criarReserva(db, rocks, { inicio: bra("2026-12-26", "20:00"), pessoas: 4, nome: "Ana", origem: "ia", ...p }, o)).lembreteId).toBeNull();
  });

  it("nunca passa da lotação, nem com duas reservas ao mesmo tempo", async () => {
    const [a, b] = await Promise.allSettled([
      criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 6, nome: "A", origem: "painel" }, o),
      criarReserva(db, rocks, { inicio: bra("2026-12-19", "21:00"), pessoas: 6, nome: "B", origem: "painel" }, o),
    ]);
    expect([a.status, b.status].sort()).toEqual(["fulfilled", "rejected"]);
    const l = await db.select().from(reservas);
    expect(l.reduce((t, r) => t + r.pessoas, 0)).toBe(6);
  });

  it("reserva de TESTE não ocupa lugar", async () => {
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 8, nome: "Teste", origem: "ia", teste: true }, o);
    await expect(criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 8, nome: "Real", origem: "painel" }, o)).resolves.toBeTruthy();
  });

  it("a IA repetindo a mesma reserva não cria outra", async () => {
    const p = await contato("Bia");
    const r1 = await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 2, nome: "Bia", origem: "ia", ...p }, o);
    const r2 = await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 2, nome: "Bia", origem: "ia", ...p }, o);
    expect(r2.id).toBe(r1.id);
    expect(await db.select().from(eventos)).toHaveLength(1);
  });

  it("alterar confere a lotação sem contar a própria reserva e troca o lembrete", async () => {
    const p = await contato("Caio");
    const r = await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 8, nome: "Caio", origem: "ia", ...p }, o);
    const nova = await alterarReserva(db, rocks, r.id, { pessoas: 11 }, o).catch((e: Error) => e);
    expect(nova).toBeInstanceOf(Error); // 11 > 10 lugares da noite (o máximo por reserva é só para a IA, 21/12/2026)
    const ok = await alterarReserva(db, rocks, r.id, { inicio: bra("2026-12-20", "21:00") }, o);
    expect(ok.inicio.toISOString()).toBe(bra("2026-12-20", "12:00").toISOString()); // só o dia vale
    const [velho] = await db.select().from(enviosIa).where(eq(enviosIa.id, r.lembreteId!));
    expect(velho.status).toBe("cancelada");
    const evs = await db.select().from(eventos).where(eq(eventos.tipo, "reserva"));
    expect(evs.map((e) => (e.dados as { acao: string }).acao)).toEqual(["nova", "alterada"]);
  });

  it("cancelar libera o lugar, tira o lembrete e registra o aviso", async () => {
    const p = await contato("Duda");
    const r = await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 10 - 2, nome: "Duda", origem: "ia", ...p }, o);
    await cancelarReserva(db, rocks, r.id, "mudou de ideia", o);
    const [lem] = await db.select().from(enviosIa).where(eq(enviosIa.id, r.lembreteId!));
    expect(lem.status).toBe("cancelada");
    await expect(criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 8, nome: "Outro", origem: "painel" }, o)).resolves.toBeTruthy();
  });

  it("disponibilidade e lista do dia para a IA e o grupo", async () => {
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 3, nome: "Eva", telefone: "15999998888", origem: "painel" }, o);
    await fecharDia(db, null, rocks, "2026-12-20", true);
    const l = await textoDisponibilidade(db, rocks, AGORA, 4);
    expect(l[1]).toMatch(/sáb 19\/12.*7 pessoas livres/);
    expect(l[2]).toMatch(/dom 20\/12: fechado/);
    expect(l[3]).toMatch(/seg 21\/12: fechado/);
    const lista = await textoListaDoDia(db, rocks, "2026-12-19");
    expect(lista).toMatch(/🙋 \*Eva\*\n👥 3 pessoas/);
    expect(lista).toMatch(/Total: \*1 reserva\* · \*3 de 10\* pessoas/);
    expect((await lerConfigReservas(db, rocks)).fechados).toEqual(["2026-12-20"]);
  });
});

/** Grupo de avisos da Rocks só com "reserva", ligado há 1 hora. */
async function grupoDeReservas(jid: string) {
  await db.update(clinicaWhatsapp).set({ instancia: "syn-rocks", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, rocks));
  const evo = { criarGrupo: async () => jid } as unknown as Evolution;
  const grupo = await criarGrupoWhatsapp(db, evo, null, { nome: "Reservas Rocks", origem: rocks, funcao: "avisos", clinicaId: rocks, participantes: "11988887777" });
  await salvarConfigAvisos(db, null, grupo, { tipos: ["reserva"], minutosEspera: 30, horaResumo: 19, mostrarMensagem: true });
  const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, grupo));
  const cfg = g.config as { avisos: object };
  await db.update(recursosControle).set({ config: { ...cfg, avisos: { ...cfg.avisos, desde: new Date(AGORA.getTime() - 3600_000).toISOString() } } }).where(eq(recursosControle.id, grupo));
  return grupo;
}
/** Os eventos foram gravados há 1 minuto (o relógio do teste é AGORA). */
const eventosHaUmMinuto = () => db.update(eventos).set({ criadoEm: new Date(AGORA.getTime() - 60_000) });

describe("aviso no grupo de reservas", () => {
  it("nova, alterada e cancelada: um aviso de cada, com código; grupo sem 'reserva' não recebe", async () => {
    await grupoDeReservas("120363777@g.us");

    const p = await contato("Fábio");
    const r = await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 4, nome: "Fábio Lima", obs: "cadeirinha", origem: "ia", ...p }, o);
    await alterarReserva(db, rocks, r.id, { pessoas: 5 }, o);
    await cancelarReserva(db, rocks, r.id, "chuva", o);
    await eventosHaUmMinuto();

    const enviar = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    const deps: DepsAvisos = { enviar, n8n: null, agora: () => AGORA };
    await rodarAvisos(db, deps);
    await rodarAvisos(db, deps);
    const textos = enviar.mock.calls.map((c) => c[2]);
    expect(textos).toHaveLength(3);
    expect(textos[0]).toMatch(/Nova reserva de mesa.*Rocks Pizzaria/);
    expect(textos[0]).toMatch(/sábado, 19\/12/);
    // 21/12/2026: sem código (é interno), "feita pela IA da SYN"
    expect(textos[0]).not.toContain(r.codigo);
    expect(textos[0]).toContain("Feita pela IA da SYN");
    expect(textos[0]).toContain("cadeirinha");
    expect(textos[1]).toMatch(/ALTERADA[\s\S]*Antes era: sábado, 19\/12, 4 pessoas[\s\S]*5 pessoas/);
    expect(textos[2]).toMatch(/🔴[\s\S]*CANCELADA[\s\S]*Mesa liberada[\s\S]*Motivo: chuva/);
  });

  it("se o WhatsApp falhar, tenta de novo na próxima rodada (e só manda uma vez)", async () => {
    await grupoDeReservas("120363778@g.us");
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 2, nome: "Gil", origem: "painel" }, o);
    await eventosHaUmMinuto();
    let falhar = true;
    const enviar = vi.fn(async () => {
      if (falhar) throw new Error("WhatsApp fora do ar");
      return "ok";
    });
    const deps: DepsAvisos = { enviar, n8n: null, agora: () => AGORA };
    await rodarAvisos(db, deps);
    falhar = false;
    await rodarAvisos(db, deps);
    await rodarAvisos(db, deps);
    expect(enviar).toHaveBeenCalledTimes(2);
  });
});

describe("a IA reservando (ferramentas)", () => {
  it("reserva de verdade, avisa lotado sem gravar, muda e cancela a reserva da própria pessoa", async () => {
    const { ferramentasDeReserva } = await import("./reservas-ferramentas");
    const p = await contato("Hugo");
    const f = (await ferramentasDeReserva(db, rocks, { contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, agora: AGORA }))!;
    expect(f.lista.map((x) => x.name)).toEqual(["ver_reservas_livres", "reservar_mesa", "alterar_reserva", "cancelar_reserva"]);

    const ok = await f.executar("reservar_mesa", { dia: "2026-12-19", pessoas: 4, nome: "Hugo Reis", obs: "" });
    expect(ok).toMatchObject({ ok: true, acao: "reservou" });
    expect(ok.texto).toMatch(/RESERVADO de verdade: sáb 19\/12, mesa para 4 pessoas, em nome de Hugo Reis\. Agora confirme para a pessoa\.$/);
    // 21/12/2026: o código é só da equipe; a IA nem vê, para não repassar ao cliente
    const [gravada] = await db.select().from(reservas);
    expect(ok.texto).not.toContain(gravada.codigo);
    expect(JSON.stringify(f.lista)).not.toMatch(/c[óo]digo/i);
    const { BLOCO_RESERVAS_FERRAMENTAS } = await import("./reservas-ferramentas");
    expect(BLOCO_RESERVAS_FERRAMENTAS).toContain("NÃO tem código para a pessoa");

    // 23/12/2026: restam 6 e pediram 7 = vai para o responsável; nada é gravado
    const poucos = await f.executar("reservar_mesa", { dia: "2026-12-19", pessoas: 7, nome: "Hugo" });
    expect(poucos.acao).toBe("passou_responsavel");
    expect(await db.select().from(reservas)).toHaveLength(1);
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 6, nome: "Encheu", origem: "painel" }, o);

    const lotado = await f.executar("reservar_mesa", { dia: "2026-12-19", pessoas: 7, nome: "Hugo" });
    // 23/12/2026: no limite = resposta pronta, sem chamar ninguém; nada é gravado
    expect(lotado).toMatchObject({ ok: true });
    expect(lotado.acao).toBeUndefined();
    expect(lotado.texto).toMatch(/^LIMITE DO DIA ATINGIDO\. NADA foi reservado[\s\S]*"Infelizmente já atingimos o limite de reservas para sábado, 19\/12 e não estamos pegando mais\. Se você chegar próximo do horário de abertura, talvez tenha lugar livre\. 😊"/);
    expect(await db.select().from(reservas)).toHaveLength(2);
    await db.delete(reservas).where(eq(reservas.nome, "Encheu"));

    const mudou = await f.executar("alterar_reserva", { pessoas: 6 });
    expect(mudou).toMatchObject({ ok: true, acao: "alterou_reserva" });
    const cancelou = await f.executar("cancelar_reserva", { motivo: "viagem" });
    expect(cancelou).toMatchObject({ ok: true, acao: "cancelou_reserva" });
    const [r] = await db.select().from(reservas);
    expect(r).toMatchObject({ pessoas: 6, status: "cancelada", motivo: "viagem", telefone: p.telefone });
  });

  it("na conversa de teste grava como TESTE, sem repetir, e não mexe na reserva de outra pessoa", async () => {
    const { ferramentasDeReserva } = await import("./reservas-ferramentas");
    const outro = await contato("Real");
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 2, nome: "Real", origem: "ia", ...outro }, o);
    const f = (await ferramentasDeReserva(db, rocks, { simulacao: true, contatoId: null, conversaId: null, telefone: "", agora: AGORA }))!;
    await f.executar("reservar_mesa", { dia: "2026-12-19", pessoas: 8, nome: "Teste" });
    const de_novo = await f.executar("reservar_mesa", { dia: "2026-12-19", pessoas: 8, nome: "Teste" });
    expect(de_novo.texto).toMatch(/TESTE/);
    const testes = (await db.select().from(reservas)).filter((x) => x.teste);
    expect(testes).toHaveLength(1);
    await f.executar("cancelar_reserva", { motivo: "fim do teste" });
    const l = await db.select().from(reservas);
    expect(l.find((x) => !x.teste)?.status).toBe("confirmada");
    expect(l.find((x) => x.teste)?.status).toBe("cancelada");
  });

  it("teste da aba Reservas: funciona desligado, o grupo simulado recebe o aviso e nunca toca no que é de verdade", async () => {
    const { ferramentasDeReserva } = await import("./reservas-ferramentas");
    const { escreverNoGrupoSimulado, lerGrupoSimulado, recomecarTesteReservas } = await import("./reservas-teste");
    const real = await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 2, nome: "Real", origem: "painel" }, o);
    await salvarConfigReservas(db, null, rocks, { ...CFG, ligado: false });
    await recomecarTesteReservas(db, rocks, new Date(Date.now() - 60_000));
    const teste = { contatoId: null, conversaId: null, telefone: "", agora: AGORA };
    expect(await ferramentasDeReserva(db, rocks, { ...teste, simulacao: true })).toBeNull();
    const f = (await ferramentasDeReserva(db, rocks, { ...teste, simulacao: "sempre" }))!;
    expect(await f.executar("reservar_mesa", { dia: "2026-12-19", pessoas: 4, nome: "Ana" })).toMatchObject({ ok: true });
    const textos = async () => (await lerGrupoSimulado(db, rocks)).map((x) => x.texto);
    expect(await textos()).toEqual([expect.stringMatching(/TESTE[\s\S]*Nova reserva[\s\S]*Ana/)]);
    for (const msg of ["19/12", "fechar 19/12", `cancelar ${real.codigo}`]) await escreverNoGrupoSimulado(db, rocks, msg, "Matheus", AGORA);
    const t = (await textos()).join("\n---\n");
    expect(t).toMatch(/Reservas de sábado, 19\/12[\s\S]*\*Ana\*/);
    expect(t).not.toContain("*Real*");
    expect(t).toContain("nada mudou de verdade");
    expect(t).toContain(`Não achei reserva de teste com o código ${real.codigo}`);
    expect((await lerConfigReservas(db, rocks)).fechados).toEqual([]);
    await recomecarTesteReservas(db, rocks);
    expect(await textos()).toEqual([]);
    expect((await db.select().from(reservas)).map((r) => [r.nome, r.status]).sort()).toEqual([
      ["Ana", "cancelada"],
      ["Real", "confirmada"],
    ]);
  });

  it("modo Só teste: reserva no teste e avisa o grupo, mas cliente de verdade não reserva", async () => {
    const { ferramentasDeReserva } = await import("./reservas-ferramentas");
    const { montarSistema } = await import("./ia-contexto");
    await salvarConfigReservas(db, null, rocks, { ...CFG, ligado: false, soTeste: true });
    const p = await contato("Real");
    expect(await ferramentasDeReserva(db, rocks, { ...p, agora: AGORA })).toBeNull();
    expect([await montarSistema(db, rocks, "Oi", AGORA)].flat().join()).not.toContain("ver_reservas_livres");
    expect([await montarSistema(db, rocks, "Oi", AGORA, true)].flat().join()).toContain("ver_reservas_livres");
    await expect(criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 2, nome: "Real", origem: "painel" }, o)).rejects.toThrow(/desligadas/);
    const f = (await ferramentasDeReserva(db, rocks, { simulacao: true, contatoId: null, conversaId: null, telefone: "", agora: AGORA }))!;
    expect(await f.executar("reservar_mesa", { dia: "2026-12-19", pessoas: 4, nome: "Teste" })).toMatchObject({ ok: true, acao: "reservou" });
    expect(await f.executar("alterar_reserva", { pessoas: 5 })).toMatchObject({ ok: true });
    expect((await db.select().from(reservas)).map((r) => [r.teste, r.pessoas])).toEqual([[true, 5]]);
  });

  it("trocar Agenda por Reservas: some a cobrança do Google, a IA para de marcar horários e dá para voltar", async () => {
    const { trocarAgendaPorReservas } = await import("./reservas");
    const { pendenciasDoCliente } = await import("./pendencias-cliente");
    const { clinicaIa } = await import("@/db/schema");
    await db.update(clinicaIa).set({ agendaLigada: true }).where(eq(clinicaIa.clinicaId, rocks));
    await trocarAgendaPorReservas(db, null, rocks, true);
    expect((await pendenciasDoCliente(db, rocks)).map((x) => x.aba)).not.toContain("agenda");
    expect((await db.select({ l: clinicaIa.agendaLigada }).from(clinicaIa).where(eq(clinicaIa.clinicaId, rocks)))[0].l).toBe(false);
    expect((await lerConfigReservas(db, rocks)).lugares).toBe(10);
    await trocarAgendaPorReservas(db, null, rocks, false);
    expect((await pendenciasDoCliente(db, rocks)).map((x) => x.aba)).toContain("agenda");
  });

  it("reservas desligadas: a IA não recebe as ferramentas", async () => {
    const { ferramentasDeReserva } = await import("./reservas-ferramentas");
    await salvarConfigReservas(db, null, rocks, { ...CFG, ligado: false });
    expect(await ferramentasDeReserva(db, rocks, { contatoId: null, conversaId: null, telefone: "", agora: AGORA })).toBeNull();
  });
});

describe("a IA sabe o que a pessoa já reservou (21/12/2026)", () => {
  it("duas reservas da mesma pessoa: as duas aparecem para a IA, sem código, e dá para mudar ou cancelar uma só", async () => {
    const { blocoReservasDaPessoa, ferramentasDeReserva } = await import("./reservas-ferramentas");
    const p = await contato("Matheus");
    const ctx = { contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, agora: AGORA };
    expect(await blocoReservasDaPessoa(db, rocks, ctx)).toMatch(/Reservas desta pessoa agora[\s\S]*- nenhuma/);
    const f = (await ferramentasDeReserva(db, rocks, ctx))!;
    expect(await f.executar("reservar_mesa", { dia: "2026-12-19", pessoas: 1, nome: "Matheus" })).toMatchObject({ ok: true });
    // "mais uma mesa para 2 no nome do João": é outra reserva, a primeira continua
    expect(await f.executar("reservar_mesa", { dia: "2026-12-19", pessoas: 2, nome: "João" })).toMatchObject({ ok: true });
    const bloco = await blocoReservasDaPessoa(db, rocks, ctx);
    expect(bloco).toContain("sáb 19/12, mesa para 1 pessoa, em nome de Matheus");
    expect(bloco).toContain("sáb 19/12, mesa para 2 pessoas, em nome de João");
    const codigos = (await db.select().from(reservas)).map((r) => r.codigo);
    for (const c of codigos) expect(bloco).not.toContain(c);
    // sem dizer qual, com duas no dia: não mexe em nenhuma
    for (const [acao, x] of [["alterar_reserva", { pessoas: 3 }], ["cancelar_reserva", { reserva: "2026-12-19", motivo: "desistiu" }]] as const) {
      const r = await f.executar(acao, x);
      expect(r.ok).toBe(false);
      expect(r.texto).toMatch(/mais de uma reserva: .*Matheus.*João/);
    }
    // muda só a do João (escolhida pelo dia e pelo nome)
    expect(await f.executar("alterar_reserva", { reserva: "2026-12-19", nome: "joao", pessoas: 3 })).toMatchObject({ ok: true, acao: "alterou_reserva" });
    const depois = await db.select().from(reservas);
    expect(depois.find((r) => r.nome === "João")?.pessoas).toBe(3);
    expect(depois.find((r) => r.nome === "Matheus")?.pessoas).toBe(1);
    // cancela só a do Matheus
    expect(await f.executar("cancelar_reserva", { reserva: "2026-12-19", nome: "Matheus", motivo: "desistiu" })).toMatchObject({ ok: true });
    const fim = await db.select().from(reservas);
    expect(fim.find((r) => r.nome === "Matheus")?.status).toBe("cancelada");
    expect(fim.find((r) => r.nome === "João")?.status).toBe("confirmada");
    const { BLOCO_RESERVAS_FERRAMENTAS } = await import("./reservas-ferramentas");
    expect(BLOCO_RESERVAS_FERRAMENTAS).toMatch(/Nunca reserve um dia diferente sem a pessoa dizer sim/);
  });
});

describe("comandos no grupo de reservas", () => {
  it("entende hoje, amanhã, datas e dias da semana", async () => {
    const { lerDia } = await import("./reservas-grupo");
    expect(lerDia("hoje", "2026-12-18")).toBe("2026-12-18");
    expect(lerDia("Amanhã", "2026-12-18")).toBe("2026-12-19");
    expect(lerDia("20/12", "2026-12-18")).toBe("2026-12-20");
    expect(lerDia("05/01", "2026-12-18")).toBe("2027-01-05");
    expect(lerDia("sexta", "2026-12-18")).toBe("2026-12-18");
    expect(lerDia("segunda-feira", "2026-12-18")).toBe("2026-12-21");
    expect(lerDia("31/02", "2026-12-18")).toBeNull();
    expect(lerDia("bom dia", "2026-12-18")).toBeNull();
  });

  it("lista, cancela pelo código, fecha o dia e ignora conversa normal", async () => {
    const { comandoDeReserva } = await import("./reservas-grupo");
    const grupo = await grupoDeReservas("120363779@g.us");
    const r = await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 3, nome: "Iara", origem: "painel" }, o);
    const enviar = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    const ultimo = () => enviar.mock.calls.at(-1)?.[2] ?? "";

    expect(await comandoDeReserva(db, grupo, "Amanhã", enviar, AGORA)).toBe(true);
    expect(ultimo()).toMatch(/Reservas de sábado, 19\/12[\s\S]*\*1\* · 🙋 \*Iara\*\n👥 3 pessoas/);
    expect(await comandoDeReserva(db, grupo, `cancelar ${r.codigo}`, enviar, AGORA)).toBe(true);
    expect(ultimo()).toMatch(/Reserva cancelada/);
    expect((await db.select().from(reservas))[0].status).toBe("cancelada");
    expect(await comandoDeReserva(db, grupo, "fechar domingo", enviar, AGORA)).toBe(true);
    expect((await lerConfigReservas(db, rocks)).fechados).toEqual(["2026-12-20"]);
    const antes = enviar.mock.calls.length;
    expect(await comandoDeReserva(db, grupo, "alguém viu a chave do freezer?", enviar, AGORA)).toBe(false);
    expect(enviar.mock.calls.length).toBe(antes);
  });
});

describe("mesa grande (acima do que a IA reserva sozinha)", () => {
  it("a IA não reserva: avisa o responsável no grupo de avisos com os dados; a equipe reserva pelo painel", async () => {
    const grupo = await grupoDeReservas("120363779@g.us");
    await salvarConfigAvisos(db, null, grupo, { tipos: ["pediu_humano"], minutosEspera: 30, horaResumo: 19, mostrarMensagem: true });
    const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, grupo));
    const cfgG = g.config as { avisos: object };
    await db.update(recursosControle).set({ config: { ...cfgG, avisos: { ...cfgG.avisos, desde: new Date(AGORA.getTime() - 3600_000).toISOString() } } }).where(eq(recursosControle.id, grupo));

    const p = await contato("Denilson");
    const ctx = { clinicaId: rocks, contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, agora: AGORA };
    const r = await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-19", pessoas: 9, nome: "Denilson", obs: "aniversário" });
    expect(r).toMatchObject({ ok: true, acao: "passou_responsavel" });
    expect(r.texto).toMatch(/NÃO RESERVADO, PASSADO AO RESPONSÁVEL/);
    expect(await db.select().from(reservas)).toHaveLength(0);
    // pedir de novo na mesma conversa não manda outro aviso
    await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-19", pessoas: 9, nome: "Denilson" });
    expect(await db.select().from(eventos).where(eq(eventos.tipo, "transferencia"))).toHaveLength(1);

    await eventosHaUmMinuto();
    const enviar = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    await rodarAvisos(db, { enviar, n8n: null, agora: () => AGORA });
    const textos = enviar.mock.calls.map((c) => c[2]);
    expect(textos).toHaveLength(1);
    expect(textos[0]).toMatch(/MESA GRANDE[\s\S]*sáb(ado)? 19\/12[\s\S]*9 pessoas[\s\S]*Denilson[\s\S]*aniversário[\s\S]*NÃO reservou/);

    // até o limite a IA reserva normal; a equipe reserva acima do limite pelo painel
    expect((await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-19", pessoas: 8, nome: "Ana" })).acao).toBe("reservou");
    await expect(criarReserva(db, rocks, { inicio: bra("2026-12-26", "20:00"), pessoas: 9, nome: "Denilson", origem: "painel" }, o)).resolves.toMatchObject({ pessoas: 9 });
  });

  it("na conversa de teste não avisa o grupo de verdade", async () => {
    const r = await executarReserva(db, { clinicaId: rocks, contatoId: null, conversaId: null, telefone: "", agora: AGORA, simulacao: true }, "reservar_mesa", { dia: "2026-12-19", pessoas: 9, nome: "Teste" });
    expect(r.texto).toMatch(/PASSADO AO RESPONSÁVEL \(TESTE\)/);
    expect(await db.select().from(eventos)).toHaveLength(0);
  });
});

describe("limite de pessoas por dia (22/12/2026)", () => {
  const ligarAvisos = async (id: string, tipos: string[]) => {
    await salvarConfigAvisos(db, null, id, { tipos, minutosEspera: 30, horaResumo: 19, mostrarMensagem: true });
    const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, id));
    const c = g.config as { avisos: object };
    await db.update(recursosControle).set({ config: { ...c, avisos: { ...c.avisos, desde: new Date(AGORA.getTime() - 3600_000).toISOString() } } }).where(eq(recursosControle.id, id));
  };
  const avisos = async () => {
    await eventosHaUmMinuto();
    const enviar = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    await rodarAvisos(db, { enviar, n8n: null, agora: () => AGORA });
    return enviar.mock.calls;
  };

  it("a data vence o dia da semana, que vence o padrão; limite inválido dá erro em português", () => {
    const cfg = validarConfig({ ...CFG, lugares: 60, lugaresSemana: [null, null, null, 70, 80, null, null], lugaresData: { "2026-12-23": 90 } });
    expect(["2026-12-22", "2026-12-23", "2026-12-30", "2026-12-24"].map((d) => lugaresDoDia(cfg, d))).toEqual([60, 90, 70, 80]);
    expect(() => validarConfig({ ...CFG, lugaresSemana: [0, null, null, null, null, null, null] })).toThrow(/domingo/);
    expect(() => validarConfig({ ...CFG, lugaresData: { "2026-12-23": -1 } })).toThrow(/Limite do dia/);
  });

  it("configuração antiga, sem os campos novos, continua valendo", async () => {
    const { lugaresSemana: _s, lugaresData: _d, ...antiga } = CFG;
    await db.update(preferencias).set({ valor: antiga }).where(eq(preferencias.chave, `reservas:${rocks}`));
    expect(lugaresDoDia(await lerConfigReservas(db, rocks), "2026-12-19")).toBe(10);
  });

  it("a reserva, a lista da IA e a do grupo usam o limite do dia; apagar volta ao normal", async () => {
    await salvarConfigReservas(db, null, rocks, { ...CFG, lugaresSemana: [null, null, null, null, null, null, 6] });
    await expect(criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 7, nome: "Ana", origem: "painel" }, o)).rejects.toThrow(/só tem 6 pessoas livres/);
    await definirLimiteDoDia(db, null, rocks, "2026-12-19", 7);
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 7, nome: "Ana", origem: "painel" }, o);
    expect((await textoDisponibilidade(db, rocks, AGORA, 1, "2026-12-19"))[0]).toMatch(/LOTADO/);
    expect(await textoListaDoDia(db, rocks, "2026-12-19")).toMatch(/de 7\* pessoas/);
    await definirLimiteDoDia(db, null, rocks, "2026-12-19", null);
    expect(lugaresDoDia(await lerConfigReservas(db, rocks), "2026-12-19")).toBe(6);
  });

  it("dia no limite: a IA não reserva, não chama ninguém e nenhum grupo recebe aviso (nem com grupo grande)", async () => {
    await ligarAvisos(await grupoDeReservas("120363780@g.us"), ["pediu_humano", "reserva"]);
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 10, nome: "Ana", origem: "painel", semAviso: true }, o);
    const p = await contato("Bruna");
    const ctx = { clinicaId: rocks, contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, agora: AGORA };
    for (const pessoas of [2, 9]) {
      const r = await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-19", pessoas, nome: "Bruna" });
      expect(r.acao).toBeUndefined();
      expect(r.texto).toMatch(/LIMITE DO DIA ATINGIDO[\s\S]*Infelizmente já atingimos o limite de reservas para sábado, 19\/12/);
    }
    expect(await db.select().from(reservas)).toHaveLength(1);
    expect(await db.select().from(eventos)).toHaveLength(0);
    expect(await avisos()).toHaveLength(0);
    const { BLOCO_RESERVAS_FERRAMENTAS } = await import("./reservas-ferramentas");
    expect(BLOCO_RESERVAS_FERRAMENTAS).toMatch(/13\. Dia LOTADO[^\n]*não passe para humano[^\n]*talvez tenha lugar livre[^\n]*Nunca garanta/);
  });

  it("mudar para um dia no limite: não chama ninguém e a reserva antiga fica igual", async () => {
    const p = await contato("Caio");
    const ctx = { clinicaId: rocks, contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, agora: AGORA };
    await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-20", pessoas: 4, nome: "Caio" });
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 10, nome: "Ana", origem: "painel" }, o);
    const r = await executarReserva(db, ctx, "alterar_reserva", { novo_dia: "2026-12-19" });
    expect(r.acao).toBeUndefined();
    expect(r.texto).toMatch(/LIMITE DO DIA ATINGIDO[\s\S]*continua valendo: dom 20\/12/);
    expect((await reservasDoDia(db, rocks, "2026-12-20")).map((r) => r.nome)).toEqual(["Caio"]);
    expect((await db.select().from(eventos)).filter((e) => e.tipo === "transferencia")).toHaveLength(0);
  });

  it("sobram 2 lugares e pediram 6: vai para o responsável marcando com @; dia cheio não (23/12/2026)", async () => {
    const id = await grupoDeReservas("120363783@g.us");
    await ligarAvisos(id, ["reserva", "pediu_humano"]);
    await salvarConfigAvisos(db, null, id, { tipos: ["reserva", "pediu_humano"], minutosEspera: 30, horaResumo: 19, mostrarMensagem: true, marcar: "Davi, +55 15 99999-0001" });
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 8, nome: "Ana", origem: "painel", semAviso: true }, o);
    const p = await contato("Bruna");
    const ctx = { clinicaId: rocks, contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, agora: AGORA };
    // já esperava a equipe por outro assunto: este pedido não pode sumir
    await db.insert(eventos).values({ clinicaId: rocks, conversaId: p.conversaId, tipo: "transferencia", dados: { motivo: "quer tocar na pizzaria", origem: "ia" }, criadoEm: new Date(AGORA.getTime() - 600_000) });
    for (let i = 0; i < 2; i++) {
      const r = await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-19", pessoas: 6, nome: "Bruna" });
      expect(r.acao).toBe("passou_responsavel");
      expect(r.texto).toMatch(/NÃO RESERVADO[\s\S]*não diga quantos restam/);
    }
    // e a mudança de uma reserva que ela já tem: a antiga continua valendo
    await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-20", pessoas: 4, nome: "Bruna" });
    const m = await executarReserva(db, ctx, "alterar_reserva", { novo_dia: "2026-12-19" });
    expect(m.acao).toBe("passou_responsavel");
    expect(m.texto).toMatch(/continua valendo: dom 20\/12/);
    // cancelar pelo WhatsApp também marca; reserva nova não
    await executarReserva(db, ctx, "cancelar_reserva", { motivo: "viagem" });

    await eventosHaUmMinuto();
    const enviar = vi.fn(async (_i: string, _p: string, _t: string, _m?: string[]) => "ok");
    // no grupo o Davi aparece com o código interno do WhatsApp e o número ao lado, sem o 9
    await rodarAvisos(db, { enviar, pessoas: async () => [{ id: "99887766@lid", telefone: "551599990001" }], n8n: null, agora: () => AGORA });
    const de = (re: RegExp) => enviar.mock.calls.filter((c) => re.test(c[2]));
    expect(de(/SEM LUGAR SUFICIENTE/)).toHaveLength(2);
    for (const c of [...de(/SEM LUGAR SUFICIENTE/), ...de(/quer tocar na pizzaria/), ...de(/RESERVA CANCELADA/)]) {
      expect(c[2]).toMatch(/\n\n👀 Davi @99887766$/);
      expect(c[3]).toEqual(["99887766@lid"]);
    }
    expect(de(/quer tocar na pizzaria/)).toHaveLength(1);
    expect(de(/RESERVA CANCELADA/)).toHaveLength(1);
    expect(de(/restam \*2 lugares\*/)).toHaveLength(2);
    expect(de(/Nova reserva/)).toHaveLength(1);
    expect(de(/Nova reserva/)[0][2]).not.toContain("@");
  });

  it("mesa grande com lugar no dia: sem grupo de avisos vai para o de Reservas; com ele, só para o de avisos", async () => {
    await ligarAvisos(await grupoDeReservas("120363781@g.us"), ["reserva"]);
    const pedir = async (nome: string) => {
      const p = await contato(nome);
      await executarReserva(db, { clinicaId: rocks, contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, agora: AGORA }, "reservar_mesa", { dia: "2026-12-19", pessoas: 9, nome });
    };
    await pedir("Denis");
    const l = await avisos();
    expect(l.map((c) => c[1])).toEqual(["120363781@g.us"]);
    expect(l[0][2]).toMatch(/MESA GRANDE/);
    await db.update(recursosControle).set({ nome: "Reservas 1", slug: "reservas-1" }).where(eq(recursosControle.whatsappGrupoId, "120363781@g.us"));
    await ligarAvisos(await grupoDeReservas("120363782@g.us"), ["pediu_humano"]);
    await pedir("Eva");
    expect((await avisos()).filter((c) => c[2].includes("Eva")).map((c) => c[1])).toEqual(["120363782@g.us"]);
  });
});

describe("grupo ✍️ Anotar reservas", () => {
  const leitura = (p: Partial<LeituraAnotar>): LerAnotacao => async () => ({ assunto: "reserva", dia: "2026-12-19", pessoas: 6, nome: "Carla", telefone: null, obs: "aniversário", ...p });
  const base = { agora: AGORA, quem: "5515988887777", autor: "Flávio" };

  it("lê o JSON da IA com cuidado", () => {
    expect(lerLeituraJson('ok {"assunto": "reserva", "dia": "2026-12-19", "hora": "8h", "pessoas": "6", "nome": "Carla", "telefone": "(15) 99999-0000"}')).toMatchObject({ assunto: "reserva", pessoas: 6, telefone: "15999990000", obs: "" });
    expect(lerLeituraJson('{"assunto": "piada"}')).toMatchObject({ assunto: "outro" });
    expect(lerLeituraJson("não sei")).toBeNull();
  });

  it("completa: lança como da equipe (acima do limite da IA), responde verde e o aviso leva quem anotou", async () => {
    const r = await anotarReserva(db, rocks, "mesa pra 30 sábado 20h, Carla, aniversário", { ...base, ler: leitura({ pessoas: 30 }) });
    expect(r).toMatch(/🟢 ✅ \*Reserva lançada!\*[\s\S]*sábado, 19\/12[\s\S]*30 pessoas[\s\S]*Carla[\s\S]*aniversário[\s\S]*passou do limite: 30 de 10[\s\S]*aviso já foi para o grupo/);
    const [g] = await db.select().from(reservas);
    expect(g).toMatchObject({ origem: "grupo", pessoas: 30, teste: false });
    const [ev] = await db.select().from(eventos).where(eq(eventos.tipo, "reserva"));
    expect(ev.dados).toMatchObject({ acao: "nova", anotadaPor: "Flávio" });
    expect(textoAvisoReserva(ev.dados as DadosReserva, { cliente: "Rocks" })).toMatch(/✍️ Anotada por: \*Flávio\*$/);
    // mandou de novo: não duplica
    expect(await anotarReserva(db, rocks, "mesa pra 30 sábado 20h, Carla", { ...base, ler: leitura({ pessoas: 30 }) })).toMatch(/já estava lançada/);
    expect(await db.select().from(reservas)).toHaveLength(1);
  });

  it("faltou: pergunta o que falta e a próxima mensagem da MESMA pessoa completa", async () => {
    const pendentes: unknown[] = [];
    const ler: LerAnotacao = async (p) => {
      pendentes.push(p.pendente);
      return p.pendente ? { ...p.pendente, assunto: "reserva", nome: "Bia" } : { assunto: "reserva", dia: "2026-12-19", pessoas: 4, nome: null, telefone: null, obs: "" };
    };
    const r1 = await anotarReserva(db, rocks, "reserva sábado pra 4", { ...base, ler });
    expect(r1).toMatch(/✋ \*Flávio\*, a reserva ainda \*não foi lançada\*/);
    expect(r1).toMatch(/✅ Dia: sábado, 19\/12\n✅ Pessoas: 4\n❌ \*Nome: falta\*/);
    expect(await db.select().from(reservas)).toHaveLength(0);
    // outra pessoa escrevendo não pega o pendente do Flávio
    await anotarReserva(db, rocks, "Bia 20h", { ...base, quem: "outra", ler });
    expect(pendentes[1]).toBeNull();
    const r2 = await anotarReserva(db, rocks, "Bia, 20h", { ...base, ler: async (p) => ({ ...p.pendente!, assunto: "reserva", nome: "Bia" }) });
    expect(r2).toMatch(/Reserva lançada[\s\S]*Bia/);
  });

  it("pedir telefone ligado: o telefone vira obrigatório; dia que já passou: pergunta o dia", async () => {
    await salvarAnotarPedeTelefone(db, null, rocks, true);
    expect(await anotarReserva(db, rocks, "mesa 6 sábado 20h Carla", { ...base, ler: leitura({}) })).toMatch(/✅ Nome: Carla\n❌ \*Telefone: falta\*/);
    await salvarAnotarPedeTelefone(db, null, rocks, false);
    expect(await anotarReserva(db, rocks, "mesa 6 dia 10 20h Carla", { ...base, quem: "x", ler: leitura({ dia: "2026-12-10" }) })).toMatch(/❌ \*Dia: falta\* \(10\/12 já passou\)/);
  });

  it("outro assunto: a IA não responde nada; resposta do próprio sistema nunca é lida", async () => {
    let chamou = 0;
    const ler: LerAnotacao = async () => (chamou++, { assunto: "outro", dia: null, pessoas: null, nome: null, telefone: null, obs: "" });
    expect(await anotarReserva(db, rocks, "bom dia pessoal, o forno atrasou", { ...base, ler })).toBeNull();
    expect(await anotarReserva(db, rocks, "🟢 ✅ *Reserva lançada!*", { ...base, ler })).toBeNull();
    expect(chamou).toBe(1);
    // a IA não leu (sem chave, limite, fora do ar): avisa, para ninguém achar que lançou
    expect(await anotarReserva(db, rocks, "mesa pra 6 sábado 20h Carla", { ...base, ler: async () => null })).toMatch(/⚠️ Não consegui ler/);
  });

  const cancela = (x: Partial<LeituraAnotar> = {}): LerAnotacao => async () => ({ assunto: "cancelar", dia: null, pessoas: null, nome: null, telefone: null, obs: "", ...x });
  const conversa: LerAnotacao = async () => ({ assunto: "outro", dia: null, pessoas: null, nome: null, telefone: null, obs: "" });
  const valendo = async () => (await db.select().from(reservas)).filter((r) => r.status !== "cancelada").map((r) => r.nome).sort();
  const manda = (texto: string, ler: LerAnotacao, extra: object = {}) => anotarReserva(db, rocks, texto, { ...base, ler, ...extra });
  const lancar = async () => {
    await manda("a", leitura({ nome: "João Silva" }));
    await manda("b", leitura({ nome: "João Souza" }));
    await manda("c", leitura({ nome: "Carla" }));
    return "2026-12-19";
  };

  it("cancelar sem o dia: pergunta o dia; com o dia, lista TODAS as reservas dele e cancela pelo número", async () => {
    const dia = await lancar();
    expect(await manda("preciso cancelar uma reserva", cancela())).toMatch(/cancelar a reserva\.\n\n❌ Qual é o \*dia\*\?/);
    // a IA leu "sábado" como dado de reserva nova: mesmo assim é a resposta do dia
    const lista = await manda("sábado", async (p) => {
      expect(p.cancelando).toEqual({ nome: null, dia: null });
      return { assunto: "reserva", dia, pessoas: null, nome: null, telefone: null, obs: "" };
    });
    expect(lista).toMatch(/\*1\* · 🙋 \*João Silva\*[\s\S]*\*2\* · 🙋 \*João Souza\*[\s\S]*\*3\* · 🙋 \*Carla\*/);
    expect(await manda("9", conversa)).toMatch(/de \*1\* a \*3\*/);
    expect(await manda("a 2", conversa, { autor: "Ana" })).toMatch(/🔴 \*Reserva cancelada\*[\s\S]*João Souza/);
    expect(await valendo()).toEqual(["Carla", "João Silva"]);
    expect((await db.select().from(reservas)).find((r) => r.status === "cancelada")?.motivo).toBe("cancelada pela equipe no grupo (Ana)");
  });

  it("a conversa do Breno (23/12/2026): 'cancela essa aí' mostra a que acabou de lançar; 'Daniel dia 28' no meio do cancelamento não vira reserva", async () => {
    const dia = "2026-12-28";
    await manda("reserva dia 28 pra 7, Daniel, 19h40", leitura({ dia, pessoas: 7, nome: "Daniel" }));
    expect(await manda("Cancela essa ai", cancela())).toMatch(/é para cancelar esta reserva\?[\s\S]*segunda, 28\/12[\s\S]*Daniel/);
    expect(await manda("não", conversa)).toMatch(/não cancelei nada/);
    // sem dizer qual: pergunta o dia; a resposta com nome e dia, mesmo lida como "reserva", é do cancelamento
    expect(await manda("quero cancelar uma reserva", cancela())).toMatch(/Qual é o \*dia\*/);
    const r = await manda("Daniel dia 28", async (p) => {
      expect(p.conversa?.at(-1)).toMatchObject({ de: "ia", texto: expect.stringContaining("Qual é o *dia*") });
      expect(p.conversa?.at(-2)).toEqual({ de: "pessoa", texto: "quero cancelar uma reserva" });
      return { assunto: "reserva", dia, pessoas: null, nome: "Daniel", telefone: null, obs: "" };
    });
    expect(r).toMatch(/é para cancelar esta reserva\?[\s\S]*Daniel/);
    expect(await manda("isso, pode cancelar essa aí", conversa)).toMatch(/Reserva cancelada/);
    expect(await valendo()).toEqual([]);
  });

  it("no meio do cancelamento: só o nome usa o dia da lista; reserva nova completa é lançada", async () => {
    const dia = await lancar();
    await manda("cancela uma de sábado", cancela({ dia }));
    expect(await manda("a da Carla", async () => ({ assunto: "reserva", dia: null, pessoas: null, nome: "Carla", telefone: null, obs: "" }))).toMatch(/é para cancelar esta reserva\?[\s\S]*Carla/);
    expect(await manda("anota uma nova sábado 19h pra 2, Rui", leitura({ dia, pessoas: 2, nome: "Rui" }))).toMatch(/Reserva lançada/);
    // o cancelamento ficou para trás: um "sim" solto não cancela ninguém
    expect(await manda("sim", conversa)).toBeNull();
    expect(await valendo()).toEqual(["Carla", "João Silva", "João Souza", "Rui"]);
  });

  it("cancelar dia que já passou: lista e cancela; com nome e sem dia, pergunta o dia e lembra do nome", async () => {
    const dia = await lancar();
    const depois = { agora: new Date(Date.parse(`${dia}T12:00:00Z`) + 86_400_000) };
    expect(await manda("cancela a Carla", cancela({ nome: "carla" }), depois)).toMatch(/cancelar a reserva de \*carla\*\.\n\n❌ Qual é o \*dia\*\?/);
    expect(await manda("ontem", cancela({ dia }), depois)).toMatch(/é para cancelar esta reserva\?[\s\S]*Carla/);
    const r = await manda("Sim!", conversa, depois);
    expect(r).toMatch(/Reserva cancelada/);
    expect(r).not.toMatch(/voltou a ficar livre/);
    expect(await valendo()).toEqual(["João Silva", "João Souza"]);
    expect(await manda("cancela tudo de ontem", cancela({ dia, nome: "Maria" }), depois)).toMatch(/Não achei \*Maria\*[\s\S]*\*2\*/);
  });

  it("conversa fiada não cancela: outra pessoa, 'sim' solto depois de outro assunto, 'não' e pedido vencido", async () => {
    const dia = await lancar();
    await manda("cancela a Carla de sábado", cancela({ dia, nome: "Carla" }));
    expect(await manda("sim", conversa, { quem: "outra" })).toBeNull();
    // falou de outra coisa: o "sim" seguinte só pergunta de novo
    expect(await manda("chegou o gás", conversa)).toBeNull();
    expect(await manda("sim", conversa)).toMatch(/é para cancelar esta reserva\?/);
    expect(await valendo()).toHaveLength(3);
    expect(await manda("não", conversa)).toMatch(/não cancelei nada/);
    expect(await manda("sim", conversa)).toBeNull();
    await manda("cancela a Carla de sábado", cancela({ dia, nome: "Carla" }));
    expect(await manda("sim", conversa, { agora: new Date(AGORA.getTime() + 31 * 60_000) })).toBeNull();
    expect(await valendo()).toHaveLength(3);
  });

  it("reservas do dia: lista o dia pedido (sem dia = hoje) e não mexe em nada; um '2' solto depois não cancela", async () => {
    const dia = await lancar();
    const listar = (d: string | null): LerAnotacao => async () => ({ assunto: "listar", dia: d, pessoas: null, nome: null, telefone: null, obs: "" });
    const l = await manda("reservas de sábado", listar(dia));
    expect(l).toMatch(/📋 \*Reservas de sábado, 19\/12\*[\s\S]*\*1\* · 🙋 \*João Silva\*[\s\S]*\*3\* · 🙋 \*Carla\*[\s\S]*Total: \*3 reservas\*/);
    expect(await manda("reservas", listar(null))).toMatch(/Reservas de sexta, 18\/12[\s\S]*Nenhuma reserva/);
    await manda("cancela uma de sábado", cancela({ dia }));
    await manda("reservas de sábado", listar(dia));
    expect(await manda("2", conversa)).toMatch(/é para cancelar esta reserva\?/);
    expect(await valendo()).toHaveLength(3);
  });

  it("como está a reserva da Marieli: acha pelo nome, mostra a situação (até cancelada) e não mexe em nada (26/12/2026)", async () => {
    const de = (nome: string, dia: string | null = null): LerAnotacao => async () => ({ assunto: "listar", dia, pessoas: null, nome, telefone: null, obs: "" });
    const r = await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 4, nome: "Marieli Costa Nunes", obs: "mesa 31", origem: "painel" }, o);
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 2, nome: "Bruno", origem: "painel" }, o);
    // do jeito que escreverem: sem o nome do meio, "Mariélia", minúscula
    for (const n of ["marieli nunes", "Mariélia", "MARIELI"]) {
      const t = await manda(`como ta a reserva da ${n}?`, de(n));
      expect(t).toMatch(/🔎[\s\S]*sábado, 19\/12[\s\S]*4 pessoas[\s\S]*Marieli Costa Nunes[\s\S]*mesa 31[\s\S]*✅ \*Confirmada\*/);
      expect(t).not.toMatch(/Bruno/);
      // a IA nunca lê a própria resposta como mensagem da equipe
      expect(ehDoSistema(t!)).toBe(true);
    }
    expect(await manda("a marieli vem domingo?", de("Marieli", "2026-12-20"))).toMatch(/Em domingo, 20\/12 não tem\. Achei esta/);
    expect(await manda("e a marieli souza?", de("Marieli Souza"))).toMatch(/Não achei \*Marieli Souza\*\. Com nome parecido:[\s\S]*Marieli Costa/);
    expect(await manda("e a Zuleica?", de("Zuleica"))).toMatch(/Não achei reserva de \*Zuleica\*/);
    await cancelarReserva(db, rocks, r.id, "cliente pediu", o);
    expect(await manda("como ta a marieli?", de("Marieli"))).toMatch(/🔴 \*CANCELADA\* \(cliente pediu\)/);
    expect(await valendo()).toHaveLength(1);
  });
  it("cancelar: dia sem reserva avisa; no teste não enxerga as de verdade", async () => {
    const dia = await lancar();
    expect(await manda("cancela a de amanhã", cancela({ dia: "2027-02-10" }))).toMatch(/Não tem nenhuma reserva em/);
    expect(await manda("cancela a de sábado", cancela({ dia }), { teste: true })).toMatch(/Não tem nenhuma reserva em/);
    expect(await valendo()).toHaveLength(3);
  });

  it("no grupo de verdade: só o grupo Anotar lança; a resposta sai nele", async () => {
    await db.update(clinicaWhatsapp).set({ instancia: "syn-rocks", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, rocks));
    const evo = { criarGrupo: async () => "120363781@g.us" } as unknown as Evolution;
    const id = await criarGrupoWhatsapp(db, evo, null, { nome: "Anotar Rocks", origem: rocks, funcao: "avisos", clinicaId: rocks, participantes: "11988887777" });
    const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, id));
    await db.update(recursosControle).set({ config: { ...g.config, modelo: "anotar", instancia: "syn-rocks" } }).where(eq(recursosControle.id, id));
    const enviar = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    expect(await anotarNoGrupo(db, id, "mesa pra 6 sábado 20h Carla", enviar, { agora: AGORA, quem: "1", autor: "Ana", ler: leitura({}) })).toBe(true);
    expect(enviar.mock.calls[0][1]).toBe("120363781@g.us");
    expect(enviar.mock.calls[0][2]).toMatch(/Reserva lançada[\s\S]*Ainda não existe o grupo 🍽️ Reservas/);
    // o grupo 🍽️ Reservas não lança mais por texto livre: só comandos
    const reservasG = await grupoDeReservas("120363782@g.us");
    expect(await comandoDeReserva(db, reservasG, "mesa pra 6 sábado 20h no nome da Carla", enviar, AGORA)).toBe(false);
    expect(await anotarNoGrupo(db, reservasG, "mesa pra 6 sábado 20h Carla", enviar, { agora: AGORA, quem: "1", ler: leitura({}) })).toBe(false);
  });
});

describe("reserva de mesa não tem horário (26/12/2026)", () => {
  const HORA = /\d{1,2}[:h]\d{2}|hor[áa]rio a confirmar/i;

  it("a IA reserva só com dia, pessoas e nome; hora junto do dia é ignorada; nada mostra hora", async () => {
    const { BLOCO_RESERVAS_FERRAMENTAS, FERRAMENTAS_RESERVA, blocoReservasDaPessoa } = await import("./reservas-ferramentas");
    const reservar = FERRAMENTAS_RESERVA.find((f) => f.name === "reservar_mesa")!;
    expect((reservar.input_schema as { required: string[] }).required).toEqual(["dia", "pessoas", "nome"]);
    expect(JSON.stringify(FERRAMENTAS_RESERVA)).not.toMatch(/HH:MM/);
    expect(BLOCO_RESERVAS_FERRAMENTAS).toMatch(/RESERVA NÃO TEM HORÁRIO[^\n]*Nunca pergunte/);
    const p = await contato("Lia");
    const ctx = { clinicaId: rocks, contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, agora: AGORA };
    const r = await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-19 20:00", pessoas: 2, nome: "Lia" });
    expect(r).toMatchObject({ ok: true, acao: "reservou" });
    // de novo, com outra hora: é a mesma reserva
    await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-19 21:00", pessoas: 2, nome: "lia" });
    expect(await db.select().from(reservas)).toHaveLength(1);
    const [ev] = await db.select().from(eventos).where(eq(eventos.tipo, "reserva"));
    for (const t of [r.texto, await blocoReservasDaPessoa(db, rocks, ctx), (await textoDisponibilidade(db, rocks, AGORA, 7)).join("\n"), textoAvisoReserva(ev.dados as DadosReserva, { cliente: "Rocks" }), await textoListaDoDia(db, rocks, "2026-12-19")]) expect(t).not.toMatch(HORA);
  });

  it("reserva antiga, gravada com hora: conta no dia, não mostra a hora, vale até o fim do dia e mudar as pessoas não mexe no dia", async () => {
    const p = await contato("Rui");
    const { telefone, ...ids } = p;
    const inicio = bra("2026-12-19", "19:00");
    const [antiga] = await db.insert(reservas).values({ clinicaId: rocks, ...ids, telefone, inicio, pessoas: 4, nome: "Rui", obs: "horário a confirmar · bistrô", origem: "painel", codigo: "1234" }).returning();
    const lista = await textoListaDoDia(db, rocks, "2026-12-19");
    expect(lista).toMatch(/Rui[\s\S]*📝 bistrô[\s\S]*\*4 de 10\*/);
    expect(lista).not.toMatch(HORA);
    // às 23:50 do dia ela ainda é "a reserva dele"; o cliente cancela
    const noite = bra("2026-12-19", "23:50");
    const { reservasDoContato } = await import("./reservas");
    expect(await reservasDoContato(db, rocks, p.contatoId, noite)).toHaveLength(1);
    expect(await reservasDoContato(db, rocks, p.contatoId, bra("2026-12-20", "00:10"))).toHaveLength(0);
    const m = await alterarReserva(db, rocks, antiga.id, { inicio: bra("2026-12-19", "12:00"), pessoas: 5 }, o);
    expect(m).toMatchObject({ pessoas: 5, inicio });
  });

  it("hoje: depois da hora de encerrar a IA oferece outro dia, mas a equipe ainda lança", async () => {
    const tarde = { agora: bra("2026-12-18", "22:30") };
    const p = await contato("Téo");
    const r = await executarReserva(db, { clinicaId: rocks, contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, ...tarde }, "reservar_mesa", { dia: "2026-12-18", pessoas: 2, nome: "Téo" });
    expect(r.ok).toBe(false);
    expect(r.texto).toMatch(/já encerraram[\s\S]*sex 18\/12 \(2026-12-18\): encerrado/);
    await expect(criarReserva(db, rocks, { inicio: bra("2026-12-18", "12:00"), pessoas: 2, nome: "Téo", origem: "cliente" }, tarde)).resolves.toBeTruthy();
  });

  it("no grupo: mesmo nome com outro tamanho de mesa entra e avisa que já tinha uma", async () => {
    const ler = (pessoas: number): LerAnotacao => async () => ({ assunto: "reserva", dia: "2026-12-19", pessoas, nome: "Carla", telefone: null, obs: "" });
    const base = { agora: AGORA, quem: "1", autor: "Ana" };
    await anotarReserva(db, rocks, "sábado 4 Carla", { ...base, ler: ler(4) });
    expect(await anotarReserva(db, rocks, "sábado 2 Carla", { ...base, ler: ler(2) })).toMatch(/Reserva lançada[\s\S]*já tinha outra reserva de \*Carla\* \(4 pessoas\)/);
    expect(await anotarReserva(db, rocks, "sábado 2 carla", { ...base, ler: ler(2) })).toMatch(/já estava lançada/);
  });
});

describe("a reserva foi feita, mas a resposta não saiu (26/12/2026)", () => {
  const cliente = (textos: string[]) => {
    const create = vi.fn(async (_p: { messages: { content: unknown }[] }) => ({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text: textos.shift() ?? "" }], usage: { input_tokens: 1, output_tokens: 1 } }));
    return { create, ia: { beta: { messages: { create } } } as never };
  };
  const conversar = async (p: Awaited<ReturnType<typeof contato>>, textos: string[]) => {
    const { conversarIa, montarPedidoIa } = await import("./simulador");
    const { ferramentasDeReserva } = await import("./reservas-ferramentas");
    const f = (await ferramentasDeReserva(db, rocks, { ...p, agora: AGORA }))!;
    const c = cliente(textos);
    return { r: await conversarIa(c.ia, montarPedidoIa("claude-haiku-5-5", "x", [], "4 pessoas"), f), create: c.create };
  };
  const PRONTO = "Prontinho, Lia! Sua mesa para 4 pessoas está reservada para sábado, 19/12.";

  it("ela mandou outra mensagem no meio: a IA confirma a reserva que já existe, em vez de dizer que não conseguiu", async () => {
    const p = await contato("Lia");
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 4, nome: "Lia", origem: "ia", ...p }, o);
    const { r, create } = await conversar(p, [PRONTO, PRONTO]);
    expect(r.texto).toBe(PRONTO);
    expect(String(create.mock.calls[1][0].messages.at(-1)!.content)).toMatch(/JÁ TEM isto gravado de verdade: reserva sáb 19\/12, mesa para 4 pessoas, em nome de Lia/);
    expect(await db.select().from(reservas)).toHaveLength(1);
  });

  it("cancelou numa resposta que não saiu: pode dizer que está cancelada; sem reserva nenhuma, continua sem mentir", async () => {
    const p = await contato("Lia");
    const semNada = await conversar(p, [PRONTO, PRONTO]);
    expect(semNada.r.texto).toMatch(/ainda não consegui/);
    const x = await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 4, nome: "Lia", origem: "ia", ...p }, o);
    await cancelarReserva(db, rocks, x.id, "viagem", { agora: AGORA, ia: true });
    const fim = "Prontinho, sua reserva foi cancelada!";
    expect((await conversar(p, [fim, fim])).r.texto).toBe(fim);
  });

  it("mensagem de outro dia vai com o dia na frente; a de hoje e as da IA, não", async () => {
    const { marcarDias } = await import("./simulador");
    const f = (de: "cliente" | "ia", texto: string, em: string) => ({ de, texto, em });
    const l = marcarDias([f("cliente", "mesa para amanhã", "2026-12-13T00:11:00Z"), f("cliente", "por favor", "2026-12-13T00:12:00Z"), f("ia", "Lotado", "2026-12-13T00:13:00Z"), f("cliente", "Bom dia", "2026-12-18T13:00:00Z")], AGORA);
    expect(l.map((x) => x.texto)).toEqual(["[mensagem de sábado, 12/12] mesa para amanhã", "por favor", "Lotado", "Bom dia"]);
  });
});

describe("grupo: como ficou a conversa com o cliente (26/12/2026)", () => {
  it("lê a conversa da pessoa, resume o final e avisa quando não combina com o sistema; se a IA falha, a ficha sai igual", async () => {
    const { criarResumirFinal } = await import("./reservas-grupo-ia");
    const p = await contato("Lia");
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 4, nome: "Lia Souza", origem: "ia", ...p }, o);
    await db.insert(mensagens).values([
      { clinicaId: rocks, conversaId: p.conversaId, direcao: "entrada", origem: "paciente", texto: "por favor pode cancelar a reserva", criadaEm: AGORA },
      { clinicaId: rocks, conversaId: p.conversaId, direcao: "saida", origem: "ia", texto: "Prefere mudar o dia?", criadaEm: new Date(AGORA.getTime() + 1000) },
    ]);
    const create = vi.fn(async (_p: { messages: { content: string }[] }) => ({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text: '{"resumo": "Pediu para cancelar e não respondeu mais.", "alerta": "A reserva ainda está *confirmada*."}' }], usage: { input_tokens: 1, output_tokens: 1 } }));
    const ler: LerAnotacao = async () => ({ assunto: "listar", dia: null, pessoas: null, nome: "Lia", telefone: null, obs: "" });
    const base = { agora: AGORA, quem: "5515988887777", autor: "Flávio", ler };
    const t = await anotarReserva(db, rocks, "como ta a reserva da lia?", { ...base, resumir: criarResumirFinal(db, AGORA, undefined, () => ({ beta: { messages: { create } } }) as never, async () => "chave") });
    expect(t).toMatch(/Lia Souza[\s\S]*✅ \*Confirmada\*[\s\S]*💬 \*Como ficou a conversa:\* Pediu para cancelar e não respondeu mais\.[\s\S]*⚠️ \*Atenção:\* A reserva ainda está confirmada\./);
    const pedido = create.mock.calls[0][0].messages[0].content;
    expect(pedido).toMatch(/pode cancelar a reserva[\s\S]*Prefere mudar o dia/);
    expect(pedido).toMatch(/Lia Souza: confirmada/);
    const semIa = await anotarReserva(db, rocks, "como ta a reserva da lia?", { ...base, resumir: criarResumirFinal(db, AGORA, undefined, () => ({ beta: { messages: { create: async () => { throw new Error("fora do ar"); } } } }) as never, async () => "chave") });
    expect(semIa).toMatch(/✅ \*Confirmada\*/);
    expect(semIa).not.toMatch(/💬/);
  });
});

describe("cancelar sem pedir confirmação (26/12/2026)", () => {
  it("a regra manda cancelar na hora; com duas reservas, a ferramenta não cancela nenhuma sem saber qual", async () => {
    const { BLOCO_RESERVAS_FERRAMENTAS, FERRAMENTAS_RESERVA } = await import("./reservas-ferramentas");
    expect(FERRAMENTAS_RESERVA.find((f) => f.name === "cancelar_reserva")!.description).toMatch(/NA HORA[^.]*sem pedir confirmação/);
    expect(BLOCO_RESERVAS_FERRAMENTAS).toMatch(/chame cancelar_reserva NA MESMA resposta/);
    expect(BLOCO_RESERVAS_FERRAMENTAS).not.toMatch(/antes, pergunte se prefere mudar/);
    const p = await contato("Lia");
    const ctx = { clinicaId: rocks, contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, agora: AGORA };
    for (const dia of ["2026-12-19", "2026-12-20"]) await executarReserva(db, ctx, "reservar_mesa", { dia, pessoas: 2, nome: "Lia" });
    expect((await executarReserva(db, ctx, "cancelar_reserva", { motivo: "x" })).ok).toBe(false);
    expect((await db.select().from(reservas)).every((r) => r.status === "confirmada")).toBe(true);
    expect((await executarReserva(db, ctx, "cancelar_reserva", { motivo: "x", reserva: "2026-12-20" })).acao).toBe("cancelou_reserva");
    // sobrou uma: cancela direto
    expect((await executarReserva(db, ctx, "cancelar_reserva", { motivo: "x" })).acao).toBe("cancelou_reserva");
  });
});

describe("número da mesa (26/12/2026)", () => {
  it("lê o número certo da observação e não confunde com pessoas, hora ou negativa", async () => {
    const { mesasDe, comMesas } = await import("./reservas");
    const casos: [string, string[]][] = [["mesa 31", ["31"]], ["Aniversário, mesa número 31", ["31"]], ["mesa nº 7", ["7"]], ["Mesas 31 e 32 · bolo", ["31", "32"]], ["mesas 5, 6 e 7", ["5", "6", "7"]], ["mesa 31, 2 crianças", ["31"]], ["mesa para 4", []], ["mesa 4 pessoas", []], ["mesa 40 pessoas", []], ["mesa 20h", []], ["mesa 20:00", []], ["não quer a mesa 31", []], ["sobremesa 3", []], ["", []]];
    for (const [t, n] of casos) expect([t, mesasDe(t)]).toEqual([t, n]);
    expect(comMesas(["32"], "Mesa 31 · aniversário")).toBe("Mesa 32 · aniversário");
    expect(comMesas([], "Mesa 31 · aniversário")).toBe("aniversário");
    expect(comMesas(["31", "32"], "")).toBe("Mesas 31 e 32");
  });

  it("a IA reserva a mesa 31, não dá a mesma a outra pessoa, troca e não perde o número", async () => {
    const [a, b] = [await contato("Toni"), await contato("Bia")];
    const ctx = (p: typeof a) => ({ clinicaId: rocks, contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, agora: AGORA });
    const obs = async (nome: string) => (await db.select().from(reservas).where(eq(reservas.nome, nome))).map((r) => r.obs);
    // primeiro sem número; depois ela diz a mesa: a mesma reserva ganha o número
    await executarReserva(db, ctx(a), "reservar_mesa", { dia: "2026-12-19", pessoas: 2, nome: "Toni" });
    const r = await executarReserva(db, ctx(a), "reservar_mesa", { dia: "2026-12-19", pessoas: 2, nome: "Toni", mesa: "31" });
    expect(r).toMatchObject({ ok: true, acao: "reservou" });
    expect(r.texto).toMatch(/mesa número 31/);
    expect(await obs("Toni")).toEqual(["Mesa 31"]);
    // outra pessoa pede a mesma
    const n = await executarReserva(db, ctx(b), "reservar_mesa", { dia: "2026-12-19", pessoas: 2, nome: "Bia", mesa: "31", obs: "aniversário" });
    expect(n.ok).toBe(false);
    expect(n.texto).toMatch(/Mesa 31: já reservada para outra pessoa[^\n]*Pergunte se ela quer outro número/);
    expect(await obs("Bia")).toEqual([]);
    expect((await executarReserva(db, ctx(b), "ver_reservas_livres", { data: "2026-12-19" })).texto).toMatch(/já reservadas nesse dia: 31\./);
    await executarReserva(db, ctx(b), "reservar_mesa", { dia: "2026-12-19", pessoas: 2, nome: "Bia", mesa: "32", obs: "aniversário" });
    expect(await obs("Bia")).toEqual(["Mesa 32 · aniversário"]);
    // mudar para a 31 não pode; mudar só a observação mantém a 32; "nenhuma" tira
    expect((await executarReserva(db, ctx(b), "alterar_reserva", { mesa: "31" })).ok).toBe(false);
    await executarReserva(db, ctx(b), "alterar_reserva", { obs: "cadeirinha" });
    expect(await obs("Bia")).toEqual(["Mesa 32 · cadeirinha"]);
    await executarReserva(db, ctx(b), "alterar_reserva", { pessoas: 3 });
    expect(await obs("Bia")).toEqual(["Mesa 32 · cadeirinha"]);
    await executarReserva(db, ctx(b), "alterar_reserva", { mesa: "nenhuma" });
    expect(await obs("Bia")).toEqual(["cadeirinha"]);
    // "mais uma mesa, a 33", mesmo nome e tamanho: é outra reserva
    await executarReserva(db, ctx(a), "reservar_mesa", { dia: "2026-12-19", pessoas: 2, nome: "Toni", mesa: "33" });
    expect((await obs("Toni")).sort()).toEqual(["Mesa 31", "Mesa 33"]);
    expect((await executarReserva(db, ctx(a), "cancelar_reserva", { motivo: "x" })).ok).toBe(false);
    expect((await executarReserva(db, ctx(a), "cancelar_reserva", { motivo: "x", mesa_atual: "33" })).texto).toMatch(/CANCELADA[^\n]*mesa número 33/);
    // a equipe pode repetir a mesa (ela sabe quem sai e quem chega)
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 2, nome: "Equipe", obs: "mesa 31", origem: "painel" }, o);
    expect(await obs("Equipe")).toEqual(["mesa 31"]);
  });
});

describe("mesas da casa: a IA sugere outra (26/12/2026)", () => {
  it("lê a lista escrita pela pessoa e recusa o que não entende", async () => {
    const { lerListaMesas } = await import("./reservas");
    expect(lerListaMesas("1 a 3 (4 lugares), 10-11 (6); mesa 31")).toEqual([{ numero: 1, lugares: 4 }, { numero: 2, lugares: 4 }, { numero: 3, lugares: 4 }, { numero: 10, lugares: 6 }, { numero: 11, lugares: 6 }, { numero: 31, lugares: null }]);
    expect(lerListaMesas("")).toEqual([]);
    expect(() => lerListaMesas("varanda")).toThrow(/não entendi "varanda"/);
    expect(() => lerListaMesas("9 a 3")).toThrow(/não entendi/);
  });

  it("mesa ocupada: não reserva e sugere as livres perto, em que o grupo cabe; número que não existe também", async () => {
    await salvarConfigReservas(db, null, rocks, { ...(await lerConfigReservas(db, rocks)), lugares: 60, mesas: "28 a 30 (2 lugares), 31 a 34 (4 lugares), 40 (8 lugares)" });
    const p = await contato("Bia");
    const ctx = { clinicaId: rocks, contatoId: p.contatoId, conversaId: p.conversaId, telefone: p.telefone, agora: AGORA };
    for (const n of ["31", "32"]) await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 4, nome: `Dono ${n}`, obs: `mesa ${n}`, origem: "painel" }, o);
    const r = await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-19", pessoas: 4, nome: "Bia", mesa: "31" });
    expect(r.ok).toBe(false);
    expect(r.texto).toMatch(/Mesa 31: já reservada[^\n]*mesas livres nesse dia: 33, 34, 40\./);
    expect((await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-19", pessoas: 4, nome: "Bia", mesa: "99" })).texto).toMatch(/não existe na casa[^\n]*33, 34|não existe na casa[^\n]*34, 33/);
    expect((await db.select().from(reservas).where(eq(reservas.nome, "Bia")))).toHaveLength(0);
    expect(await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-19", pessoas: 4, nome: "Bia", mesa: "33" })).toMatchObject({ ok: true });
    // em outro dia a 31 está livre
    expect(await executarReserva(db, ctx, "reservar_mesa", { dia: "2026-12-20", pessoas: 4, nome: "Bia", mesa: "31" })).toMatchObject({ ok: true });
  });
});

describe("a lista da tela mostra só reservas de verdade", () => {
  it("reserva de teste não aparece na lista do dia nem ocupa lugar", async () => {
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 2, nome: "Real", origem: "painel" }, o);
    await criarReserva(db, rocks, { inicio: SAB_20H, pessoas: 3, nome: "Teste", origem: "ia", teste: true }, o);
    const lista = await reservasDoDia(db, rocks, "2026-12-19");
    expect(lista.map((r) => r.nome)).toEqual(["Real"]);
  });
});
