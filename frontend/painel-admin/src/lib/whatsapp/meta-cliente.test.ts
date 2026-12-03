import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaWhatsapp, contatos, mensagens } from "@/db/schema";
import { criarClinica } from "../clinicas";
import { salvarChave } from "../integracoes/chaves";
import { processarAviso } from "../meta-webhook";
import { sincronizarWhatsapp } from "../whatsapp";
import type { Evolution } from "../integracoes/evolution";
import {
  ativarNumeroMeta,
  cadastrarNumeroMeta,
  conferirNumeroMeta,
  escolherConexao,
  salvarPerfilMeta,
} from "./meta-cliente";
import {
  mensagensDoAviso,
  paraFormatoComum,
  statusesDoAviso,
} from "./meta-entrada";
import { whatsappPronto } from "./provedor";

type Pedido = {
  url: string;
  metodo: string;
  corpo: Record<string, unknown> | null;
};
let pedidos: Pedido[] = [];
let responder: (p: Pedido) => unknown = () => ({});

let db: Db;
let id: string;
beforeEach(async () => {
  db = await criarDbTeste();
  id = await criarClinica(db, null, { nome: "Sorriso", nicho: "odonto" });
  await salvarChave(db, null, "META_TOKEN", "EAAtoken123");
  pedidos = [];
  responder = () => ({});
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL, init?: RequestInit) => {
      const p = {
        url: String(url),
        metodo: init?.method ?? "GET",
        corpo: init?.body ? JSON.parse(String(init.body)) : null,
      };
      pedidos.push(p);
      return new Response(JSON.stringify(responder(p)), { status: 200 });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const w = async () =>
  (
    await db
      .select()
      .from(clinicaWhatsapp)
      .where(eq(clinicaWhatsapp.clinicaId, id))
  )[0];

describe("API oficial por cliente (etapa 4)", () => {
  it("escolher Meta, conferir o número: grava o que a Meta devolve e o cliente fica 'conectado'", async () => {
    await escolherConexao(db, null, id, "meta");
    expect((await w()).status).not.toBe("conectado");
    responder = () => ({
      id: "PN1",
      display_phone_number: "+1 555-159-4932",
      verified_name: "Test Number",
      quality_rating: "GREEN",
      messaging_limit_tier: "TIER_250",
      status: "CONNECTED",
    });
    await conferirNumeroMeta(db, null, id, {
      phoneNumberId: "1479077198622938",
    });
    const x = await w();
    expect([
      x.conexao,
      x.metaNumero,
      x.metaNome,
      x.metaQualidade,
      x.metaLimite,
      x.metaStatus,
      x.status,
      x.numero,
    ]).toEqual([
      "meta",
      "+1 555-159-4932",
      "Test Number",
      "GREEN",
      "TIER_250",
      "CONNECTED",
      "conectado",
      "15551594932",
    ]);
    expect(whatsappPronto(x)).toBe(true);
    // voltar para a Evolution: sem instância, fica sem conexão (não manda pela Meta por engano)
    await escolherConexao(db, null, id, "evolution");
    expect(whatsappPronto(await w())).toBe(false);
    await expect(
      conferirNumeroMeta(db, null, id, { phoneNumberId: "abc" }),
    ).rejects.toThrow(/só números/);
  });

  it("cadastrar número novo pelo painel: cria na conta, pede o SMS, ativa com o código e um PIN guardado cifrado", async () => {
    responder = (p) =>
      p.url.includes("/phone_numbers")
        ? { id: "PN9" }
        : p.url.includes("?fields=")
          ? {
              id: "PN9",
              status: "CONNECTED",
              display_phone_number: "+55 11 99999-0000",
            }
          : { success: true };
    await cadastrarNumeroMeta(db, null, id, {
      pais: "55",
      numero: "(11) 99999-0000",
      nomeExibido: "Clínica Sorriso",
    });
    expect(pedidos[0].corpo).toEqual({
      cc: "55",
      phone_number: "11999990000",
      verified_name: "Clínica Sorriso",
    });
    expect(pedidos[1].url).toContain("/PN9/request_code");
    expect(pedidos[1].corpo).toMatchObject({
      code_method: "SMS",
      language: "pt_BR",
    });
    expect((await w()).metaStatus).toBe("PENDENTE_CODIGO");
    await ativarNumeroMeta(db, null, id, "123-456");
    const verificar = pedidos.find((p) => p.url.includes("/verify_code"))!;
    expect(verificar.corpo).toEqual({ code: "123456" });
    const registrar = pedidos.find((p) => p.url.includes("/register"))!;
    expect(String(registrar.corpo?.pin)).toMatch(/^\d{6}$/);
    const x = await w();
    expect(x.metaPinCifrado).toBeTruthy();
    expect(x.metaPinCifrado).not.toContain(String(registrar.corpo?.pin));
    expect(x.metaStatus).toBe("CONNECTED");
    await expect(
      cadastrarNumeroMeta(db, null, id, {
        pais: "55",
        numero: "123",
        nomeExibido: "X",
      }),
    ).rejects.toThrow(/Confira o número/);
  });

  it("perfil da empresa: só sites com https e e-mail válido", async () => {
    await db
      .update(clinicaWhatsapp)
      .set({ metaPhoneNumberId: "PN1" })
      .where(eq(clinicaWhatsapp.clinicaId, id));
    await salvarPerfilMeta(db, null, id, {
      about: "Atendimento 24 h",
      websites: ["https://sorriso.com", "lixo"],
      email: "a@b.com",
      vertical: "HEALTH",
    });
    expect(pedidos[0].url).toContain("/PN1/whatsapp_business_profile");
    expect(pedidos[0].corpo).toEqual({
      messaging_product: "whatsapp",
      about: "Atendimento 24 h",
      websites: ["https://sorriso.com"],
      email: "a@b.com",
      vertical: "HEALTH",
    });
    await expect(
      salvarPerfilMeta(db, null, id, { email: "errado" }),
    ).rejects.toThrow(/e-mail/);
  });

  it("a sincronização com a Evolution não mexe em cliente da Meta", async () => {
    await db
      .update(clinicaWhatsapp)
      .set({ conexao: "meta", status: "conectado", metaPhoneNumberId: "PN1" })
      .where(eq(clinicaWhatsapp.clinicaId, id));
    const evo = {
      status: vi.fn(async () => "desconectado"),
    } as unknown as Evolution;
    expect(await sincronizarWhatsapp(db, evo, id)).toBe("conectado");
    expect(evo.status).not.toHaveBeenCalled();
  });

  it("mensagem da Meta entra nas Conversas do cliente certo; status de entrega atualiza a mensagem", async () => {
    await db
      .update(clinicaWhatsapp)
      .set({ conexao: "meta", status: "conectado", metaPhoneNumberId: "PN1" })
      .where(eq(clinicaWhatsapp.clinicaId, id));
    const aviso = {
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                metadata: { phone_number_id: "PN1" },
                contacts: [
                  { wa_id: "5511988887777", profile: { name: "Maria Souza" } },
                ],
                messages: [
                  {
                    id: "wamid.1",
                    from: "5511988887777",
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: "text",
                    text: { body: "Oi, tem horário amanhã?" },
                  },
                  {
                    id: "wamid.2",
                    from: "5511988887777",
                    type: "reaction",
                    reaction: {},
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    await processarAviso(db, aviso);
    const [contato] = await db
      .select()
      .from(contatos)
      .where(eq(contatos.clinicaId, id));
    expect([contato.telefone, contato.nome]).toEqual([
      "5511988887777",
      "Maria Souza",
    ]);
    const ms = await db
      .select()
      .from(mensagens)
      .where(eq(mensagens.clinicaId, id));
    expect(ms.map((m) => [m.texto, m.origem, m.whatsappId])).toEqual([
      ["Oi, tem horário amanhã?", "paciente", "wamid.1"],
    ]);
    // a mesma mensagem de novo (a Meta reenvia) não duplica
    await processarAviso(db, aviso);
    expect(
      await db.select().from(mensagens).where(eq(mensagens.clinicaId, id)),
    ).toHaveLength(1);
    // aviso de entrega de uma mensagem que saiu
    await db
      .insert(mensagens)
      .values({
        clinicaId: id,
        conversaId: ms[0].conversaId,
        direcao: "saida",
        origem: "ia",
        texto: "Temos sim!",
        whatsappId: "wamid.SAIU",
      });
    await processarAviso(db, {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "PN1" },
                statuses: [{ id: "wamid.SAIU", status: "read" }],
              },
            },
          ],
        },
      ],
    });
    const [saiu] = await db
      .select()
      .from(mensagens)
      .where(eq(mensagens.whatsappId, "wamid.SAIU"));
    expect(saiu.statusEntrega).toBe("read");
    // número que não é de nenhum cliente: ignora
    await processarAviso(db, {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "OUTRO" },
                messages: [
                  {
                    id: "wamid.X",
                    from: "5511",
                    type: "text",
                    text: { body: "oi" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(
      await db
        .select()
        .from(mensagens)
        .where(eq(mensagens.whatsappId, "wamid.X")),
    ).toHaveLength(0);
  });

  it("tradução das mensagens da Meta para o formato comum", () => {
    expect(
      paraFormatoComum({
        id: "w",
        from: "55",
        type: "audio",
        audio: { id: "MID" },
      })?.message,
    ).toEqual({ audioMessage: { seconds: 0 }, metaMidiaId: "MID" });
    expect(
      paraFormatoComum({
        id: "w",
        from: "55",
        type: "interactive",
        interactive: { button_reply: { title: "Sim, confirmo" } },
      })?.message,
    ).toEqual({
      buttonsResponseMessage: { selectedDisplayText: "Sim, confirmo" },
    });
    expect(
      paraFormatoComum({ id: "w", from: "55", type: "unsupported" }),
    ).toBeNull();
    expect(
      mensagensDoAviso({
        entry: [
          {
            changes: [
              { value: { messages: [{ id: "w", from: "1", type: "text" }] } },
            ],
          },
        ],
      }),
    ).toEqual([]);
    expect(
      statusesDoAviso({
        entry: [
          {
            changes: [
              {
                value: {
                  statuses: [
                    {
                      id: "w",
                      status: "failed",
                      errors: [{ title: "Re-engagement" }],
                    },
                  ],
                },
              },
            ],
          },
        ],
      }),
    ).toEqual([{ id: "w", status: "failed", erro: "Re-engagement" }]);
  });
});
