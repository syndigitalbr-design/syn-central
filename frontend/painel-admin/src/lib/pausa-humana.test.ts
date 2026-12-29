import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicaRegras, clinicaWhatsapp, conversas, mensagens, recursosControle, respostasIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { rodarAtendente, type DepsAtendente } from "./ia-atendente";
import type { Evolution } from "./integracoes/evolution";
import type { ClienteIa } from "./simulador";
import { receberEvento } from "./whatsapp-entrada";
import { AUTOR_AUTOMATICA } from "./pausa-humana";
import { apagarContexto, listarContatos } from "./conversas";
import { contatos, eventos } from "@/db/schema";

let db: Db;
let clinica: string;
const enviar = vi.fn(async (..._a: unknown[]) => "ok");
let n = 0;
const msg = (de: string, texto: string, fromMe = false, extra: Record<string, unknown> = {}) => ({
  event: "messages.upsert",
  instance: "syn-bella",
  data: { key: { remoteJid: de, fromMe, id: `WA-${++n}`, ...extra }, pushName: "Maria", message: { conversation: texto }, messageTimestamp: Math.floor(Date.now() / 1000) },
});
const MARIA = "5511999990000@s.whatsapp.net";
/** Alguém da empresa leva uns 30 s para ler e responder (até 10 s é a resposta automática do celular). */
const envelhecer = () => db.update(mensagens).set({ criadaEm: sql`${mensagens.criadaEm} - interval '30 seconds'` });
const conversaDaMaria = async () => (await db.select().from(conversas))[0];

function atendente() {
  const enviarTexto = vi.fn(async () => `OUT-${++n}`);
  const create = vi.fn(async () => ({ model: "claude-haiku-5-5", stop_reason: "end_turn", content: [{ type: "text", text: "Olá!" }], usage: { input_tokens: 1, output_tokens: 1 } }));
  const d: DepsAtendente = {
    evo: async () => ({ enviarTexto }) as unknown as Evolution,
    claude: () => ({ beta: { messages: { create } } }) as unknown as ClienteIa,
    chave: async () => "sk-ant-teste",
    agora: () => new Date(Date.now() + 60_000),
  };
  return { d, enviarTexto };
}

beforeEach(async () => {
  enviar.mockClear();
  db = await criarDbTeste();
  clinica = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
  await db.update(clinicaWhatsapp).set({ instancia: "syn-bella", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, clinica));
  await db.update(clinicaIa).set({ modoResposta: "ia", ligada: true, prompt: "Você é a Bia.", modelo: "claude-haiku-5-5", esperaSegundos: 0 }).where(eq(clinicaIa.clinicaId, clinica));
  await db.insert(recursosControle).values({
    tipo: "grupo_whatsapp", nome: "Alertas Bella", slug: "alertas-bella", whatsappGrupoId: "120363999@g.us",
    config: { funcao: "alerta_humano", clinicaId: clinica, instancia: "syn-bella" },
  });
});

