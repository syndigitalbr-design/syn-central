import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { lerChave, salvarChave } from "./chaves";
import {
  assinaturaValida,
  configMeta,
  criarMeta,
  ErroMeta,
  META_PADRAO,
  novoVerifyToken,
  provaDoSegredo,
} from "./meta";
import { ultimasVerificacoes, verificarGrupo } from "./verificar";

const resposta = (status: number, corpo: unknown = {}) =>
  new Response(JSON.stringify(corpo), { status });
const GRUPO = "WhatsApp oficial (Meta)";

let db: Db;
beforeEach(async () => {
  db = await criarDbTeste();
});

describe("WhatsApp oficial (Meta): etapa 1", () => {
  it("prova do segredo e assinatura do webhook (HMAC-SHA256)", () => {
    expect(provaDoSegredo("tok", "seg")).toBe(
      createHmac("sha256", "seg").update("tok").digest("hex"),
    );
    const corpo = '{"object":"whatsapp_business_account"}';
    const assinatura = `sha256=${createHmac("sha256", "seg").update(corpo).digest("hex")}`;
    expect(assinaturaValida(corpo, assinatura, "seg")).toBe(true);
    expect(assinaturaValida(corpo, assinatura, "outro")).toBe(false);
    expect(assinaturaValida(`${corpo} `, assinatura, "seg")).toBe(false);
    expect(assinaturaValida(corpo, null, "seg")).toBe(false);
    expect(assinaturaValida(corpo, "md5=abc", "seg")).toBe(false);
  });

  it("verify token gerado é forte e sempre diferente", () => {
    const a = novoVerifyToken();
    expect(a).toMatch(/^syn_[0-9a-f]{48}$/);
    expect(novoVerifyToken()).not.toBe(a);
  });

  it("chama a Graph API com o token, a prova do segredo e a versão; traduz o erro de token", async () => {
    const urls: string[] = [];
    const cabecalhos: string[] = [];
    const meta = criarMeta({
      token: "tok",
      appSecret: "seg",
      fetch: (async (url: URL, init?: RequestInit) => {
        urls.push(String(url));
        cabecalhos.push(
          String((init?.headers as Record<string, string>)?.authorization),
        );
        return resposta(200, {
          data: [
            {
              id: "1",
              display_phone_number: "+1 555 159 4932",
              verified_name: "Test Number",
            },
          ],
        });
      }) as unknown as typeof fetch,
    });
    const numeros = await meta.numeros("999");
    expect(numeros[0].display_phone_number).toBe("+1 555 159 4932");
    expect(urls[0]).toContain(
      `https://graph.facebook.com/${META_PADRAO.versao}/999/phone_numbers`,
    );
    expect(urls[0]).toContain(
      `appsecret_proof=${provaDoSegredo("tok", "seg")}`,
    );
    expect(cabecalhos[0]).toBe("Bearer tok");

    const ruim = criarMeta({
      token: "x",
      fetch: (async () =>
        resposta(401, {
          error: { message: "Invalid OAuth", code: 190 },
        })) as unknown as typeof fetch,
    });
    await expect(ruim.conta("1")).rejects.toThrow(ErroMeta);
    await expect(ruim.conta("1")).rejects.toThrow(/Token da Meta inválido/);
  });

  it("chaves: só números nos IDs, versão no formato v25.0, verify token forte; padrões quando vazio", async () => {
    await expect(salvarChave(db, null, "META_APP_ID", "abc")).rejects.toThrow(
      /só números/,
    );
    await expect(
      salvarChave(db, null, "META_GRAPH_VERSAO", "25"),
    ).rejects.toThrow(/v25\.0/);
    await expect(
      salvarChave(db, null, "META_VERIFY_TOKEN", "curto"),
    ).rejects.toThrow(/Gerar/);
    const c = await configMeta(db);
    expect([c.appId, c.wabaId, c.versao, c.token]).toEqual([
      META_PADRAO.appId,
      META_PADRAO.wabaId,
      META_PADRAO.versao,
      undefined,
    ]);
    await salvarChave(db, null, "META_TOKEN", "EAAsegredo123");
    expect(await lerChave(db, "META_TOKEN")).toBe("EAAsegredo123");
  });

  it("verificar: app + segredo, token + conta (com os números) e verify token", async () => {
    await salvarChave(db, null, "META_APP_SECRET", "seg");
    await salvarChave(db, null, "META_TOKEN", "EAAbom");
    await salvarChave(db, null, "META_VERIFY_TOKEN", novoVerifyToken());
    const f = (async (url: URL) => {
      const u = String(url);
      if (u.includes(`/${META_PADRAO.appId}?`))
        return resposta(200, { id: META_PADRAO.appId, name: "SYN IA" });
      if (u.includes("/phone_numbers"))
        return resposta(200, {
          data: [
            { id: "1479077198622938", display_phone_number: "+1 555 159 4932" },
          ],
        });
      return resposta(200, { id: META_PADRAO.wabaId, name: "SYN Group" });
    }) as unknown as typeof fetch;
    const r = await verificarGrupo(db, GRUPO, { fetch: f });
    expect(r.find((x) => x.nome === "META_APP_SECRET")).toMatchObject({
      ok: true,
    });
    expect(r.find((x) => x.nome === "META_TOKEN")).toMatchObject({
      ok: true,
      detalhe: expect.stringContaining("SYN Group"),
    });
    expect(r.find((x) => x.nome === "META_WABA_ID")).toMatchObject({
      ok: true,
      detalhe: expect.stringContaining("+1 555 159 4932"),
    });
    expect(r.find((x) => x.nome === "META_VERIFY_TOKEN")).toMatchObject({
      ok: true,
    });
    const v = await ultimasVerificacoes(db);
    expect(v.META_TOKEN.ok).toBe(true);

    // token recusado pela Meta
    const recusa = (async (url: URL) =>
      String(url).includes(`/${META_PADRAO.appId}?`)
        ? resposta(200, { id: "1" })
        : resposta(401, {
            error: { code: 190, message: "x" },
          })) as unknown as typeof fetch;
    const r2 = await verificarGrupo(db, GRUPO, { fetch: recusa });
    expect(r2.find((x) => x.nome === "META_TOKEN")).toMatchObject({
      ok: false,
    });
  });

  it("verificar: sem nada salvo, diz o que falta (sem chamar a Meta)", async () => {
    let chamou = false;
    const r = await verificarGrupo(db, GRUPO, {
      fetch: (async () => {
        chamou = true;
        return resposta(200);
      }) as unknown as typeof fetch,
    });
    expect(
      r
        .filter((x) => x.ok === false)
        .map((x) => x.nome)
        .sort(),
    ).toEqual(["META_APP_SECRET", "META_TOKEN", "META_VERIFY_TOKEN"]);
    expect(chamou).toBe(false);
  });
});
