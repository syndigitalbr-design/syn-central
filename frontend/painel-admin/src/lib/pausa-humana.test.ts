import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicaWhatsapp, conversas, mensagens, recursosControle, respostasIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { rodarAtendente, type DepsAtendente } from "./ia-atendente";
import type { Evolution } from "./integracoes/evolution";
import type { ClienteIa } from "./simulador";
import { receberEvento } from "./whatsapp-entrada";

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
  it("a empresa responde pelo celular → IA parada 12 h e o grupo de alertas recebe o código", async () => {
    const ia = atendente();
    await receberEvento(db, msg(MARIA, "Oi, quanto custa?"), enviar);
    expect((await rodarAtendente(db, ia.d)).respondidas).toBe(1); // a IA já conversou

    await receberEvento(db, msg(MARIA, "Oi Maria, aqui é a Ana!", true), enviar);
    const cv = await conversaDaMaria();
    expect(cv.iaPausadaAte!.getTime() - Date.now()).toBeGreaterThan(11.9 * 3600_000);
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
    await receberEvento(db, msg(MARIA, "Sábado abrimos sim", true), enviar);
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it("'IA <código>' no grupo de alertas: a IA volta e o grupo recebe a confirmação", async () => {
    const ia = atendente();
    await receberEvento(db, msg(MARIA, "Oi"), enviar);
    await rodarAtendente(db, ia.d);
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
    await receberEvento(db, msg(MARIA, "Oi, sou a Ana", true), enviar);
    expect((await conversaDaMaria()).iaPausadaAte).not.toBeNull();
    expect(enviar).not.toHaveBeenCalled();
    expect(await db.select().from(mensagens)).toHaveLength(2);
  });
});