describe("humano assumiu: a IA para na hora", () => {
  it("a empresa responde pelo celular → IA parada 1h30 e o grupo de alertas recebe o código", async () => {
    const ia = atendente();
    await receberEvento(db, msg(MARIA, "Oi, quanto custa?"), enviar);
    expect((await rodarAtendente(db, ia.d)).respondidas).toBe(1); // a IA já conversou

    await envelhecer();
    await receberEvento(db, msg(MARIA, "Oi Maria, aqui é a Ana!", true), enviar);
    const cv = await conversaDaMaria();
    const falta = cv.iaPausadaAte!.getTime() - Date.now();
    expect(falta).toBeGreaterThan(85 * 60_000);
    expect(falta).toBeLessThanOrEqual(91 * 60_000);
    expect(enviar).toHaveBeenCalledTimes(1);
    const [inst, grupo, texto] = enviar.mock.calls[0] as string[];
    expect([inst, grupo]).toEqual(["syn-bella", "120363999@g.us"]);
    expect(texto).toContain("Oi, quanto custa?");
    expect(texto).toContain(`IA ${cv.iaPausaCodigo}`);

    // a contato manda mais: a IA NÃO responde
    await receberEvento(db, msg(MARIA, "E sábado?"), enviar);
    await rodarAtendente(db, ia.d);
    expect(ia.enviarTexto).toHaveBeenCalledTimes(1);
    const ult = await db.select().from(respostasIa);
    expect(ult.some((r) => r.status === "pulada" && /pausa humana/.test(r.motivo ?? ""))).toBe(true);

    // outra mensagem da empresa não manda alerta de novo
    await envelhecer();
    await receberEvento(db, msg(MARIA, "Sábado abrimos sim", true), enviar);
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it("IA desligada: o dono escreve pelo celular para quem a IA já atendeu e o grupo não recebe nada (29/12/2026)", async () => {
    const ia = atendente();
    await receberEvento(db, msg(MARIA, "Oi, quanto custa?"), enviar);
    expect((await rodarAtendente(db, ia.d)).respondidas).toBe(1);
    await envelhecer();
    await db.update(clinicaIa).set({ modoResposta: "desligado", ligada: false }).where(eq(clinicaIa.clinicaId, clinica));
    await receberEvento(db, msg(MARIA, "Oi Maria, chegou novidade!", true), enviar);
    expect(enviar).not.toHaveBeenCalled();
    // a pausa fica: se religarem a IA agora, ela não entra no meio da conversa do dono
    expect((await conversaDaMaria()).iaPausadaAte).not.toBeNull();
  });

  it("1h30 sem humano falar: a IA volta sozinha; mensagem da equipe recomeça a conta, a do cliente não; fora do horário continua calada (27/12/2026)", async () => {
    const { humanoAssumiu, minutosDePausa, tempoDePausa } = await import("./pausa-humana");
    expect([tempoDePausa(90), tempoDePausa(60), tempoDePausa(45), tempoDePausa(125)]).toEqual(["1h30", "1h", "45 min", "2h05"]);
    // horário da IA igual ao da Rock's: das 6h às 17h30, todo dia
    const dia: [string, string][] = [["06:00", "17:30"]];
    await db.update(clinicaRegras).set({ horarios: { dom: dia, seg: dia, ter: dia, qua: dia, qui: dia, sex: dia, sab: dia }, responderForaHorario: false }).where(eq(clinicaRegras.clinicaId, clinica));
    await receberEvento(db, msg(MARIA, "Oi"), enviar);
    const cv = await conversaDaMaria();
    const p = { conversaId: cv.id, clinicaId: clinica, contatoId: cv.contatoId };
    const as = (h: string) => new Date(`2026-12-28T${h}:00-03:00`);
    const ia = atendente();
    // cada pergunta do cliente numa hora: a IA responde ou não?
    const perguntou = async (h: string) => {
      await db.delete(respostasIa);
      await db.delete(mensagens);
      await db.insert(mensagens).values({ clinicaId: clinica, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "alô?", criadaEm: new Date(as(h).getTime() - 20_000) });
      ia.d.agora = () => as(h);
      await rodarAtendente(db, ia.d);
      const [r] = await db.select().from(respostasIa);
      return r?.status === "respondida" ? "respondeu" : (r?.motivo ?? "nada").split(":")[0];
    };
    await humanoAssumiu(db, { ...p, agora: as("10:00") });
    expect(await perguntou("11:00")).toBe("pausa humana");
    // a equipe falou de novo às 11:10: conta de novo a partir daí (o cliente ter escrito às 11:00 não muda nada)
    await humanoAssumiu(db, { ...p, agora: as("11:10") });
    expect(await perguntou("12:35")).toBe("pausa humana");
    expect(await perguntou("12:41")).toBe("respondeu");
    // humano às 16:30: o tempo vence às 18:00, mas a IA desliga às 17:30 e fica calada
    await humanoAssumiu(db, { ...p, agora: as("16:30") });
    expect(await perguntou("17:20")).toBe("pausa humana");
    expect(await perguntou("18:05")).toMatch(/fora do horário/);
    // o tempo escolhido na tela vale
    await db.update(clinicaRegras).set({ pausaHumanaMinutos: 30 }).where(eq(clinicaRegras.clinicaId, clinica));
    expect(await minutosDePausa(db, clinica)).toBe(30);
    await humanoAssumiu(db, { ...p, agora: as("09:00") });
    expect(await perguntou("09:31")).toBe("respondeu");
  });

  it("'IA <código>' no grupo de alertas: a IA volta e o grupo recebe a confirmação", async () => {
    const ia = atendente();
    await receberEvento(db, msg(MARIA, "Oi"), enviar);
    await rodarAtendente(db, ia.d);
    await envelhecer();
    await receberEvento(db, msg(MARIA, "Oi, sou a Ana", true), enviar);
    const { iaPausaCodigo } = await conversaDaMaria();

    await receberEvento(db, msg("120363999@g.us", `ia ${iaPausaCodigo}`, false, { participant: "5515991896694@s.whatsapp.net" }), enviar);
    expect((await conversaDaMaria()).iaPausadaAte).toBeNull();
    expect(enviar.mock.calls.at(-1)![2]).toMatch(/A IA voltou a atender/);

    await receberEvento(db, msg(MARIA, "Obrigada!"), enviar);
    expect((await rodarAtendente(db, ia.d)).respondidas).toBe(1);
  });

  it("se a IA ainda não tinha falado com o contato, pausa mas não manda alerta", async () => {
    await receberEvento(db, msg(MARIA, "Oi"), enviar);
    await envelhecer();
    await receberEvento(db, msg(MARIA, "Oi, sou a Ana", true), enviar);
    expect((await conversaDaMaria()).iaPausadaAte).not.toBeNull();
    expect(enviar).not.toHaveBeenCalled();
    expect(await db.select().from(mensagens)).toHaveLength(2);
  });
});

describe("bugs de 01/12/2026", () => {
  it("a cópia da resposta da IA que o WhatsApp devolve NÃO pausa a conversa, nem chegando antes da gravação", async () => {
    const ia = atendente();
    // o WhatsApp devolve a resposta ("Olá!") ANTES de a IA gravá-la
    ia.enviarTexto.mockImplementation(async () => {
      await receberEvento(db, msg(MARIA, "Olá!", true, { id: "OUT-ECO" }), enviar);
      return "OUT-ECO"; // a cópia tem o mesmo código do envio
    });
    await receberEvento(db, msg(MARIA, "Oi, quanto custa?"), enviar);
    expect((await rodarAtendente(db, ia.d)).respondidas).toBe(1);
    expect((await conversaDaMaria()).iaPausadaAte).toBeNull();
    expect(enviar).not.toHaveBeenCalled();
    expect((await db.select().from(mensagens)).map((m) => m.origem).sort()).toEqual(["ia", "paciente"]);
    // a equipe responder de verdade continua pausando
    await envelhecer();
    await receberEvento(db, msg(MARIA, "Oi Maria, aqui é a Ana!", true), enviar);
    expect((await conversaDaMaria()).iaPausadaAte).not.toBeNull();
    expect((await listarContatos(db, { tipo: "clinica", id: clinica }))[0].pausadaAte).not.toBeNull();
  });

  it("apagar a conversa tira todo o contexto; a próxima mensagem começa do zero", async () => {
    await receberEvento(db, msg(MARIA, "Oi, quanto custa?"), enviar);
    const [c] = await db.select().from(contatos);
    expect(await apagarContexto(db, null, { tipo: "clinica", id: clinica }, c.id)).toBe(1);
    expect(await db.select().from(mensagens)).toHaveLength(0);
    await expect(apagarContexto(db, null, { tipo: "recurso", id: crypto.randomUUID() }, c.id)).rejects.toThrow(/não existe/);
    await receberEvento(db, msg(MARIA, "Oi de novo"), enviar);
    expect((await db.select().from(mensagens)).map((m) => m.texto)).toEqual(["Oi de novo"]);
  });
});

describe("agenda real (02/12/2026)", () => {
  it("agenda real (04/12/2026): a marca escondida antiga não cria evento; quem marca é a ferramenta (agenda-ferramentas.test.ts)", async () => {
    await db.update(clinicaIa).set({ agendaLigada: true, agendaCalendario: "agenda-bella@group.calendar.google.com", agendaDuracaoMin: 45 }).where(eq(clinicaIa.clinicaId, clinica));
    const ia = atendente();
    ia.d.criarEvento = vi.fn(async () => "EVT-1");
    (ia.d.claude as unknown) = () => ({
      beta: { messages: { create: async () => ({ model: "claude-haiku-5-5", stop_reason: "end_turn", content: [{ type: "text", text: "Combinado!\n[[SYN:AGENDADO|2026-12-03 09:00|Limpeza]]" }], usage: { input_tokens: 1, output_tokens: 1 } }) } },
    });
    await receberEvento(db, msg(MARIA, "Pode ser quinta às 9h"), enviar);
    expect((await rodarAtendente(db, ia.d)).respondidas).toBe(1);
    expect((ia.enviarTexto.mock.calls[0] as unknown[])[2]).toBe("Combinado!");
    expect(ia.d.criarEvento).not.toHaveBeenCalled();
    expect((await db.select().from(eventos)).filter((e) => e.tipo === "agendamento")).toEqual([]);
  });

  it("mensagem de ausência do WhatsApp Business (sai do celular na hora) NÃO pausa a IA e não entra no histórico dela", async () => {
    await receberEvento(db, msg(MARIA, "Oi, vocês abrem hoje?"), enviar);
    // o celular responde sozinho em 1 s: "Não estamos abertos ainda…"
    await receberEvento(db, msg(MARIA, "Olá, tudo bem? Não estamos abertos ainda, assim que tivermos aberto daremos continuidade.", true), enviar);
    const cv = await conversaDaMaria();
    expect(cv.iaPausadaAte).toBeNull();
    const ms = await db.select().from(mensagens).where(eq(mensagens.conversaId, cv.id));
    expect(ms.find((m) => m.direcao === "saida")).toMatchObject({ origem: "humano", autorNome: AUTOR_AUTOMATICA });
    // a IA responde a pessoa mesmo assim, e a mensagem de ausência não vai para ela como se fosse dela
    const ia = atendente();
    expect((await rodarAtendente(db, ia.d)).respondidas).toBe(1);
    expect(ia.enviarTexto).toHaveBeenCalledTimes(1);
    const pedido = JSON.stringify(vi.mocked(ia.d.claude("x").beta.messages.create).mock.calls[0]);
    expect(pedido).toContain("vocês abrem hoje");
    expect(pedido).not.toContain("Não estamos abertos ainda");
    // a equipe respondendo de verdade (30 s depois) continua pausando
    await envelhecer();
    await receberEvento(db, msg(MARIA, "Oi Maria, aqui é a Ana!", true), enviar);
    expect((await conversaDaMaria()).iaPausadaAte).not.toBeNull();
  });
});
