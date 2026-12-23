import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicaWhatsapp, contatos, mensagens, recursosControle } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { rodarAtendente, type DepsAtendente } from "./ia-atendente";
import type { Evolution } from "./integracoes/evolution";
import type { ClienteIa } from "./simulador";
import { destinoDoWebhook, prepararEntrada, receberEvento, telefoneDe, textoDaMensagem } from "./whatsapp-entrada";

let db: Db;
let clinica: string;

const evento = (de: string, texto: string, { key, ...extra }: Record<string, unknown> = {}, id = `WA-${Math.random()}`) => ({
  event: "messages.upsert",
  instance: "syn-teste-syn",
  data: {
    key: { remoteJid: de, fromMe: false, id, ...((key as object) ?? {}) },
    pushName: "Breno",
    message: { conversation: texto },
    messageTimestamp: Math.floor(Date.now() / 1000),
    ...extra,
  },
});

beforeEach(async () => {
  db = await criarDbTeste();
  clinica = await criarClinica(db, null, { nome: "Teste SYN", nicho: "estetica" });
  await db.update(clinicaWhatsapp).set({ instancia: "syn-teste-syn", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, clinica));
});

describe("entrada direta do WhatsApp no painel", () => {
  it("QUALQUER número: cada um vira um contato com a conversa e a mensagem gravadas", async () => {
    expect(await receberEvento(db, evento("5511988887777@s.whatsapp.net", "Oi"))).toBe("gravada");
    expect(await receberEvento(db, evento("5521977776666@s.whatsapp.net", "Olá"))).toBe("gravada");
    expect(await receberEvento(db, evento("5531966665555@s.whatsapp.net", "Bom dia"))).toBe("gravada");
    const cs = await db.select().from(contatos).where(eq(contatos.clinicaId, clinica));
    expect(cs.map((c) => c.telefone).sort()).toEqual(["5511988887777", "5521977776666", "5531966665555"]);
    expect(cs[0].nome).toBe("Breno");
    const ms = await db.select().from(mensagens).where(eq(mensagens.clinicaId, clinica));
    expect(ms).toHaveLength(3);
    expect(ms.every((m) => m.direcao === "entrada" && m.origem === "paciente")).toBe(true);
  });

  it("a mesma mensagem duas vezes grava uma vez só", async () => {
    const e = evento("5511988887777@s.whatsapp.net", "Oi", {}, "WA-1");
    await receberEvento(db, e);
    expect(await receberEvento(db, e)).toBe("repetida");
    expect(await db.select().from(mensagens)).toHaveLength(1);
  });

  it("número escondido (@lid): usa o número de verdade quando vem junto", async () => {
    expect(telefoneDe({ key: { remoteJid: "123456789@lid", remoteJidAlt: "5511988887777@s.whatsapp.net" } })).toBe("5511988887777");
    expect(telefoneDe({ key: { remoteJid: "123456789@lid" } })).toBe("123456789@lid");
    expect(telefoneDe({ key: { remoteJid: "status@broadcast" } })).toBeNull();
  });

  it("mensagem mandada pelo celular da empresa entra como 'humano' (liga a pausa humana)", async () => {
    await receberEvento(db, evento("5511988887777@s.whatsapp.net", "Oi, aqui é a Ana", { key: { fromMe: true } }));
    const [m] = await db.select().from(mensagens);
    expect(m).toMatchObject({ direcao: "saida", origem: "humano" });
  });

  it("áudio e foto viram marcador; reação e apagar mensagem são ignoradas", () => {
    expect(textoDaMensagem({ audioMessage: {} })).toBe("[áudio]");
    expect(textoDaMensagem({ imageMessage: { caption: "olha" } })).toBe("[imagem] olha");
    expect(textoDaMensagem({ extendedTextMessage: { text: "link" } })).toBe("link");
    expect(textoDaMensagem({ ephemeralMessage: { message: { conversation: "sumindo" } } })).toBe("sumindo");
    expect(textoDaMensagem({ reactionMessage: { text: "👍" } })).toBeNull();
    expect(textoDaMensagem({ protocolMessage: {} })).toBeNull();
  });

  it("grupo do Controle vai para o recurso; instância sem dono não grava nada", async () => {
    const [r] = await db
      .insert(recursosControle)
      .values({ tipo: "grupo_whatsapp", nome: "Grupo X", slug: "grupo-x", whatsappGrupoId: "120363@g.us" })
      .returning();
    await receberEvento(db, { ...evento("120363@g.us", "oi grupo", { key: { participant: "5511988887777@s.whatsapp.net" } }) });
    const [m] = await db.select().from(mensagens);
    expect(m).toMatchObject({ recursoId: r.id, autorNome: "Breno", autorNumero: "5511988887777" });
    expect(await receberEvento(db, { ...evento("5511@s.whatsapp.net", "x"), instance: "nao-existe" })).toBe("ignorado: instância sem dono");
  });

  it("grupo que não é do painel não é nem gravado; com a IA ligada nele, é (22/12/2026)", async () => {
    const { ligarIaNoGrupo } = await import("./quem-responde");
    expect(await receberEvento(db, evento("120363555@g.us", "churrasco domingo"))).toBe("ignorado: grupo fora do painel");
    expect(await db.select().from(contatos)).toHaveLength(0);
    expect(await db.select().from(mensagens)).toHaveLength(0);
    await ligarIaNoGrupo(db, null, clinica, "120363555@g.us", true);
    expect(await receberEvento(db, evento("120363555@g.us", "oi"))).toBe("gravada");
  });

  it("dois números nossos no mesmo grupo: só o número do grupo trata", async () => {
    await db.insert(recursosControle).values({ tipo: "grupo_whatsapp", nome: "G", slug: "g", whatsappGrupoId: "120363777@g.us", config: { instancia: "syn-outra" } });
    expect(await receberEvento(db, evento("120363777@g.us", "oi"))).toBe("ignorado: grupo de outro número");
    expect(await db.select().from(mensagens)).toHaveLength(0);
  });

  it("de ponta a ponta: um número novo manda mensagem e a IA do painel responde para ele", async () => {
    await db.update(clinicaIa).set({ modoResposta: "ia", ligada: true, prompt: "Você é a Bia.", modelo: "claude-haiku-5-5", esperaSegundos: 0, ritmoModo: "padrao" }).where(eq(clinicaIa.clinicaId, clinica));
    await receberEvento(db, evento("5541955554444@s.whatsapp.net", "Oi, quanto custa?"));
    const enviarTexto = vi.fn(async () => "WA-OUT");
    const create = vi.fn(async () => ({ model: "claude-haiku-5-5", stop_reason: "end_turn", content: [{ type: "text", text: "Oi! Custa R$ 100." }], usage: { input_tokens: 10, output_tokens: 5 } }));
    const deps: DepsAtendente = {
      evo: async () => ({ enviarTexto }) as unknown as Evolution,
      claude: () => ({ beta: { messages: { create } } }) as unknown as ClienteIa,
      chave: async () => "sk-ant-teste",
      agora: () => new Date(Date.now() + 1000),
    };
    expect((await rodarAtendente(db, deps)).respondidas).toBe(1);
    expect(enviarTexto).toHaveBeenCalledWith("syn-teste-syn", "5541955554444", "Oi! Custa R$ 100.", expect.any(Number));
  });
});

