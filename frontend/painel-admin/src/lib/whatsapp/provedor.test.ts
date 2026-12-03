import { describe, expect, it, vi } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { salvarChave } from "../integracoes/chaves";
import { criarMeta } from "../integracoes/meta";
import type { Evolution } from "../integracoes/evolution";
import { ligarTudoNaMeta } from "../meta-webhook";
import {
  META_DIGITANDO_MS,
  provedorDoCliente,
  provedorEvolution,
  provedorMeta,
} from "./provedor";

type Pedido = {
  url: string;
  metodo: string;
  corpo: Record<string, unknown> | null;
};

function metaFalsa(
  resposta: (p: Pedido) => unknown = () => ({
    messages: [{ id: "wamid.ABC" }],
  }),
) {
  const pedidos: Pedido[] = [];
  const meta = criarMeta({
    token: "tok",
    appSecret: "seg",
    fetch: (async (url: URL, init?: RequestInit) => {
      const p = {
        url: String(url),
        metodo: init?.method ?? "GET",
        corpo: init?.body ? JSON.parse(String(init.body)) : null,
      };
      pedidos.push(p);
      return new Response(JSON.stringify(resposta(p)), { status: 200 });
    }) as unknown as typeof fetch,
  });
  return { meta, pedidos };
}

describe("porta única de envio (etapa 3)", () => {
  it("Meta: 'digitando…' reenviado a cada 20 s enquanto espera, depois o texto; devolve o id", async () => {
    const { meta, pedidos } = metaFalsa();
    const esperas: number[] = [];
    const porta = provedorMeta(
      meta,
      "PN1",
      async (ms) => void esperas.push(ms),
    );
    const id = await porta.enviarTexto("+55 (11) 99999-0000", "Oi!", {
      digitarMs: 45_000,
      respondendo: "wamid.DOCONTATO",
    });
    expect(id).toBe("wamid.ABC");
    expect(esperas).toEqual([META_DIGITANDO_MS, META_DIGITANDO_MS, 5_000]);
    const digitando = pedidos.filter((p) => p.corpo?.status === "read");
    expect(digitando).toHaveLength(3);
    expect(digitando[0].corpo).toMatchObject({
      message_id: "wamid.DOCONTATO",
      typing_indicator: { type: "text" },
    });
    const texto = pedidos.at(-1)!;
    expect(texto.url).toContain("/PN1/messages");
    expect(texto.corpo).toMatchObject({
      messaging_product: "whatsapp",
      to: "5511999990000",
      type: "text",
      text: { body: "Oi!" },
    });
  });

  it("Meta: sem a mensagem do contato, só espera (não dá para mostrar 'digitando'); mídia e modelo no formato da Meta", async () => {
    const { meta, pedidos } = metaFalsa();
    const esperas: number[] = [];
    const porta = provedorMeta(
      meta,
      "PN1",
      async (ms) => void esperas.push(ms),
    );
    await porta.enviarTexto("5511999990000", "Lembrete", { digitarMs: 2_500 });
    expect(esperas).toEqual([2_500]);
    expect(pedidos.some((p) => p.corpo?.status === "read")).toBe(false);
    await porta.enviarMidia("5511999990000", {
      tipo: "image",
      url: "https://x/y.png",
      legenda: "foto",
    });
    expect(pedidos.at(-1)!.corpo).toMatchObject({
      type: "image",
      image: { link: "https://x/y.png", caption: "foto" },
    });
    await porta.enviarModelo("5511999990000", {
      nome: "lembrete_horario",
      variaveis: ["Ana", "sáb 05/12 às 09:00"],
    });
    expect(pedidos.at(-1)!.corpo).toMatchObject({
      type: "template",
      template: {
        name: "lembrete_horario",
        language: { code: "pt_BR" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "Ana" },
              { type: "text", text: "sáb 05/12 às 09:00" },
            ],
          },
        ],
      },
    });
    await porta.marcarLida("wamid.X");
    expect(pedidos.at(-1)!.corpo).toEqual({
      messaging_product: "whatsapp",
      status: "read",
      message_id: "wamid.X",
    });
  });

  it("Evolution: o 'digitando' vai junto com o envio; modelo não existe", async () => {
    const enviarTexto = vi.fn(async () => "ID1");
    const porta = provedorEvolution(
      async () => ({ enviarTexto }) as unknown as Evolution,
      "syn-sorriso",
    );
    expect(await porta.enviarTexto("5511", "Oi", { digitarMs: 3000 })).toBe(
      "ID1",
    );
    expect(enviarTexto).toHaveBeenCalledWith("syn-sorriso", "5511", "Oi", 3000);
    await expect(porta.enviarModelo("5511", { nome: "x" })).rejects.toThrow(
      /só existem na API oficial/,
    );
  });

  it("escolhe a porta pelo cliente e explica o que falta", async () => {
    const db = await criarDbTeste();
    const evo = async () => ({}) as Evolution;
    expect(
      (await provedorDoCliente(db, { instancia: "syn-a" }, evo)).tipo,
    ).toBe("evolution");
    await expect(
      provedorDoCliente(db, { instancia: null }, evo),
    ).rejects.toThrow(/não tem WhatsApp conectado/);
    await expect(
      provedorDoCliente(db, { instancia: null, conexao: "meta" }, evo),
    ).rejects.toThrow(/número da Meta não foi cadastrado/);
    await expect(
      provedorDoCliente(
        db,
        { instancia: null, conexao: "meta", metaPhoneNumberId: "PN1" },
        evo,
      ),
    ).rejects.toThrow(/Falta o token/);
    await salvarChave(db, null, "META_TOKEN", "EAAtoken123");
    expect(
      (
        await provedorDoCliente(
          db,
          { instancia: null, conexao: "meta", metaPhoneNumberId: "PN1" },
          evo,
        )
      ).tipo,
    ).toBe("meta");
  });

  it("'Ligar tudo automaticamente': cria o verify token, liga o webhook do app e a conta, sem abrir a Meta", async () => {
    const db = await criarDbTeste();
    await expect(ligarTudoNaMeta(db, null)).rejects.toThrow(/App Secret/);
    await salvarChave(db, null, "META_APP_SECRET", "seg");
    await salvarChave(db, null, "META_TOKEN", "EAAtoken123");
    const pedidos: Pedido[] = [];
    const criar: typeof criarMeta = (cfg) =>
      criarMeta({
        ...cfg,
        fetch: (async (url: URL, init?: RequestInit) => {
          pedidos.push({
            url: String(url),
            metodo: init?.method ?? "GET",
            corpo: null,
          });
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
          });
        }) as unknown as typeof fetch,
      });
    const r = await ligarTudoNaMeta(db, null, criar);
    expect(r.tokenNovo).toMatch(/^syn_/);
    const assinatura = pedidos.find((p) => p.url.includes("/subscriptions"))!;
    const q = new URL(assinatura.url).searchParams;
    expect(assinatura.metodo).toBe("POST");
    expect(q.get("callback_url")).toBe(
      "https://admin.syngroup.online/api/webhooks/meta",
    );
    expect(q.get("verify_token")).toBe(r.tokenNovo);
    expect(q.get("fields")).toBe("messages");
    expect(
      pedidos.some(
        (p) =>
          p.url.includes(`/${r.wabaId}/subscribed_apps`) && p.metodo === "POST",
      ),
    ).toBe(true);
    // da segunda vez, usa o verify token que já existe
    expect((await ligarTudoNaMeta(db, null, criar)).tokenNovo).toBeNull();
  });
});
