import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { preferencias } from "@/db/schema";
import {
  assinaturaValida,
  configMeta,
  criarMeta,
  novoVerifyToken,
} from "./integracoes/meta";

/**
 * WEBHOOK DA META (03/12/2026, etapa 2 da API oficial do WhatsApp).
 * Endereço: https://admin.syngroup.online/api/webhooks/meta (aberto sem login no proxy, como a
 * entrada da Evolution; quem protege é a assinatura).
 * - GET: a Meta confere o endereço (hub.verify_token = o verify token de Configurações → APIs).
 * - POST: cada aviso vem assinado (X-Hub-Signature-256 = HMAC do corpo cru com o App Secret).
 *   Assinatura errada → 401. Certa → 200 na hora; o que chegou é registrado por trás.
 * Nesta etapa os avisos só são registrados (quantos, de que tipo, quando). Gravar nas Conversas e
 * responder com a IA vem na etapa 4, quando cada cliente puder usar a API oficial.
 */
export const ENDERECO_WEBHOOK_META =
  "https://admin.syngroup.online/api/webhooks/meta";
const CHAVE = "meta.webhook.situacao";

export type SituacaoWebhookMeta = {
  /** Último aviso aceito (assinatura certa). */
  ultimaEm?: string;
  ultimoResumo?: string;
  total?: number;
  /** Última vez que a Meta conferiu o endereço (GET). */
  verificadoEm?: string;
  /** Último problema (assinatura errada, verify token errado, sem App Secret…). */
  ultimoErro?: { em: string; motivo: string };
};

export async function lerSituacaoWebhookMeta(
  db: Db,
): Promise<SituacaoWebhookMeta> {
  const [p] = await db
    .select()
    .from(preferencias)
    .where(eq(preferencias.chave, CHAVE));
  return (p?.valor as SituacaoWebhookMeta | undefined) ?? {};
}

async function anotar(
  db: Db,
  mudar: (s: SituacaoWebhookMeta) => SituacaoWebhookMeta,
) {
  const valor = mudar(await lerSituacaoWebhookMeta(db));
  await db
    .insert(preferencias)
    .values({ chave: CHAVE, valor })
    .onConflictDoUpdate({
      target: preferencias.chave,
      set: { valor, atualizadoEm: new Date() },
    });
}

const erro = (db: Db, motivo: string, agora: Date) =>
  anotar(db, (s) => ({
    ...s,
    ultimoErro: { em: agora.toISOString(), motivo },
  }));

/** GET da Meta: devolve o desafio (texto puro) se o verify token bater; senão 403. */
export async function conferirEndereco(
  db: Db,
  q: URLSearchParams,
  agora = new Date(),
): Promise<{ status: number; corpo: string }> {
  const { verifyToken } = await configMeta(db);
  if (q.get("hub.mode") !== "subscribe" || !q.get("hub.challenge"))
    return { status: 400, corpo: "pedido incompleto" };
  if (!verifyToken) {
    await erro(
      db,
      "A Meta tentou conferir o endereço, mas o verify token não está salvo em Configurações → APIs.",
      agora,
    );
    return { status: 403, corpo: "não" };
  }
  if (q.get("hub.verify_token") !== verifyToken) {
    await erro(
      db,
      "A Meta tentou conferir o endereço com um verify token diferente do salvo no painel.",
      agora,
    );
    return { status: 403, corpo: "não" };
  }
  await anotar(db, (s) => ({ ...s, verificadoEm: agora.toISOString() }));
  return { status: 200, corpo: q.get("hub.challenge")! };
}

/** Confere a assinatura do POST. Só depois disso o corpo é lido como JSON. */
export async function conferirAssinatura(
  db: Db,
  corpoCru: string,
  assinatura: string | null,
  agora = new Date(),
) {
  const { appSecret } = await configMeta(db);
  if (!appSecret) {
    await erro(
      db,
      "Chegou aviso da Meta, mas o App Secret não está salvo: não dá para conferir a assinatura.",
      agora,
    );
    return false;
  }
  if (!assinaturaValida(corpoCru, assinatura, appSecret)) {
    await erro(
      db,
      "Chegou aviso com assinatura errada (não veio da Meta, ou o App Secret salvo está errado).",
      agora,
    );
    return false;
  }
  return true;
}

type AvisoMeta = {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: {
        metadata?: { phone_number_id?: string };
        messages?: { type?: string }[];
        statuses?: { status?: string }[];
        errors?: unknown[];
      };
    }[];
  }[];
};

