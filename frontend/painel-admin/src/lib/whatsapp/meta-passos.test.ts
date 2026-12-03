import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { criarClinica } from "../clinicas";
import { salvarChave } from "../integracoes/chaves";
import { mostrarBoasVindas } from "../cliente/recursos";
import { listarModelos } from "./meta-modelos";
import { confirmarPasso, conferirPassos } from "./meta-passos";

let db: Db;
let responder: (u: string) => unknown = () => ({});
beforeEach(async () => {
  db = await criarDbTeste();
  await criarClinica(db, null, { nome: "Sorriso", nicho: "odonto" });
  responder = () => ({});
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL) => {
      const u = String(url);
      const r = responder(u);
      if (r instanceof Response) return r;
      return new Response(JSON.stringify(r), { status: 200 });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const estado = async () =>
  Object.fromEntries((await conferirPassos(db)).map((p) => [p.id, p.estado]));

describe("assistente sem abrir a Meta (etapa 7)", () => {
  it("sem nada colado: segredo, token e webhook faltam; pagamento e verificação para conferir", async () => {
    const e = await estado();
    expect(e).toMatchObject({
      segredo: "falta",
      token: "falta",
      webhook: "falta",
      pagamento: "conferir",
      verificacao: "conferir",
      numeros: "conferir",
    });
  });

  it("com tudo certo na Meta: os passos ficam prontos sozinhos", async () => {
    await salvarChave(db, null, "META_APP_SECRET", "segredo-do-app-123456");
    await salvarChave(db, null, "META_TOKEN", "EAAtoken123");
    responder = (u) => {
      if (u.includes("debug_token"))
        return { data: { is_valid: true, expires_at: 0 } };
      if (u.includes("subscribed_apps"))
        return {
          data: [{ whatsapp_business_api_data: { id: "1454851399613175" } }],
        };
      if (u.includes("primary_funding_id"))
        return { primary_funding_id: "123" };
      if (u.includes("verification_status"))
        return { verification_status: "verified" };
      if (u.includes("message_templates"))
        return {
          data: [
            {
              id: "1",
              name: "syn_lembrete_horario",
              status: "APPROVED",
              language: "pt_BR",
            },
            {
              id: "2",
              name: "syn_retomar_conversa",
              status: "APPROVED",
              language: "pt_BR",
            },
          ],
        };
      return { id: "1454851399613175", name: "SYN IA" };
    };
    await listarModelos(db, true);
    const e = await estado();
    expect(e).toMatchObject({
      segredo: "ok",
      token: "ok",
      pagamento: "ok",
      verificacao: "ok",
      modelos: "ok",
    });
    // webhook: conta ligada, mas a Meta ainda não conferiu o endereço
    expect(e.webhook).toBe("falta");
  });

  it("token temporário: avisa quando vence", async () => {
    await salvarChave(db, null, "META_APP_SECRET", "segredo-do-app-123456");
    await salvarChave(db, null, "META_TOKEN", "EAAtoken123");
    responder = (u) =>
      u.includes("debug_token")
        ? {
            data: {
              is_valid: true,
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            },
          }
        : {};
    const t = (await conferirPassos(db)).find((p) => p.id === "token")!;
    expect(t.estado).toBe("falta");
    expect(t.situacao).toMatch(/temporário/);
  });

  it('"Já fiz" vale quando a Meta não deixa conferir, e dá para desfazer', async () => {
    await confirmarPasso(db, null, "pagamento", true);
    expect((await estado()).pagamento).toBe("ok");
    await confirmarPasso(db, null, "pagamento", false);
    expect((await estado()).pagamento).toBe("conferir");
  });

  it("painel do cliente: quem está na API oficial não cai nas boas-vindas do QR", () => {
    expect(
      mostrarBoasVindas(
        {
          whatsapp: "desconectado",
          numero: null,
          jaUsou: false,
          conexao: "meta",
        },
        false,
      ),
    ).toBe(false);
    expect(
      mostrarBoasVindas(
        {
          whatsapp: "desconectado",
          numero: null,
          jaUsou: false,
          conexao: "evolution",
        },
        false,
      ),
    ).toBe(true);
  });
});
