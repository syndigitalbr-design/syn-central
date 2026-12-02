import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicas, clinicaWhatsapp, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { base64DaMensagem, decidirAudio, PREFIXO_AUDIO, transcreverMensagem, TRANSCREVENDO, transcreverOpenAi } from "./audio-ia";
import { receberEvento, type Ouvir } from "./whatsapp-entrada";

let db: Db;
let clinica: string;
const audio = (segundos: number, id = `A-${Math.random()}`) => ({
  event: "messages.upsert",
  instance: "syn-bella",
  data: { key: { remoteJid: "5511999990000@s.whatsapp.net", fromMe: false, id }, pushName: "Maria", message: { audioMessage: { seconds: segundos, mimetype: "audio/ogg; codecs=opus" } }, messageTimestamp: Math.floor(Date.now() / 1000) },
});
const plano = (p: string | null) => db.update(clinicas).set({ plano: p }).where(eq(clinicas.id, clinica));
const ligar = (v = true) => db.update(clinicaIa).set({ audioLigado: v }).where(eq(clinicaIa.clinicaId, clinica));

beforeEach(async () => {
  db = await criarDbTeste();
  clinica = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
  await db.update(clinicaWhatsapp).set({ instancia: "syn-bella", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, clinica));
});

describe("a IA ouve áudio (02/12/2026)", () => {
  it("desligado ou START: não ouve; PRO até 2 min e 30 por dia; ELITE até 15 min", async () => {
    expect(await decidirAudio(db, clinica, 10)).toEqual({ ouvir: false, texto: "[áudio]" });
    await ligar();
    await plano("SYN START");
    expect((await decidirAudio(db, clinica, 10)).ouvir).toBe(false);
    await plano("SYN PRO");
    expect((await decidirAudio(db, clinica, 100)).ouvir).toBe(true);
    const longo = await decidirAudio(db, clinica, 200);
    expect(longo.ouvir === false && longo.texto).toContain("longo demais");
    await plano("SYN ELITE");
    expect((await decidirAudio(db, clinica, 800)).ouvir).toBe(true);
    // PRO: no 31º áudio do dia, para
    await plano("SYN PRO");
    const [c] = await db.select().from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, clinica));
    expect(c).toBeTruthy();
    await receberEvento(db, { ...audio(5), data: { ...audio(5).data, message: { conversation: "oi" } } }, undefined, undefined, vi.fn());
    const [m] = await db.select().from(mensagens);
    await db.insert(mensagens).values(Array.from({ length: 30 }, (_, i) => ({ clinicaId: clinica, conversaId: m.conversaId, direcao: "entrada" as const, origem: "paciente" as const, texto: `${PREFIXO_AUDIO}a${i}` })));
    const cheio = await decidirAudio(db, clinica, 10);
    expect(cheio.ouvir === false && cheio.texto).toContain("limite de áudios do dia");
  });

  it("chega áudio com o ouvir ligado: grava 'transcrevendo' e chama a transcrição com a mensagem certa", async () => {
    await ligar();
    const ouvir = vi.fn<Ouvir>(async () => {});
    expect(await receberEvento(db, audio(12, "AUD-1"), undefined, undefined, ouvir)).toBe("gravada");
    const [m] = await db.select().from(mensagens);
    expect(m.texto).toBe(TRANSCREVENDO);
    expect(ouvir).toHaveBeenCalledWith(expect.objectContaining({ instancia: "syn-bella", mensagemId: m.id, clinicaId: clinica, segundos: 12, chave: expect.objectContaining({ id: "AUD-1" }) }));
  });

  it("transcrição: troca o texto e conta o custo; se falhar, vira um aviso para a IA pedir texto", async () => {
    await ligar();
    await receberEvento(db, audio(30), undefined, undefined, vi.fn());
    const [m] = await db.select().from(mensagens);
    const contarCusto = vi.fn(async () => {});
    await transcreverMensagem(db, m.id, 30, { baixar: async () => ({ base64: "AAAA", mimetype: "audio/ogg" }), transcrever: async () => "Quero marcar uma limpeza", contarCusto });
    expect((await db.select().from(mensagens))[0].texto).toBe(`${PREFIXO_AUDIO}Quero marcar uma limpeza`);
    expect(contarCusto).toHaveBeenCalledWith(3_000); // meio minuto × US$ 0,006
    await transcreverMensagem(db, m.id, 30, { baixar: async () => null, transcrever: async () => "", contarCusto });
    expect((await db.select().from(mensagens))[0].texto).toContain("não deu para ouvir");
  });

  it("OpenAI: manda o arquivo em português e lê o texto; erro vira mensagem clara", async () => {
    const buscar = vi.fn(async (_u: unknown, init?: RequestInit) => {
      const f = init?.body as FormData;
      expect(f.get("model")).toBe("gpt-4o-transcribe");
      expect(f.get("language")).toBe("pt");
      expect((f.get("file") as File).name).toBe("audio.ogg");
      return new Response(JSON.stringify({ text: "olá" }), { status: 200 });
    });
    expect(await transcreverOpenAi("sk-x", Buffer.from("abc"), "audio/ogg; codecs=opus", buscar as unknown as typeof fetch)).toBe("olá");
    const ruim = vi.fn(async () => new Response(JSON.stringify({ error: { message: "Invalid key" } }), { status: 401 }));
    await expect(transcreverOpenAi("sk-x", Buffer.from("abc"), "audio/ogg", ruim as unknown as typeof fetch)).rejects.toThrow("OpenAI: Invalid key");
  });

  it("falhou: o motivo fica na conversa; áudio que já veio na mensagem é usado direto (03/12/2026)", async () => {
    await ligar();
    await receberEvento(db, audio(10), undefined, undefined, vi.fn());
    const [m] = await db.select().from(mensagens);
    await transcreverMensagem(db, m.id, 10, { baixar: async () => Promise.reject(new Error("falta a chave da OpenAI")), transcrever: async () => "", contarCusto: async () => {} });
    expect((await db.select().from(mensagens))[0].texto).toContain("motivo: falta a chave da OpenAI");
    expect(base64DaMensagem({ base64: "A".repeat(200), audioMessage: { mimetype: "audio/ogg" } })).toEqual({ base64: "A".repeat(200), mimetype: "audio/ogg" });
    expect(base64DaMensagem({ audioMessage: {} })).toBeNull();
  });
});
