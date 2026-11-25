import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicaWhatsapp, contatos, conversas, followupsIa, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import type { DepsAtendente } from "./ia-atendente";
import { resumoFollowups, rodarFollowups, salvarFollowup } from "./ia-followup";
import type { Evolution } from "./integracoes/evolution";
import type { ClienteIa } from "./simulador";

// segunda, 23/11/2026, 15:00 em Brasília
const AGORA = new Date("2026-11-23T18:00:00Z");
const horasAtras = (h: number) => new Date(AGORA.getTime() - h * 3_600_000);

let db: Db;
let clinica: string;
let conversa: string;
let contato: string;

function deps(texto = "Oi, Maria! Conseguiu ver os horários? Posso reservar sábado às 9h?") {
  const create = vi.fn(async (_p: unknown) => ({
    model: "claude-haiku-5-5",
    stop_reason: "end_turn",
    content: [{ type: "text", text: texto }],
    usage: { input_tokens: 2000, output_tokens: 100 },
  }));
  let n = 0;
  const enviarTexto = vi.fn(async (_i: string, _n: string, _t: string, _a?: number) => `WA-FU-${++n}`);
  let agora = AGORA;
  const d: DepsAtendente = {
    evo: async () => ({ enviarTexto }) as unknown as Evolution,
    claude: () => ({ beta: { messages: { create } } }) as unknown as ClienteIa,
    chave: async () => "sk-ant-teste",
    agora: () => agora,
  };
  return { d, create, enviarTexto, avancar: (h: number) => (agora = new Date(agora.getTime() + h * 3_600_000)) };
}

async function msg(direcao: "entrada" | "saida", origem: "paciente" | "ia" | "humano", texto: string, quando: Date) {
  await db.insert(mensagens).values({ clinicaId: clinica, conversaId: conversa, direcao, origem, texto, whatsappId: `WA-${Math.random()}`, criadaEm: quando });
}

beforeEach(async () => {
  db = await criarDbTeste();
  clinica = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
  await db.update(clinicaWhatsapp).set({ instancia: "syn-bella", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, clinica));
  await db.update(clinicaIa).set({ modoResposta: "ia", ligada: true, prompt: "Você é a Bia.", modelo: "claude-haiku-5-5" }).where(eq(clinicaIa.clinicaId, clinica));
  const [ct] = await db.insert(contatos).values({ clinicaId: clinica, telefone: "5511999990000", nome: "Maria" }).returning();
  contato = ct.id;
  const [cv] = await db.insert(conversas).values({ clinicaId: clinica, contatoId: contato }).returning();
  conversa = cv.id;
  await msg("entrada", "paciente", "Quanto custa a limpeza?", horasAtras(30));
  await msg("saida", "ia", "A limpeza custa R$ 150. Quer agendar?", horasAtras(29.9));
});

describe("follow-up com IA dos clientes", () => {
  it("desligado (padrão): não manda nada", async () => {
    const f = deps();
    expect(await rodarFollowups(db, f.d)).toEqual({ enviados: 0, pulados: 0 });
    expect(f.create).not.toHaveBeenCalled();
  });

  it("ligado: contato parado há mais de X horas → a IA manda 1 follow-up, no máximo N vezes seguidas", async () => {
    await salvarFollowup(db, null, clinica, { ligado: true, horas: 24, maximo: 1, instrucao: "Ofereça sábado." });
    const f = deps();
    expect(await rodarFollowups(db, f.d)).toEqual({ enviados: 1, pulados: 0 });
    const pedido = f.create.mock.calls[0][0] as { system: { text: string }[]; messages: { role: string; content: string }[] };
    expect(JSON.stringify(pedido.system)).toContain("Follow-up");
    expect(JSON.stringify(pedido.system)).toContain("Ofereça sábado.");
    expect(pedido.messages.at(-1)).toMatchObject({ role: "user" });
    expect(f.enviarTexto.mock.calls[0].slice(0, 3)).toEqual(["syn-bella", "5511999990000", "Oi, Maria! Conseguiu ver os horários? Posso reservar sábado às 9h?"]);
    const [fu] = await db.select().from(followupsIa);
    expect(fu).toMatchObject({ status: "enviado", conversaId: conversa });

    // máximo 1: mesmo passando mais tempo, não manda o 2º
    f.avancar(48);
    expect(await rodarFollowups(db, f.d)).toEqual({ enviados: 0, pulados: 0 });

    // o contato respondeu → zera; a IA respondeu de novo e ele sumiu → pode mandar outro depois
    await msg("entrada", "paciente", "Vou ver e te falo", new Date(AGORA.getTime() + 49 * 3_600_000));
    await msg("saida", "ia", "Combinado!", new Date(AGORA.getTime() + 49.1 * 3_600_000));
    f.avancar(30);
    expect((await rodarFollowups(db, f.d)).enviados).toBe(1);
    expect(await resumoFollowups(db, clinica, new Date(AGORA.getTime() + 80 * 3_600_000))).toEqual({ enviados: 2, responderam: 1 });
  });

  it("ainda não deu o tempo, ou a última mensagem foi de alguém da empresa: não manda", async () => {
    await salvarFollowup(db, null, clinica, { ligado: true, horas: 48, maximo: 2, instrucao: "" });
    const f = deps();
    expect((await rodarFollowups(db, f.d)).enviados).toBe(0);
    await db.update(clinicaIa).set({ followupHoras: 1 }).where(eq(clinicaIa.clinicaId, clinica));
    await msg("saida", "humano", "Oi Maria, aqui é a Ana", horasAtras(5));
    expect((await rodarFollowups(db, f.d)).enviados).toBe(0);
  });

  it("conversa já terminada: a IA responde [SEM FOLLOW-UP] e nada é enviado", async () => {
    await salvarFollowup(db, null, clinica, { ligado: true, horas: 24, maximo: 1, instrucao: "" });
    const f = deps("[SEM FOLLOW-UP]");
    expect(await rodarFollowups(db, f.d)).toEqual({ enviados: 0, pulados: 1 });
    expect(f.enviarTexto).not.toHaveBeenCalled();
    const [fu] = await db.select().from(followupsIa);
    expect(fu).toMatchObject({ status: "pulado", motivo: "a conversa já tinha terminado" });
  });

  it("valida a configuração", async () => {
    await expect(salvarFollowup(db, null, clinica, { ligado: true, horas: 0, maximo: 1, instrucao: "" })).rejects.toThrow(/horas/);
    await expect(salvarFollowup(db, null, clinica, { ligado: true, horas: 24, maximo: 9, instrucao: "" })).rejects.toThrow(/vezes/);
  });
});
