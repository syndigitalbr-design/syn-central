import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaIa, clinicaRegras, clinicaWhatsapp, mensagens, reservas } from "@/db/schema";
import { PREFIXO_AUDIO } from "./audio-ia";
import { rodarAvisos } from "./avisos-grupo";
import { criarClinica } from "./clinicas";
import { criarGrupoDoModelo } from "./grupos-cliente";
import type { Evolution } from "./integracoes/evolution";
import { dentroDoHorario } from "./regras";
import { RESERVAS_PADRAO, salvarConfigReservas } from "./reservas";
import { receberEvento, type Ouvir } from "./whatsapp-entrada";

// a IA de mentira: devolve o JSON que a "IA" leria da mensagem
const ia = vi.hoisted(() => ({ respostas: [] as string[], pedidos: [] as string[] }));
vi.mock("./simulador", async (original) => ({
  ...(await original<typeof import("./simulador")>()),
  criarClienteIa: () => ({
    beta: {
      messages: {
        create: async (p: { messages: { content: string }[] }) => {
          ia.pedidos.push(p.messages[0].content);
          return { content: [{ type: "text", text: ia.respostas.shift() ?? '{"assunto":"outro"}' }], usage: { input_tokens: 300, output_tokens: 60 }, stop_reason: "end_turn" };
        },
      },
    },
  }),
}));
vi.mock("./integracoes/chaves", async (original) => ({
  ...(await original<typeof import("./integracoes/chaves")>()),
  lerChave: async (_db: unknown, nome: string) => (nome === "ANTHROPIC_API_KEY" ? "chave-de-teste" : undefined),
}));

/**
 * PONTA A PONTA DO GRUPO ✍️ ANOTAR RESERVAS (22/12/2026, pedido do Matheus: "se eu clicar no botão de
 * criar esse grupo vai funcionar, e tem que tá ligado com o grupo de agora de reservas").
 */
const ROCKS = "syn-rock-s-pizzaria";
const RESERVAS_JID = "120363000000001@g.us";
const ANOTAR_JID = "120363000000002@g.us";
let seq = 0;
const evoFalsa = () => {
  const jids = [RESERVAS_JID, ANOTAR_JID];
  return {
    criarGrupo: vi.fn(async () => jids.shift()),
    promoverAdmin: vi.fn(async () => undefined),
    enviarTexto: vi.fn(async () => "msg"),
    perfil: vi.fn(async () => ({ numero: "5515997770000" })),
    participantesDoGrupo: vi.fn(async () => []),
    conviteDoGrupo: vi.fn(async () => null),
  } as unknown as Evolution;
};
const noAnotar = (message: Record<string, unknown>, pushName = "Flávio") => ({
  event: "messages.upsert",
  instance: ROCKS,
  data: { key: { id: `A${++seq}`, remoteJid: ANOTAR_JID, fromMe: false, participant: "5515988880001@s.whatsapp.net" }, message, pushName, messageTimestamp: Math.floor(Date.now() / 1000) },
});

