import { and, count, desc, eq, gte, like } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, mensagens } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { nivelDoPlano } from "./cliente/planos";

/**
 * A IA OUVE ÁUDIO (02/12/2026). A Claude não recebe áudio direto (só texto, imagem e PDF), então o
 * áudio do contato é baixado da Evolution, transcrito pela OpenAI (gpt-4o-transcribe, em português)
 * e vira o texto da mensagem: a IA lê e responde normalmente. Liga e desliga por cliente; só nos
 * planos PRO (mais limitado) e ELITE/PERSONALIZADO (bem mais solto). Sem plano marcado = ELITE.
 */
export const TRANSCREVENDO = "[áudio: transcrevendo…]";
export const PREFIXO_AUDIO = "🎤 [áudio] ";
/** Enquanto a transcrição não chega, a IA espera no máximo isto antes de responder sem ela. */
export const ESPERA_TRANSCRICAO_MS = 90_000;
const MODELO = "gpt-4o-transcribe";
/** Preço da transcrição por minuto (US$), para o gasto do cliente. */
const USD_POR_MINUTO = 0.006;

export const LIMITES_AUDIO = {
  start: null,
  pro: { maxSegundos: 120, porDia: 30 },
  elite: { maxSegundos: 900, porDia: Infinity },
} as const;

export const textoLimites = (nivel: "start" | "pro" | "elite") => {
  const l = LIMITES_AUDIO[nivel];
  if (!l) return "Disponível a partir do plano SYN PRO.";
  return l.porDia === Infinity ? `Áudios de até ${l.maxSegundos / 60} minutos, sem limite por dia.` : `Áudios de até ${l.maxSegundos / 60} minutos, até ${l.porDia} por dia.`;
};

type Decisao = { ouvir: true } | { ouvir: false; texto: string };

/** Pode ouvir este áudio agora? (ligado no cliente, plano, duração e limite do dia) */
export async function decidirAudio(db: Db, clinicaId: string, segundos: number, agora = new Date()): Promise<Decisao> {
  const [c] = await db
    .select({ ligado: clinicaIa.audioLigado, plano: clinicas.plano })
    .from(clinicaIa)
    .innerJoin(clinicas, eq(clinicas.id, clinicaIa.clinicaId))
    .where(eq(clinicaIa.clinicaId, clinicaId));
  const limite = LIMITES_AUDIO[nivelDoPlano(c?.plano)];
  if (!c?.ligado || !limite) return { ouvir: false, texto: "[áudio]" };
  if (segundos > limite.maxSegundos) {
    return { ouvir: false, texto: `[áudio de ${Math.ceil(segundos / 60)} min, longo demais para ouvir: peça com educação para a pessoa mandar por escrito ou em áudios mais curtos]` };
  }
  if (Number.isFinite(limite.porDia)) {
    const inicioDia = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate()) + 3 * 3600_000 - (agora.getUTCHours() < 3 ? 86_400_000 : 0));
    const [{ n }] = await db
      .select({ n: count() })
      .from(mensagens)
      .where(and(eq(mensagens.clinicaId, clinicaId), gte(mensagens.criadaEm, inicioDia), like(mensagens.texto, `${PREFIXO_AUDIO}%`)));
    if (Number(n) >= limite.porDia) return { ouvir: false, texto: "[áudio: limite de áudios do dia atingido; peça com educação para a pessoa mandar por escrito]" };
  }
  return { ouvir: true };
}

/** Quem baixa e transcreve (trocáveis nos testes). */
export type DepsAudio = {
  baixar: () => Promise<{ base64: string; mimetype: string } | null>;
  transcrever: (dados: Buffer, mimetype: string) => Promise<string>;
  contarCusto: (micro: number) => Promise<void>;
};

