import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicaWhatsapp, mensagens } from "@/db/schema";
import { criarClinica } from "../clinicas";
import { salvarChave } from "../integracoes/chaves";
import { assinaturaValida } from "../integracoes/meta";
import type { Evolution } from "../integracoes/evolution";
import { processarAviso } from "../meta-webhook";
import { rodarAtendente, type DepsAtendente } from "../ia-atendente";
import { rodarCarteiro } from "../carteiro-ia";
import type { ClienteIa } from "../simulador";
import { createHmac } from "node:crypto";

/**
 * ETAPA 8 (03/12/2026): o caminho inteiro com o número de teste da Meta (+1 555 159 4932,
 * Phone Number ID 1479077198622938), sem internet: a Meta avisa (webhook assinado) → a mensagem entra
 * nas Conversas → a IA responde → a resposta sai pela API oficial (com "lida" e "digitando") → a Meta
 * avisa "entregue" e "lida" → os tiques mudam. A Evolution não é usada em nenhum momento.
 */
const PNID = "1479077198622938";
// a mensagem entra com a hora em que chegou; o atendente roda 2 min depois
const AGORA = new Date(Date.now() + 120_000);
const SEGREDO = "segredo-do-app-de-teste";

type Pedido = {
  url: string;
  metodo: string;
  corpo: Record<string, unknown> | null;
};
let pedidos: Pedido[] = [];
let db: Db;
let id: string;
let saidas = 0;

beforeEach(async () => {
  db = await criarDbTeste();
  id = await criarClinica(db, null, { nome: "Clínica Teste", nicho: "odonto" });
  await salvarChave(db, null, "META_TOKEN", "EAAtoken123");
  await salvarChave(db, null, "META_APP_SECRET", SEGREDO);
  await db
    .update(clinicaWhatsapp)
    .set({
      conexao: "meta",
      status: "conectado",
      metaPhoneNumberId: PNID,
      metaNumero: "+1 555-159-4932",
      metaStatus: "CONNECTED",
    })
    .where(eq(clinicaWhatsapp.clinicaId, id));
  await db
    .update(clinicaIa)
    .set({
      modoResposta: "ia",
      ligada: true,
      prompt: "Você é a Ana.",
      modelo: "claude-haiku-5-5",
    })
    .where(eq(clinicaIa.clinicaId, id));
  pedidos = [];
  saidas = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL, init?: RequestInit) => {
      const p = {
        url: String(url),
        metodo: init?.method ?? "GET",
        corpo: init?.body ? JSON.parse(String(init.body)) : null,
      };
      pedidos.push(p);
      if (p.url.includes(`${PNID}/messages`) && p.corpo?.type)
        return new Response(
          JSON.stringify({ messages: [{ id: `wamid.OUT${++saidas}` }] }),
        );
      return new Response(JSON.stringify({ success: true }));
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const aviso = (value: Record<string, unknown>) => ({
  object: "whatsapp_business_account",
  entry: [
    {
      id: "1416100513932277",
      changes: [
        {
          field: "messages",
          value: {
            messaging_product: "whatsapp",
            metadata: {
              phone_number_id: PNID,
              display_phone_number: "15551594932",
            },
            ...value,
          },
        },
      ],
    },
  ],
});

describe("ponta a ponta com o número de teste da Meta (etapa 8)", () => {
  it("chega pela Meta, a IA responde pela Meta e os tiques de entregue/lida mudam", async () => {
    // 1) a Meta manda o aviso assinado com o App Secret (o painel só aceita assim)
    const corpo = JSON.stringify(
      aviso({
        contacts: [{ profile: { name: "Matheus" }, wa_id: "5511988887777" }],
        messages: [
          {
            from: "5511988887777",
            id: "wamid.IN1",
            timestamp: String(Math.floor(AGORA.getTime() / 1000) - 120),
            type: "text",
            text: { body: "Oi, quanto custa a limpeza?" },
          },
        ],
      }),
    );
    const assinatura = `sha256=${createHmac("sha256", SEGREDO).update(corpo).digest("hex")}`;
    expect(assinaturaValida(corpo, assinatura, SEGREDO)).toBe(true);
    expect(assinaturaValida(corpo, "sha256=errada", SEGREDO)).toBe(false);
    await processarAviso(db, JSON.parse(corpo));

    const entrada = await db
      .select()
      .from(mensagens)
      .where(eq(mensagens.clinicaId, id));
    expect(entrada.map((m) => [m.texto, m.origem])).toEqual([
      ["Oi, quanto custa a limpeza?", "paciente"],
    ]);

    // 2) a IA responde (Claude de mentira); a Evolution nunca é chamada
    const evo = vi.fn(async () => {
      throw new Error("não devia usar a Evolution");
    });
    const create = vi.fn(async () => ({
      model: "claude-haiku-5-5",
      stop_reason: "end_turn",
      content: [{ type: "text", text: "A limpeza custa R$ 150. Quer marcar?" }],
      usage: { input_tokens: 10, output_tokens: 10 },
    }));
    const deps: DepsAtendente = {
      evo: evo as unknown as () => Promise<Evolution>,
      claude: () =>
        ({ beta: { messages: { create } } }) as unknown as ClienteIa,
      chave: async () => "sk-ant-teste",
      agora: () => AGORA,
    };
    await rodarAtendente(db, deps);
    for (let i = 1; i <= 3; i++)
      await rodarCarteiro(
        db,
        { ...deps, agora: () => new Date(AGORA.getTime() + i * 60_000) },
        true,
      );
    expect(evo).not.toHaveBeenCalled();

    const enviada = pedidos.find(
      (p) => p.url.includes(`${PNID}/messages`) && p.corpo?.type === "text",
    );
    expect(enviada?.corpo).toMatchObject({
      to: "5511988887777",
      type: "text",
      text: { body: "A limpeza custa R$ 150. Quer marcar?" },
    });
    // "lida" + "digitando…" na mensagem do contato antes de responder
    expect(
      pedidos.some(
        (p) =>
          p.corpo?.status === "read" && p.corpo?.message_id === "wamid.IN1",
      ),
    ).toBe(true);

    const [saiu] = await db
      .select()
      .from(mensagens)
      .where(eq(mensagens.whatsappId, "wamid.OUT1"));
    expect(saiu).toMatchObject({ origem: "ia", direcao: "saida" });

    // 3) a Meta avisa entregue e depois lida
    await processarAviso(
      db,
      aviso({
        statuses: [
          {
            id: "wamid.OUT1",
            status: "delivered",
            recipient_id: "5511988887777",
          },
        ],
      }),
    );
    expect(
      (
        await db
          .select()
          .from(mensagens)
          .where(eq(mensagens.whatsappId, "wamid.OUT1"))
      )[0].statusEntrega,
    ).toBe("delivered");
    await processarAviso(
      db,
      aviso({
        statuses: [
          { id: "wamid.OUT1", status: "read", recipient_id: "5511988887777" },
        ],
      }),
    );
    expect(
      (
        await db
          .select()
          .from(mensagens)
          .where(eq(mensagens.whatsappId, "wamid.OUT1"))
      )[0].statusEntrega,
    ).toBe("read");
  });
});
