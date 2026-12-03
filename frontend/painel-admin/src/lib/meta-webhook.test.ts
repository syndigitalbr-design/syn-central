import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { salvarChave } from "./integracoes/chaves";
import {
  conferirAssinatura,
  conferirEndereco,
  lerSituacaoWebhookMeta,
  problemaRecente,
  registrarAviso,
  resumirAviso,
} from "./meta-webhook";

const VERIFY = "syn_0123456789abcdef0123456789abcdef";
const assinar = (corpo: string, segredo = "seg") =>
  `sha256=${createHmac("sha256", segredo).update(corpo).digest("hex")}`;
const q = (o: Record<string, string>) => new URLSearchParams(o);
const agora = new Date("2026-12-03T15:00:00Z");

let db: Db;
beforeEach(async () => {
  db = await criarDbTeste();
});

describe("webhook da Meta (etapa 2)", () => {
  it("GET: devolve o desafio só com o verify token certo; anota quando a Meta conferiu", async () => {
    expect(
      (
        await conferirEndereco(
          db,
          q({
            "hub.mode": "subscribe",
            "hub.verify_token": VERIFY,
            "hub.challenge": "123",
          }),
          agora,
        )
      ).status,
    ).toBe(403);
    expect((await lerSituacaoWebhookMeta(db)).ultimoErro?.motivo).toMatch(
      /não está salvo/,
    );
    await salvarChave(db, null, "META_VERIFY_TOKEN", VERIFY);
    expect(
      await conferirEndereco(
        db,
        q({
          "hub.mode": "subscribe",
          "hub.verify_token": "errado-errado-errado-errado",
          "hub.challenge": "123",
        }),
        agora,
      ),
    ).toEqual({ status: 403, corpo: "não" });
    expect(
      await conferirEndereco(
        db,
        q({
          "hub.mode": "subscribe",
          "hub.verify_token": VERIFY,
          "hub.challenge": "123456",
        }),
        agora,
      ),
    ).toEqual({ status: 200, corpo: "123456" });
    expect((await lerSituacaoWebhookMeta(db)).verificadoEm).toBe(
      agora.toISOString(),
    );
    expect(
      (await conferirEndereco(db, q({ "hub.mode": "outro" }), agora)).status,
    ).toBe(400);
  });

  it("POST: assinatura certa passa; errada, ou sem App Secret salvo, não passa e vira aviso", async () => {
    const corpo = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [],
    });
    expect(await conferirAssinatura(db, corpo, assinar(corpo), agora)).toBe(
      false,
    );
    expect((await lerSituacaoWebhookMeta(db)).ultimoErro?.motivo).toMatch(
      /App Secret não está salvo/,
    );
    await salvarChave(db, null, "META_APP_SECRET", "seg");
    expect(await conferirAssinatura(db, corpo, assinar(corpo), agora)).toBe(
      true,
    );
    expect(
      await conferirAssinatura(db, corpo, assinar(corpo, "outro"), agora),
    ).toBe(false);
    expect(await conferirAssinatura(db, corpo, null, agora)).toBe(false);
    expect((await lerSituacaoWebhookMeta(db)).ultimoErro?.motivo).toMatch(
      /assinatura errada/,
    );
  });

  it("registra o aviso aceito com um resumo (sem o conteúdo das mensagens)", async () => {
    const aviso = {
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                metadata: { phone_number_id: "1479077198622938" },
                messages: [
                  { type: "text", text: { body: "segredo do paciente" } },
                  { type: "audio" },
                ],
                statuses: [{ status: "delivered" }],
              },
            },
          ],
        },
      ],
    };
    expect(resumirAviso(aviso)).toBe(
      "mensagem text, mensagem audio, status delivered · número 1479077198622938",
    );
    await registrarAviso(db, JSON.stringify(aviso), agora);
    await registrarAviso(db, JSON.stringify(aviso), agora);
    const s = await lerSituacaoWebhookMeta(db);
    expect(s.total).toBe(2);
    expect(s.ultimoResumo).not.toContain("segredo");
  });

  it("Início: avisa problema das últimas 24 h, se depois dele nada deu certo", () => {
    const erro = {
      em: "2026-12-03T14:00:00.000Z",
      motivo: "assinatura errada",
    };
    expect(problemaRecente({ ultimoErro: erro }, agora)).toBe(
      "assinatura errada",
    );
    expect(
      problemaRecente(
        { ultimoErro: erro, ultimaEm: "2026-12-03T14:30:00.000Z" },
        agora,
      ),
    ).toBeNull();
    expect(
      problemaRecente(
        { ultimoErro: { ...erro, em: "2026-12-01T10:00:00.000Z" } },
        agora,
      ),
    ).toBeNull();
    expect(problemaRecente({}, agora)).toBeNull();
  });
});