/** Transcreve e troca o texto da mensagem. Nunca derruba nada: se falhar, vira "[áudio]" com o motivo. */
export async function transcreverMensagem(db: Db, mensagemId: string, segundos: number, deps: DepsAudio) {
  let texto: string;
  try {
    const midia = await deps.baixar();
    if (!midia?.base64) throw new Error("a Evolution não entregou o áudio");
    const ouvido = (await deps.transcrever(Buffer.from(midia.base64, "base64"), midia.mimetype || "audio/ogg")).trim();
    texto = ouvido ? `${PREFIXO_AUDIO}${ouvido}` : "[áudio sem fala que dê para entender]";
    await deps.contarCusto(Math.round((Math.max(1, segundos) / 60) * USD_POR_MINUTO * 1_000_000));
  } catch (e) {
    const motivo = (e instanceof Error ? e.message : "erro desconhecido").slice(0, 160);
    console.error("[áudio]", motivo);
    // o motivo fica na conversa (03/12/2026): vocês veem por que não ouviu; a IA pede para escrever
    texto = `[áudio que não deu para ouvir (motivo: ${motivo}): peça com educação para a pessoa escrever]`;
  }
  await db.update(mensagens).set({ texto }).where(eq(mensagens.id, mensagemId));
  avisarTelaMudou();
}

/** Áudio que veio junto com a mensagem (webhook com base64 ligado), se veio. */
export function base64DaMensagem(m: Record<string, unknown> | undefined): { base64: string; mimetype: string } | null {
  const b = m?.base64;
  if (typeof b !== "string" || b.length < 100) return null;
  const a = m?.audioMessage as { mimetype?: unknown } | undefined;
  return { base64: b, mimetype: typeof a?.mimetype === "string" ? a.mimetype : "audio/ogg" };
}

/** Por que o áudio funciona ou não neste cliente (aba IA). */
export async function diagnosticoAudio(db: Db, clinicaId: string) {
  const { lerChave } = await import("./integracoes/chaves");
  const [c] = await db
    .select({ ligado: clinicaIa.audioLigado, plano: clinicas.plano })
    .from(clinicaIa)
    .innerJoin(clinicas, eq(clinicas.id, clinicaIa.clinicaId))
    .where(eq(clinicaIa.clinicaId, clinicaId));
  const chave = !!(await lerChave(db, "OPENAI_API_KEY"));
  const plano = !!LIMITES_AUDIO[nivelDoPlano(c?.plano)];
  const ultimos = await db
    .select({ texto: mensagens.texto, em: mensagens.criadaEm })
    .from(mensagens)
    .where(and(eq(mensagens.clinicaId, clinicaId), like(mensagens.texto, "%áudio%")))
    .orderBy(desc(mensagens.criadaEm))
    .limit(5);
  return {
    itens: [
      ["Ligado neste cliente", !!c?.ligado],
      ["Plano permite (PRO ou ELITE)", plano],
      ["Chave da OpenAI em Configurações → APIs", chave],
    ] as [string, boolean][],
    ultimos,
  };
}

/** Transcrição de verdade, pela OpenAI. */
export async function transcreverOpenAi(chave: string, dados: Buffer, mimetype: string, buscar: typeof fetch = fetch): Promise<string> {
  const ext = /mpeg|mp3/.test(mimetype) ? "mp3" : /mp4|m4a|aac/.test(mimetype) ? "m4a" : /wav/.test(mimetype) ? "wav" : /webm/.test(mimetype) ? "webm" : "ogg";
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(dados)], { type: mimetype.split(";")[0] || "audio/ogg" }), `audio.${ext}`);
  form.append("model", MODELO);
  form.append("language", "pt");
  form.append("response_format", "json");
  const r = await buscar("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { authorization: `Bearer ${chave}` },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  const j = (await r.json().catch(() => ({}))) as { text?: string; error?: { message?: string } };
  if (!r.ok) throw new Error(`OpenAI: ${j.error?.message ?? `erro ${r.status}`}`);
  return j.text ?? "";
}

/** Liga ou desliga "a IA ouve áudio" de um cliente (no admin ou no painel do cliente). Só PRO e ELITE. */
export async function definirAudio(db: Db, adminId: string | null, clinicaId: string, ligar: boolean) {
  const [c] = await db.select({ plano: clinicas.plano }).from(clinicas).where(eq(clinicas.id, clinicaId));
  if (ligar && !LIMITES_AUDIO[nivelDoPlano(c?.plano)]) throw new Error("A IA ouvir áudio está disponível a partir do plano SYN PRO.");
  await db.update(clinicaIa).set({ audioLigado: ligar }).where(eq(clinicaIa.clinicaId, clinicaId));
  const { registrarAuditoria } = await import("./auditoria");
  await registrarAuditoria(db, { adminId, acao: "ia.audio", alvo: clinicaId, depois: { ligado: ligar }, sucesso: true });
  avisarTelaMudou();
}