describe("grupo ✍️ Anotar reservas, do botão até o aviso", () => {
  it("cria os dois grupos; áudio e texto viram reserva; o aviso chega no 🍽️ Reservas com quem anotou", async () => {
    const db = await criarDbTeste();
    const rocks = await criarClinica(db, null, { nome: "Rock's Pizzaria", nicho: "estetica" });
    await salvarConfigReservas(db, null, rocks, { ...RESERVAS_PADRAO, ligado: true });
    await db.update(clinicaWhatsapp).set({ instancia: ROCKS, status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, rocks));
    // os grupos funcionam a qualquer hora (23/12/2026): aqui a IA está desligada e fora do horário o tempo todo
    const outroDia = (["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const)[new Date(Date.now() - 3 * 86_400_000).getUTCDay()];
    const fechado = { [outroDia]: [["03:00", "03:01"]] } as unknown as typeof clinicaRegras.$inferInsert.horarios;
    await db.insert(clinicaRegras).values({ clinicaId: rocks, horarios: fechado }).onConflictDoUpdate({ target: clinicaRegras.clinicaId, set: { horarios: fechado } });
    await db.update(clinicaIa).set({ modoResposta: "desligado", ligada: false }).where(eq(clinicaIa.clinicaId, rocks));
    const [regras] = await db.select().from(clinicaRegras).where(eq(clinicaRegras.clinicaId, rocks));
    expect(dentroDoHorario(regras.horarios, new Date())).toBe(false);
    const evo = evoFalsa();

    // os dois botões: criados pelo número da Rock's
    await criarGrupoDoModelo(db, evo, null, rocks, "reservas", { boasVindasMs: 0 });
    await criarGrupoDoModelo(db, evo, null, rocks, "anotar", { boasVindasMs: 0 });
    expect(evo.criarGrupo).toHaveBeenLastCalledWith(ROCKS, "✍️ Anotar reservas | Rock's Pizzaria", expect.any(Array), expect.any(String));

    const enviar = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    const amanha = new Date(Date.now() + 2 * 86_400_000 - 3 * 3600_000).toISOString().slice(0, 10);

    // 1. ÁUDIO: transcrito e lançado
    ia.respostas.push(JSON.stringify({ assunto: "reserva", dia: amanha, hora: "20:00", pessoas: 6, nome: "Carla", telefone: null, obs: "aniversário" }));
    const ouvir: Ouvir = async (p) => {
      await p.db.update(mensagens).set({ texto: `${PREFIXO_AUDIO}mesa pra seis depois de amanhã às oito no nome da Carla, aniversário` }).where(eq(mensagens.id, p.mensagemId));
    };
    expect(await receberEvento(db, noAnotar({ audioMessage: { seconds: 6 } }), enviar, undefined, ouvir)).toBe("gravada");
    await vi.waitFor(async () => expect(await db.select().from(reservas)).toHaveLength(1));
    await vi.waitFor(() => expect(enviar.mock.calls.some((c) => c[1] === ANOTAR_JID)).toBe(true));
    expect(ia.pedidos[0]).toContain("mesa pra seis");
    const resposta = enviar.mock.calls.find((c) => c[1] === ANOTAR_JID)!;
    expect(resposta[0]).toBe(ROCKS);
    expect(resposta[2]).toMatch(/🟢 ✅ \*Reserva lançada!\*[\s\S]*6 pessoas[\s\S]*Carla[\s\S]*aviso já foi para o grupo 🍽️ Reservas/);
    const [r] = await db.select().from(reservas);
    expect(r).toMatchObject({ origem: "grupo", pessoas: 6, nome: "Carla", teste: false });

    // 2. o aviso oficial chega no grupo 🍽️ Reservas, com quem anotou
    const avisos = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    await rodarAvisos(db, { enviar: avisos, n8n: null, agora: () => new Date(Date.now() + 120_000) });
    const aviso = avisos.mock.calls.find((c) => c[1] === RESERVAS_JID);
    expect(aviso?.[2]).toMatch(/Nova reserva de mesa[\s\S]*Carla[\s\S]*✍️ Anotada por: \*Flávio\*/);

    // 3. TEXTO com informação faltando: pergunta no grupo Anotar
    enviar.mockClear();
    ia.respostas.push(JSON.stringify({ assunto: "reserva", dia: amanha, hora: null, pessoas: 4, nome: null, telefone: null, obs: "" }));
    await receberEvento(db, noAnotar({ conversation: "reserva pra 4 depois de amanhã" }), enviar);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar.mock.calls[0][2]).toMatch(/✋ \*Flávio\*, a reserva ainda \*não foi lançada\*[\s\S]*❌ \*Horário: falta\*\n✅ Pessoas: 4\n❌ \*Nome: falta\*/);

    // 4. outro assunto: nenhuma resposta
    enviar.mockClear();
    ia.respostas.push(JSON.stringify({ assunto: "outro" }));
    await receberEvento(db, noAnotar({ conversation: "galera, acabou o guaraná" }), enviar);
    expect(enviar).not.toHaveBeenCalled();
    expect(await db.select().from(reservas)).toHaveLength(1);
  });
});
