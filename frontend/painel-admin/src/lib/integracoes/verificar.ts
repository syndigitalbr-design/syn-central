import Anthropic from "@anthropic-ai/sdk";
import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { verificacoesApi } from "@/db/schema";
import { avisarTelaMudou } from "../ao-vivo";
import { CHAVES, lerChave, type NomeChave } from "./chaves";
import { criarEvolution } from "./evolution";
import { IntegracaoIndisponivel } from "./http";
import { criarN8n, resumoSondagem } from "./n8n";
import { criarMeta, ErroMeta, META_PADRAO } from "./meta";
import { criarTelegram } from "./telegram";

export type Verificacao = {
  nome: NomeChave;
  ok: boolean | null;
  detalhe: string;
};

type Dependencias = {
  fetch?: typeof fetch;
  /** Testa a chave da Anthropic. Padrão: lista os modelos pelo SDK oficial (não usa a IA, não cobra). */
  testarAnthropic?: (chave: string) => Promise<void>;
};

const TEMPO_MS = 10_000;

/** Lista os modelos da Anthropic: chave errada → AuthenticationError (401). Não gera texto nem cobra. */
async function testarAnthropicPadrao(chave: string) {
  const cliente = new Anthropic({
    apiKey: chave,
    maxRetries: 0,
    timeout: TEMPO_MS,
  });
  await cliente.models.list({ limit: 1 });
}

function motivo(e: unknown) {
  if (e instanceof Anthropic.AuthenticationError)
    return "Chave recusada pela Anthropic.";
  if (e instanceof Anthropic.PermissionDeniedError)
    return "Chave sem permissão na Anthropic.";
  if (e instanceof Anthropic.APIConnectionError)
    return "Não deu para falar com a Anthropic agora.";
  return e instanceof Error ? e.message : "Erro desconhecido.";
}

/** GET simples com limite de tempo; devolve o status (ou null se não respondeu). */
async function pedir(
  buscar: typeof fetch,
  url: string,
  cabecalhos: Record<string, string> = {},
) {
  try {
    const r = await buscar(url, {
      headers: cabecalhos,
      signal: AbortSignal.timeout(TEMPO_MS),
      cache: "no-store",
      redirect: "manual",
    });
    return r.status;
  } catch {
    return null;
  }
}

