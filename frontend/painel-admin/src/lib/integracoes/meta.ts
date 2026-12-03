import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Db } from "@/db";
import { lerChave } from "./chaves";
import { IntegracaoIndisponivel } from "./http";

/**
 * WHATSAPP OFICIAL (Meta Cloud API) — conversa com a Graph API da Meta (03/12/2026, etapa 1 do
 * briefing da API oficial). Os segredos (App Secret, token permanente, verify token) vêm SEMPRE de
 * Configurações → APIs (cifrados no banco); nunca do código, do git nem de log.
 *
 * Cada chamada com token vai com `appsecret_proof` (HMAC do token com o App Secret), que a Meta usa
 * para provar que o pedido saiu do nosso servidor.
 */

/** Dados que NÃO são segredo (app SYN IA). Valem quando o campo de Configurações → APIs está vazio. */
export const META_PADRAO = {
  appId: "1454851399613175",
  wabaId: "1416100513932277",
  versao: "v25.0",
} as const;

export class ErroMeta extends Error {
  constructor(
    mensagem: string,
    public status: number,
    public codigo?: number,
  ) {
    super(mensagem);
    this.name = "ErroMeta";
  }
}

export type ConfigMeta = {
  token: string;
  appSecret?: string;
  versao?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

/** HMAC-SHA256 do token com o App Secret, em hex (appsecret_proof da Meta). */
export const provaDoSegredo = (token: string, appSecret: string) =>
  createHmac("sha256", appSecret).update(token).digest("hex");

/** Confere a assinatura X-Hub-Signature-256 ("sha256=…") de um webhook com o corpo CRU. */
export function assinaturaValida(
  corpoCru: string | Buffer,
  assinatura: string | null,
  appSecret: string,
) {
  if (!assinatura?.startsWith("sha256=")) return false;
  const esperada = Buffer.from(
    createHmac("sha256", appSecret).update(corpoCru).digest("hex"),
  );
  const recebida = Buffer.from(assinatura.slice(7));
  return (
    esperada.length === recebida.length && timingSafeEqual(esperada, recebida)
  );
}

/** Um verify token novo, forte (o painel gera; os sócios colam o mesmo no app da Meta). */
export const novoVerifyToken = () => `syn_${randomBytes(24).toString("hex")}`;

export function criarMeta(cfg: ConfigMeta) {
  const versao = cfg.versao?.trim() || META_PADRAO.versao;
  const base = `https://graph.facebook.com/${versao}`;

  async function chamar<T>(
    metodo: string,
    caminho: string,
    corpo?: unknown,
    comToken = true,
  ): Promise<T> {
    const url = new URL(`${base}/${caminho.replace(/^\/+/, "")}`);
    if (comToken && cfg.appSecret)
      url.searchParams.set(
        "appsecret_proof",
        provaDoSegredo(cfg.token, cfg.appSecret),
      );
    let r: Response;
    try {
      r = await (cfg.fetch ?? fetch)(url, {
        method: metodo,
        headers: {
          ...(comToken ? { authorization: `Bearer ${cfg.token}` } : {}),
          ...(corpo ? { "content-type": "application/json" } : {}),
        },
        body: corpo ? JSON.stringify(corpo) : undefined,
        signal: AbortSignal.timeout(cfg.timeoutMs ?? 10_000),
        cache: "no-store",
      });
    } catch (e) {
      throw new IntegracaoIndisponivel(
        "Meta",
        e instanceof Error && e.name === "TimeoutError"
          ? "demorou demais"
          : "sem conexão",
      );
    }
    if (r.status >= 500)
      throw new IntegracaoIndisponivel("Meta", `erro ${r.status}`);
    const j = (await r.json().catch(() => ({}))) as T & {
      error?: { message?: string; code?: number };
    };
    if (!r.ok || j.error)
      throw new ErroMeta(
        traduzir(j.error?.message, j.error?.code, r.status),
        r.status,
        j.error?.code,
      );
    return j;
  }

  return {
    versao,
    /** Confere App ID + App Secret com o token do próprio app ("id|segredo"). */
    async app(appId: string, appSecret: string) {
      const url = `${appId}?fields=id,name&access_token=${encodeURIComponent(`${appId}|${appSecret}`)}`;
      return chamar<{ id: string; name?: string }>(
        "GET",
        url,
        undefined,
        false,
      );
    },
    /** A conta do WhatsApp Business (WABA): nome e se o token enxerga ela. */
    async conta(wabaId: string) {
      return chamar<{ id: string; name?: string }>(
        "GET",
        `${wabaId}?fields=id,name`,
      );
    },
    /** Números da conta: número exibido, nome verificado, qualidade. */
    async numeros(wabaId: string) {
      const r = await chamar<{
        data?: {
          id: string;
          display_phone_number?: string;
          verified_name?: string;
          quality_rating?: string;
        }[];
      }>(
        "GET",
        `${wabaId}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating`,
      );
      return r.data ?? [];
    },
    // ── Números (etapa 4: tudo pelo painel, sem abrir a Meta) ──
    /** Um número: exibido, nome verificado, qualidade, limite de mensagens e situação. */
    async numero(phoneNumberId: string) {
      return chamar<{
        id: string;
        display_phone_number?: string;
        verified_name?: string;
        quality_rating?: string;
        messaging_limit_tier?: string;
        status?: string;
        name_status?: string;
        code_verification_status?: string;
      }>(
        "GET",
        `${phoneNumberId}?fields=id,display_phone_number,verified_name,quality_rating,messaging_limit_tier,status,name_status,code_verification_status`,
      );
    },
    /** Cadastra um número novo na conta (WABA). Devolve o Phone Number ID. */
    async criarNumero(
      wabaId: string,
      ddi: string,
      numero: string,
      nomeExibido: string,
    ) {
      return chamar<{ id: string }>("POST", `${wabaId}/phone_numbers`, {
        cc: ddi,
        phone_number: numero,
        verified_name: nomeExibido,
      });
    },
    /** Pede o código de verificação por SMS ou ligação. */
    async pedirCodigo(phoneNumberId: string, metodo: "SMS" | "VOICE") {
      return chamar<{ success?: boolean }>(
        "POST",
        `${phoneNumberId}/request_code`,
        { code_method: metodo, language: "pt_BR" },
      );
    },
    /** Confere o código que chegou. */
    async verificarCodigo(phoneNumberId: string, codigo: string) {
      return chamar<{ success?: boolean }>(
        "POST",
        `${phoneNumberId}/verify_code`,
        { code: codigo },
      );
    },
    /** Ativa o número na API (com o PIN de duas etapas). */
    async registrar(phoneNumberId: string, pin: string) {
      return chamar<{ success?: boolean }>(
        "POST",
        `${phoneNumberId}/register`,
        { messaging_product: "whatsapp", pin },
      );
    },
    /** Perfil da empresa no WhatsApp. */
    async perfil(phoneNumberId: string) {
      const r = await chamar<{
        data?: {
          about?: string;
          address?: string;
          description?: string;
          email?: string;
          websites?: string[];
          vertical?: string;
          profile_picture_url?: string;
        }[];
      }>(
        "GET",
        `${phoneNumberId}/whatsapp_business_profile?fields=about,address,description,email,websites,vertical,profile_picture_url`,
      );
      return r.data?.[0] ?? {};
    },
    async salvarPerfil(
      phoneNumberId: string,
      p: {
        about?: string;
        description?: string;
        address?: string;
        email?: string;
        websites?: string[];
        vertical?: string;
      },
    ) {
      const corpo = Object.fromEntries(
        Object.entries(p).filter(([, v]) => v !== undefined && v !== ""),
      );
      return chamar<{ success?: boolean }>(
        "POST",
        `${phoneNumberId}/whatsapp_business_profile`,
        { messaging_product: "whatsapp", ...corpo },
      );
    },
    /** Baixa uma mídia recebida (áudio, foto…): primeiro o endereço, depois o arquivo (com o token). */
    async baixarMidia(
      mediaId: string,
    ): Promise<{ base64: string; mimetype: string }> {
      const m = await chamar<{ url?: string; mime_type?: string }>(
        "GET",
        mediaId,
      );
      if (!m.url) throw new Error("A Meta não deu o endereço da mídia.");
      let r: Response;
      try {
        r = await (cfg.fetch ?? fetch)(m.url, {
          headers: { authorization: `Bearer ${cfg.token}` },
          signal: AbortSignal.timeout(30_000),
          cache: "no-store",
        });
      } catch {
        throw new IntegracaoIndisponivel("Meta", "não deu para baixar a mídia");
      }
      if (!r.ok)
        throw new ErroMeta(
          `A Meta não entregou a mídia (erro ${r.status}).`,
          r.status,
        );
      return {
        base64: Buffer.from(await r.arrayBuffer()).toString("base64"),
        mimetype: m.mime_type ?? "audio/ogg",
      };
    },
    // ── Gastos e conferências (etapas 6 e 7) ──
    /** Gastos por dia, número, categoria e tipo (pricing_analytics). Início e fim em segundos (unix). */
    async gastos(wabaId: string, inicio: number, fim: number) {
      const r = await chamar<{
        pricing_analytics?: {
          data?: {
            data_points?: {
              start: number;
              end: number;
              phone_number?: string;
              pricing_category?: string;
              pricing_type?: string;
              volume?: number;
              cost?: number;
            }[];
          }[];
        };
      }>(
        "GET",
        `${wabaId}?fields=pricing_analytics.start(${Math.floor(inicio)}).end(${Math.floor(fim)}).granularity(DAILY).dimensions(PHONE,PRICING_CATEGORY,PRICING_TYPE)`,
      );
      return (r.pricing_analytics?.data ?? []).flatMap(
        (d) => d.data_points ?? [],
      );
    },
    /** Um campo qualquer de um objeto da Meta (ex.: currency da conta, name_status do número). */
    async campo<T = unknown>(
      id: string,
      campo: string,
    ): Promise<T | undefined> {
      const r = await chamar<Record<string, unknown>>(
        "GET",
        `${id}?fields=${campo}`,
      );
      return r[campo] as T | undefined;
    },
    /** O token é permanente? (debug_token, com o token do app). */
    async infoDoToken(appId: string, appSecret: string) {
      const u = `debug_token?input_token=${encodeURIComponent(cfg.token)}&access_token=${encodeURIComponent(`${appId}|${appSecret}`)}`;
      const r = await chamar<{
        data?: {
          is_valid?: boolean;
          expires_at?: number;
          scopes?: string[];
          type?: string;
        };
      }>("GET", u, undefined, false);
      return r.data ?? {};
    },
    // ── Modelos (etapa 5) ──
    async modelos(wabaId: string) {
      const r = await chamar<{
        data?: {
          id: string;
          name: string;
          status?: string;
          category?: string;
          language?: string;
          rejected_reason?: string;
          components?: { type: string; text?: string }[];
        }[];
      }>(
        "GET",
        `${wabaId}/message_templates?fields=id,name,status,category,language,rejected_reason,components&limit=200`,
      );
      return r.data ?? [];
    },
    async criarModelo(
      wabaId: string,
      m: {
        nome: string;
        categoria: "UTILITY" | "MARKETING";
        idioma: string;
        texto: string;
        exemplo: string[];
      },
    ) {
      return chamar<{ id: string; status?: string }>(
        "POST",
        `${wabaId}/message_templates`,
        {
          name: m.nome,
          category: m.categoria,
          language: m.idioma,
          components: [
            {
              type: "BODY",
              text: m.texto,
              ...(m.exemplo.length
                ? { example: { body_text: [m.exemplo] } }
                : {}),
            },
          ],
        },
      );
    },
    async apagarModelo(wabaId: string, nome: string) {
      return chamar<{ success?: boolean }>(
        "DELETE",
        `${wabaId}/message_templates?name=${encodeURIComponent(nome)}`,
      );
    },
    /** Manda uma mensagem pelo número (texto, mídia, modelo…). Devolve o id da mensagem (wamid). */
    async enviar(phoneNumberId: string, corpo: Record<string, unknown>) {
      const r = await chamar<{ messages?: { id?: string }[] }>(
        "POST",
        `${phoneNumberId}/messages`,
        { messaging_product: "whatsapp", ...corpo },
      );
      return r.messages?.[0]?.id ?? null;
    },
    /** Marca a mensagem recebida como lida e, com `digitando`, mostra "digitando…" (até ~25 s ou até responder). */
    async lida(phoneNumberId: string, mensagemId: string, digitando = false) {
      await chamar("POST", `${phoneNumberId}/messages`, {
        messaging_product: "whatsapp",
        status: "read",
        message_id: mensagemId,
        ...(digitando ? { typing_indicator: { type: "text" } } : {}),
      });
    },
    /**
     * Liga o webhook do app SEM abrir a Meta (03/12/2026): endereço, verify token e o campo
     * "messages". Usa o token do próprio app ("id|segredo").
     */
    async ligarWebhookDoApp(
      appId: string,
      appSecret: string,
      endereco: string,
      verifyToken: string,
    ) {
      const q = new URLSearchParams({
        object: "whatsapp_business_account",
        callback_url: endereco,
        verify_token: verifyToken,
        fields: "messages",
        include_values: "true",
        access_token: `${appId}|${appSecret}`,
      });
      return chamar<{ success?: boolean }>(
        "POST",
        `${appId}/subscriptions?${q}`,
        undefined,
        false,
      );
    },
    /** Liga o app SYN IA na conta (WABA): sem isto a Meta não manda as mensagens para o webhook. */
    async assinarApp(wabaId: string) {
      return chamar<{ success?: boolean }>("POST", `${wabaId}/subscribed_apps`);
    },
    /** Apps ligados na conta (para conferir se o SYN IA está). */
    async appsAssinados(wabaId: string) {
      const r = await chamar<{
        data?: {
          whatsapp_business_api_data?: { id?: string; name?: string };
        }[];
      }>("GET", `${wabaId}/subscribed_apps`);
      return (r.data ?? []).map((a) => a.whatsapp_business_api_data ?? {});
    },
  };
}
export type Meta = ReturnType<typeof criarMeta>;

/** Erro da Meta em português (os mais comuns). */
function traduzir(
  msg: string | undefined,
  codigo: number | undefined,
  status: number,
) {
  if (codigo === 190)
    return "Token da Meta inválido ou vencido. Gere um token permanente (usuário do sistema) e salve de novo.";
  if (codigo === 100 && /appsecret_proof/i.test(msg ?? ""))
    return "O App Secret não combina com o token. Confira a chave secreta do app.";
  if (codigo === 100)
    return `A Meta não achou isso (confira o ID): ${msg ?? "erro 100"}.`;
  if (codigo === 10 || codigo === 200 || status === 403)
    return "O token não tem permissão. Gere de novo com whatsapp_business_messaging e whatsapp_business_management.";
  return `Meta: ${msg ?? `erro ${status}`}`;
}

/** Tudo o que o painel precisa da Meta, lido de Configurações → APIs (com os padrões que não são segredo). */
export async function configMeta(db: Db) {
  const [appId, appSecret, token, wabaId, verifyToken, versao] =
    await Promise.all([
      lerChave(db, "META_APP_ID"),
      lerChave(db, "META_APP_SECRET"),
      lerChave(db, "META_TOKEN"),
      lerChave(db, "META_WABA_ID"),
      lerChave(db, "META_VERIFY_TOKEN"),
      lerChave(db, "META_GRAPH_VERSAO"),
    ]);
  return {
    appId: appId || META_PADRAO.appId,
    appSecret,
    token,
    wabaId: wabaId || META_PADRAO.wabaId,
    verifyToken,
    versao: versao || META_PADRAO.versao,
  };
}