/** Resume um aviso da Meta em português (sem conteúdo das mensagens, só tipos e números). */
export function resumirAviso(corpo: AvisoMeta) {
  const tipos = new Map<string, number>();
  const somar = (k: string, n = 1) => tipos.set(k, (tipos.get(k) ?? 0) + n);
  const numeros = new Set<string>();
  for (const e of corpo.entry ?? [])
    for (const c of e.changes ?? []) {
      const v = c.value ?? {};
      if (v.metadata?.phone_number_id) numeros.add(v.metadata.phone_number_id);
      for (const m of v.messages ?? []) somar(`mensagem ${m.type ?? "?"}`);
      for (const s of v.statuses ?? []) somar(`status ${s.status ?? "?"}`);
      if (v.errors?.length) somar("erro", v.errors.length);
      if (!v.messages && !v.statuses && !v.errors) somar(c.field ?? "outro");
    }
  const partes = [...tipos].map(([t, n]) => (n > 1 ? `${n}× ${t}` : t));
  return `${partes.join(", ") || "vazio"}${numeros.size ? ` · número ${[...numeros].join(", ")}` : ""}`;
}

/** Registra um aviso aceito (roda depois de responder 200). */
export async function registrarAviso(
  db: Db,
  corpoCru: string,
  agora = new Date(),
) {
  let corpo: AvisoMeta;
  try {
    corpo = JSON.parse(corpoCru) as AvisoMeta;
  } catch {
    await erro(db, "Chegou aviso da Meta que não é JSON.", agora);
    return;
  }
  const resumo = resumirAviso(corpo);
  await anotar(db, (s) => ({
    ...s,
    ultimaEm: agora.toISOString(),
    ultimoResumo: resumo,
    total: (s.total ?? 0) + 1,
  }));
  await processarAviso(db, corpo);
}

/** Para o Início: problema no webhook da Meta nas últimas 24 h, depois do último aviso aceito. */
export function problemaRecente(s: SituacaoWebhookMeta, agora: Date) {
  if (!s.ultimoErro) return null;
  const em = new Date(s.ultimoErro.em).getTime();
  if (agora.getTime() - em > 24 * 3600_000) return null;
  const bom = Math.max(
    s.ultimaEm ? new Date(s.ultimaEm).getTime() : 0,
    s.verificadoEm ? new Date(s.verificadoEm).getTime() : 0,
  );
  return em > bom ? s.ultimoErro.motivo : null;
}

/**
 * "Ligar tudo automaticamente" (03/12/2026, pedido do Matheus: "nunca abrir a Meta"):
 * 1. cria o verify token se ainda não houver;
 * 2. liga o webhook do app (endereço + verify token + campo "messages") pela API;
 * 3. liga o app na conta do WhatsApp (subscribed_apps).
 * Precisa só do App Secret e do token permanente salvos em Configurações → APIs.
 */
export async function ligarTudoNaMeta(
  db: Db,
  adminId: string | null,
  criar: typeof criarMeta = criarMeta,
) {
  const { salvarChave } = await import("./integracoes/chaves");
  const { registrarAuditoria } = await import("./auditoria");
  let c = await configMeta(db);
  if (!c.appSecret)
    throw new Error("Salve antes o App Secret (chave secreta do app), acima.");
  if (!c.token)
    throw new Error("Salve antes o token permanente da Meta, acima.");
  let tokenNovo: string | null = null;
  if (!c.verifyToken) {
    tokenNovo = novoVerifyToken();
    await salvarChave(db, adminId, "META_VERIFY_TOKEN", tokenNovo);
    c = await configMeta(db);
  }
  const meta = criar({
    token: c.token!,
    appSecret: c.appSecret,
    versao: c.versao,
  });
  try {
    await meta.ligarWebhookDoApp(
      c.appId,
      c.appSecret!,
      ENDERECO_WEBHOOK_META,
      c.verifyToken!,
    );
    await meta.assinarApp(c.wabaId);
    await registrarAuditoria(db, {
      adminId,
      acao: "meta.ligar_tudo",
      alvo: c.wabaId,
      sucesso: true,
    });
  } catch (e) {
    await registrarAuditoria(db, {
      adminId,
      acao: "meta.ligar_tudo",
      alvo: c.wabaId,
      sucesso: false,
    });
    throw e;
  }
  return { wabaId: c.wabaId, tokenNovo };
}

/**
 * Etapa 4 (03/12/2026): as mensagens entram nas Conversas do cliente (mesmo caminho da Evolution) e os
 * avisos de entrega (enviada, entregue, lida, falhou) atualizam as mensagens que saíram.
 */
export async function processarAviso(db: Db, corpo: unknown) {
  const { mensagensDoAviso, statusesDoAviso } =
    await import("./whatsapp/meta-entrada");
  const { receberMensagensMeta } = await import("./whatsapp-entrada");
  const { mensagens } = await import("@/db/schema");
  const c = corpo as Parameters<typeof mensagensDoAviso>[0];
  const novas = mensagensDoAviso(c);
  if (novas.length) await receberMensagensMeta(db, novas);
  for (const s of statusesDoAviso(c)) {
    if (!["sent", "delivered", "read", "failed"].includes(s.status)) continue;
    await db
      .update(mensagens)
      .set({
        statusEntrega: s.status as "sent" | "delivered" | "read" | "failed",
        statusErro: s.erro,
      })
      .where(eq(mensagens.whatsappId, s.id));
  }
}