/** Confere as chaves de um grupo (Evolution, Telegram, IA, n8n) e guarda o resultado. */
export async function verificarGrupo(
  db: Db,
  grupo: string,
  deps: Dependencias = {},
): Promise<Verificacao[]> {
  const buscar = deps.fetch ?? fetch;
  const ler = (n: NomeChave) => lerChave(db, n);
  const r: Verificacao[] = [];
  const falta = (nome: NomeChave) =>
    r.push({ nome, ok: false, detalhe: "Falta preencher." });

  if (grupo === "WhatsApp (Evolution)") {
    const [url, chave, webhook] = await Promise.all([
      ler("EVOLUTION_URL"),
      ler("EVOLUTION_API_KEY"),
      ler("N8N_WEBHOOK_WHATSAPP"),
    ]);
    if (!url) falta("EVOLUTION_URL");
    if (!chave) falta("EVOLUTION_API_KEY");
    if (url && chave) {
      try {
        const n = await criarEvolution({
          url,
          apiKey: chave,
          fetch: buscar,
          timeoutMs: TEMPO_MS,
        }).testar();
        r.push({
          nome: "EVOLUTION_URL",
          ok: true,
          detalhe: "Evolution respondeu.",
        });
        r.push({
          nome: "EVOLUTION_API_KEY",
          ok: true,
          detalhe: `Chave aceita: ${n} ${n === 1 ? "conexão" : "conexões"} de WhatsApp.`,
        });
      } catch (e) {
        if (e instanceof IntegracaoIndisponivel) {
          r.push({ nome: "EVOLUTION_URL", ok: false, detalhe: e.message });
          r.push({
            nome: "EVOLUTION_API_KEY",
            ok: null,
            detalhe: "Não deu para conferir: a Evolution não respondeu.",
          });
        } else {
          r.push({
            nome: "EVOLUTION_URL",
            ok: true,
            detalhe: "Evolution respondeu.",
          });
          r.push({
            nome: "EVOLUTION_API_KEY",
            ok: false,
            detalhe: "Chave recusada pela Evolution.",
          });
        }
      }
    }
    if (webhook) {
      const s = await pedir(buscar, webhook);
      r.push(
        s !== null && s < 500
          ? {
              nome: "N8N_WEBHOOK_WHATSAPP",
              ok: true,
              detalhe: "Endereço responde.",
            }
          : {
              nome: "N8N_WEBHOOK_WHATSAPP",
              ok: false,
              detalhe: s
                ? `Endereço respondeu erro ${s}.`
                : "Endereço não responde.",
            },
      );
    }
  }

  if (grupo === "Telegram") {
    const token = await ler("TELEGRAM_BOT_TOKEN");
    if (!token) falta("TELEGRAM_BOT_TOKEN");
    else {
      try {
        const bot = await criarTelegram({
          token,
          fetch: buscar,
          timeoutMs: TEMPO_MS,
        }).quemSouEu();
        r.push({
          nome: "TELEGRAM_BOT_TOKEN",
          ok: true,
          detalhe: `Bot @${bot}.`,
        });
      } catch (e) {
        r.push({
          nome: "TELEGRAM_BOT_TOKEN",
          ok: e instanceof IntegracaoIndisponivel ? null : false,
          detalhe: e instanceof Error ? e.message : "Erro desconhecido.",
        });
      }
    }
  }

  if (grupo === "IA") {
    const [anthropic, openai] = await Promise.all([
      ler("ANTHROPIC_API_KEY"),
      ler("OPENAI_API_KEY"),
    ]);
    if (anthropic) {
      try {
        await (deps.testarAnthropic ?? testarAnthropicPadrao)(anthropic);
        r.push({
          nome: "ANTHROPIC_API_KEY",
          ok: true,
          detalhe: "Chave aceita pela Anthropic.",
        });
      } catch (e) {
        r.push({
          nome: "ANTHROPIC_API_KEY",
          ok: e instanceof Anthropic.APIConnectionError ? null : false,
          detalhe: motivo(e),
        });
      }
    }
    if (openai) {
      const s = await pedir(buscar, "https://api.openai.com/v1/models", {
        authorization: `Bearer ${openai}`,
      });
      r.push(
        s === 200
          ? {
              nome: "OPENAI_API_KEY",
              ok: true,
              detalhe: "Chave aceita pela OpenAI.",
            }
          : s === 401 || s === 403
            ? {
                nome: "OPENAI_API_KEY",
                ok: false,
                detalhe: "Chave recusada pela OpenAI.",
              }
            : {
                nome: "OPENAI_API_KEY",
                ok: null,
                detalhe: "Não deu para falar com a OpenAI agora.",
              },
      );
    }
  }

  if (grupo === "n8n") {
    const [url, chave] = await Promise.all([
      ler("N8N_URL"),
      ler("N8N_API_KEY"),
    ]);
    const base = url?.replace(/\/+$/, "");
    if (base) {
      const s = await pedir(buscar, `${base}/healthz`);
      r.push(
        s !== null && s < 500
          ? { nome: "N8N_URL", ok: true, detalhe: "n8n respondeu." }
          : {
              nome: "N8N_URL",
              ok: false,
              detalhe: "n8n não respondeu nesse endereço.",
            },
      );
    }
    if (chave && !base)
      r.push({
        nome: "N8N_API_KEY",
        ok: null,
        detalhe: "Preencha o endereço do n8n para conferir a chave.",
      });
    if (chave && base) {
      const s = await pedir(buscar, `${base}/api/v1/workflows?limit=1`, {
        "X-N8N-API-KEY": chave,
      });
      // chave aceita: aproveita para sondar projeto e pastas (só leituras; usado na orquestração)
      let pastas = "";
      if (s === 200) {
        try {
          pastas = ` ${resumoSondagem(await criarN8n({ url: base, chave, fetch: buscar, timeoutMs: TEMPO_MS }).sondarPastas())}`;
        } catch (e) {
          pastas = ` Não deu para sondar as pastas: ${e instanceof Error ? e.message : "erro desconhecido"}.`;
        }
      }
      r.push(
        s === 200
          ? {
              nome: "N8N_API_KEY",
              ok: true,
              detalhe: `Chave aceita pelo n8n.${pastas}`,
            }
          : s === 401 || s === 403
            ? {
                nome: "N8N_API_KEY",
                ok: false,
                detalhe: "Chave recusada pelo n8n.",
              }
            : {
                nome: "N8N_API_KEY",
                ok: null,
                detalhe: "Não deu para conferir a chave agora.",
              },
      );
    }
  }

  if (grupo === "Easypanel (servidor)") {
    const [url, chave] = await Promise.all([
      ler("EASYPANEL_URL"),
      ler("EASYPANEL_API_TOKEN"),
    ]);
    const base = url?.replace(/\/+$/, "");
    if (!base) falta("EASYPANEL_URL");
    if (!chave) falta("EASYPANEL_API_TOKEN");
    if (base && chave) {
      const s = await pedir(buscar, `${base}/api/getLegacyMonitorSystemStats`, {
        authorization: `Bearer ${chave}`,
      });
      if (s === 200) {
        r.push({
          nome: "EASYPANEL_URL",
          ok: true,
          detalhe: "Easypanel respondeu.",
        });
        r.push({
          nome: "EASYPANEL_API_TOKEN",
          ok: true,
          detalhe: "Chave aceita pelo Easypanel.",
        });
      } else if (s === 401 || s === 403) {
        r.push({
          nome: "EASYPANEL_URL",
          ok: true,
          detalhe: "Easypanel respondeu.",
        });
        r.push({
          nome: "EASYPANEL_API_TOKEN",
          ok: false,
          detalhe: "Chave recusada pelo Easypanel.",
        });
      } else {
        r.push({
          nome: "EASYPANEL_URL",
          ok: false,
          detalhe: s
            ? `Easypanel respondeu erro ${s}.`
            : "Easypanel não respondeu nesse endereço.",
        });
        r.push({
          nome: "EASYPANEL_API_TOKEN",
          ok: null,
          detalhe: "Não deu para conferir a chave agora.",
        });
      }
    }
  }

  if (grupo === "Google (Agenda e Meet)") {
    const [id, segredo] = await Promise.all([
      ler("GOOGLE_CLIENT_ID"),
      ler("GOOGLE_CLIENT_SECRET"),
    ]);
    if (!id) falta("GOOGLE_CLIENT_ID");
    if (!segredo) falta("GOOGLE_CLIENT_SECRET");
    if (id && segredo) {
      // troca um código falso: cliente certo → "invalid_grant" (código ruim); cliente errado → "invalid_client"
      let erro = "";
      try {
        const resp = await buscar("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code: "teste-da-syn",
            client_id: id,
            client_secret: segredo,
            redirect_uri: "https://admin.syngroup.online/api/google/retorno",
            grant_type: "authorization_code",
          }),
          signal: AbortSignal.timeout(TEMPO_MS),
          cache: "no-store",
        });
        erro = String(
          ((await resp.json().catch(() => ({}))) as { error?: string }).error ??
            "",
        );
      } catch {
        erro = "sem-resposta";
      }
      if (erro === "invalid_grant" || erro === "redirect_uri_mismatch") {
        r.push({
          nome: "GOOGLE_CLIENT_ID",
          ok: true,
          detalhe: "O Google reconheceu o app.",
        });
        r.push({
          nome: "GOOGLE_CLIENT_SECRET",
          ok: true,
          detalhe: "Chave aceita pelo Google.",
        });
      } else if (erro === "invalid_client" || erro === "unauthorized_client") {
        r.push({
          nome: "GOOGLE_CLIENT_ID",
          ok: false,
          detalhe: "O Google não reconheceu o ID ou a chave secreta.",
        });
        r.push({
          nome: "GOOGLE_CLIENT_SECRET",
          ok: false,
          detalhe: "O Google não reconheceu o ID ou a chave secreta.",
        });
      } else {
        r.push({
          nome: "GOOGLE_CLIENT_ID",
          ok: null,
          detalhe: "Não deu para conferir agora.",
        });
        r.push({
          nome: "GOOGLE_CLIENT_SECRET",
          ok: null,
          detalhe: "Não deu para conferir agora.",
        });
      }
    }
  }

  if (grupo === "WhatsApp oficial (Meta)") {
    const [appIdSalvo, segredo, token, wabaSalva, verify, versaoSalva] =
      await Promise.all([
        ler("META_APP_ID"),
        ler("META_APP_SECRET"),
        ler("META_TOKEN"),
        ler("META_WABA_ID"),
        ler("META_VERIFY_TOKEN"),
        ler("META_GRAPH_VERSAO"),
      ]);
    const appId = appIdSalvo || META_PADRAO.appId;
    const wabaId = wabaSalva || META_PADRAO.wabaId;
    const versao = versaoSalva || META_PADRAO.versao;
    const indisponivel = (e: unknown) => !(e instanceof ErroMeta);
    const meta = (t: string) =>
      criarMeta({
        token: t,
        appSecret: segredo,
        versao,
        fetch: buscar,
        timeoutMs: TEMPO_MS,
      });
    // App ID + App Secret: o próprio app se apresenta com "id|segredo"
    if (!segredo) falta("META_APP_SECRET");
    else {
      try {
        const app = await meta("").app(appId, segredo);
        r.push({
          nome: "META_APP_ID",
          ok: true,
          detalhe: `App ${app.name ?? app.id}.`,
        });
        r.push({
          nome: "META_APP_SECRET",
          ok: true,
          detalhe: "Chave secreta aceita pela Meta.",
        });
        if (versaoSalva)
          r.push({
            nome: "META_GRAPH_VERSAO",
            ok: true,
            detalhe: `A Meta respondeu na ${versao}.`,
          });
      } catch (e) {
        const d = e instanceof Error ? e.message : "erro";
        r.push({
          nome: "META_APP_SECRET",
          ok: indisponivel(e) ? null : false,
          detalhe: indisponivel(e)
            ? d
            : "A Meta não aceitou o App ID com esta chave secreta.",
        });
        if (appIdSalvo)
          r.push({
            nome: "META_APP_ID",
            ok: indisponivel(e) ? null : false,
            detalhe: indisponivel(e)
              ? d
              : "Confira o App ID e a chave secreta.",
          });
        if (versaoSalva)
          r.push({ nome: "META_GRAPH_VERSAO", ok: null, detalhe: d });
      }
    }
    // token: enxerga a conta do WhatsApp e os números
    if (!token) falta("META_TOKEN");
    else {
      try {
        const m = meta(token);
        const conta = await m.conta(wabaId);
        const numeros = await m.numeros(wabaId);
        const lista = numeros
          .map((n) => n.display_phone_number)
          .filter(Boolean)
          .join(", ");
        r.push({
          nome: "META_TOKEN",
          ok: true,
          detalhe: `Token aceito. Conta: ${conta.name ?? conta.id}.`,
        });
        r.push({
          nome: "META_WABA_ID",
          ok: true,
          detalhe: `${numeros.length} ${numeros.length === 1 ? "número" : "números"}${lista ? `: ${lista}` : ""}.`,
        });
      } catch (e) {
        r.push({
          nome: "META_TOKEN",
          ok: indisponivel(e) ? null : false,
          detalhe: e instanceof Error ? e.message : "erro",
        });
        if (wabaSalva)
          r.push({
            nome: "META_WABA_ID",
            ok: null,
            detalhe: "Não deu para conferir a conta sem um token aceito.",
          });
      }
    }
    // verify token: não há como perguntar à Meta; confere só se existe e é forte
    if (!verify) falta("META_VERIFY_TOKEN");
    else
      r.push({
        nome: "META_VERIFY_TOKEN",
        ok: true,
        detalhe:
          "Guardado. Cole o mesmo no app da Meta (Webhooks → Verificar token).",
      });
  }

  // guarda o resultado; chave do grupo que ficou vazia perde o resultado antigo
  const doGrupo = CHAVES.filter((c) => c.grupo === grupo).map((c) => c.nome);
  const conferidas = new Set(r.map((x) => x.nome));
  const vazias = doGrupo.filter((n) => !conferidas.has(n));
  const anteriores = await db
    .select()
    .from(verificacoesApi)
    .where(inArray(verificacoesApi.nome, doGrupo));
  const eraAssim = new Map(
    anteriores.map((a) => [a.nome, `${a.ok}|${a.detalhe}`]),
  );
  // só avisa as telas se o resultado mudou (a tela de APIs confere sozinha ao abrir)
  const mudou =
    vazias.some((n) => eraAssim.has(n)) ||
    r.some((v) => eraAssim.get(v.nome) !== `${v.ok}|${v.detalhe}`);
  if (vazias.length)
    await db
      .delete(verificacoesApi)
      .where(inArray(verificacoesApi.nome, vazias));
  for (const v of r) {
    const valores = { ok: v.ok, detalhe: v.detalhe, verificadaEm: new Date() };
    await db
      .insert(verificacoesApi)
      .values({ nome: v.nome, ...valores })
      .onConflictDoUpdate({ target: verificacoesApi.nome, set: valores });
  }
  if (mudou) avisarTelaMudou();
  return r;
}

/** Último resultado de cada chave. */
export async function ultimasVerificacoes(db: Db) {
  const linhas = await db.select().from(verificacoesApi);
  return Object.fromEntries(linhas.map((l) => [l.nome, l])) as Record<
    string,
    (typeof linhas)[number]
  >;
}

export const grupoDaChave = (nome: string) =>
  CHAVES.find((c) => c.nome === nome)?.grupo ?? null;

/** Apaga o resultado de uma chave (quando ela é removida). */
export async function esquecerVerificacao(db: Db, nome: string) {
  await db.delete(verificacoesApi).where(eq(verificacoesApi.nome, nome));
}