describe("apontar as instâncias para o painel", () => {
  const evoFalsa = () =>
    ({
      status: vi.fn(async () => "conectado"),
      webhook: vi.fn(async () => ({ ativo: true, url: "https://webhook.syngroup.online/webhook/x", eventos: ["MESSAGES_UPSERT"] })),
      definirWebhook: vi.fn(async () => undefined),
      ouvirGrupos: vi.fn(async () => true),
    }) as unknown as Evolution;

  it("painel não se alcança pela rede interna: NÃO mexe em nada (continua no n8n)", async () => {
    const evo = evoFalsa();
    const r = await prepararEntrada(db, evo, (async () => {
      throw new Error("getaddrinfo ENOTFOUND");
    }) as unknown as typeof fetch);
    expect(r.ok).toBe(false);
    expect(evo.definirWebhook).not.toHaveBeenCalled();
  });

  it("desliga o WF 02 do n8n só quando tudo foi apontado para o painel", async () => {
    const desligar = vi.fn(async () => true);
    await prepararEntrada(db, evoFalsa(), (async () => {
      throw new Error("sem rede");
    }) as unknown as typeof fetch, desligar);
    expect(desligar).not.toHaveBeenCalled();
    await prepararEntrada(db, evoFalsa(), (async () => new Response("{}")) as unknown as typeof fetch, desligar);
    expect(desligar).toHaveBeenCalledTimes(1);
  });

  it("painel se alcança: aponta o webhook de cada instância para o painel", async () => {
    const evo = evoFalsa();
    const r = await prepararEntrada(db, evo, (async () => new Response("{}")) as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    expect(evo.definirWebhook).toHaveBeenCalledWith("syn-teste-syn", expect.stringMatching(/^http:\/\/agenciadeia_syn-central:3000\/api\/whatsapp\/entrada\/[0-9a-f]{48}$/));
    const [w] = await db.select().from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, clinica));
    expect(w.webhookUrl).toContain("/api/whatsapp/entrada/");
    expect(await destinoDoWebhook(db)).toBe(w.webhookUrl);
  });

  it("liga as mensagens de grupo SÓ no número que tem grupo no painel (22/12/2026)", async () => {
    const painel = (async () => new Response("{}")) as unknown as typeof fetch;
    const sem = evoFalsa();
    await prepararEntrada(db, sem, painel);
    expect(sem.ouvirGrupos).not.toHaveBeenCalled();
    await db.insert(recursosControle).values({ tipo: "grupo_whatsapp", nome: "Anotar", slug: "anotar", whatsappGrupoId: "120363888@g.us", config: { instancia: "syn-teste-syn" } });
    const com = evoFalsa();
    await prepararEntrada(db, com, painel);
    expect(com.ouvirGrupos).toHaveBeenCalledWith("syn-teste-syn");
    // a Evolution recusou: avisa no /api/saude, mas as mensagens privadas continuam no painel
    const ruim = { ...evoFalsa(), ouvirGrupos: vi.fn(async () => Promise.reject(new Error("erro 500"))) } as unknown as Evolution;
    const r = await prepararEntrada(db, ruim, painel);
    expect(r.ok).toBe(true);
    expect(r.detalhe).toContain("Grupos sem chegar: syn-teste-syn");
  });

  it("contato no endereço novo (@lid) com o número junto: anota para o digitando ir aos dois (14/12/2026)", async () => {
    const { lidDe } = await import("./whatsapp/lid");
    await receberEvento(db, evento("998877665544332@lid", "Oi", { key: { remoteJidAlt: "5541955551111@s.whatsapp.net" } }));
    expect(lidDe("syn-teste-syn", "5541955551111")).toBe("998877665544332@lid");
  });

  it("aviso de conexão: diz o estado e o motivo do WhatsApp (para /api/saude, 14/12/2026)", async () => {
    expect(await receberEvento(db, { event: "connection.update", instance: "syn-teste-syn", data: { state: "close", statusReason: 401 } })).toBe(
      "conexão syn-teste-syn: close (motivo 401)",
    );
  });
});
