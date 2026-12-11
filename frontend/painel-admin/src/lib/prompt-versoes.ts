import { desc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, clinicaIa, promptVersoes } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { chaveTestePortal, recomecarComPromptNovo } from "./conversa-teste";
import { registrarAuditoria } from "./auditoria";

/**
 * Rascunho × publicado do prompt (item J da lista A–L).
 *  - Publicado = clinica_ia.prompt: é o que o motor usa no WhatsApp.
 *  - Rascunho = clinica_ia.prompt_rascunho: só vale depois de "Publicar".
 *  - Cada publicação vira uma linha em prompt_versoes (histórico, com "Usar no rascunho").
 */
export const PROMPT_MAX = 20_000;
export const VERSOES_NA_TELA = 30;

function conferirTexto(texto: string): string {
  if (texto.length > PROMPT_MAX) throw new Error("Prompt muito longo (máx. 20 mil caracteres).");
  return texto;
}

async function lerIa(db: Db, clinicaId: string) {
  const [l] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  if (!l) throw new Error("Cliente não encontrado.");
  return l;
}

/** Guarda o rascunho (igual ao publicado = sem rascunho). Não muda o que o WhatsApp usa. */
export async function salvarRascunho(db: Db, adminId: string | null, clinicaId: string, texto: string) {
  const ia = await lerIa(db, clinicaId);
  const t = conferirTexto(texto);
  // rascunho vazio não existe (nunca esconde o prompt publicado)
  const rascunho = !t.trim() || t === ia.prompt ? null : t;
  await db.update(clinicaIa).set({ promptRascunho: rascunho }).where(eq(clinicaIa.clinicaId, clinicaId));
  await registrarAuditoria(db, { adminId, acao: "ia.rascunho", alvo: clinicaId, sucesso: true });
  avisarTelaMudou();
}

/**
 * Salvo sozinho enquanto alguém digita (23/11/2026): grava o rascunho, quem e quando, e avisa
 * todas as telas (quem está na aba IA vê o texto mudando). Sem Auditoria a cada letra: a
 * Auditoria registra a publicação.
 */
export async function autosalvarRascunho(db: Db, adminId: string | null, clinicaId: string, texto: string) {
  const ia = await lerIa(db, clinicaId);
  const t = conferirTexto(texto);
  // rascunho vazio não existe (nunca esconde o prompt publicado)
  const rascunho = !t.trim() || t === ia.prompt ? null : t;
  if (rascunho === ia.promptRascunho) return;
  await db
    .update(clinicaIa)
    .set({ promptRascunho: rascunho, promptRascunhoPor: adminId, promptRascunhoEm: new Date() })
    .where(eq(clinicaIa.clinicaId, clinicaId));
  avisarTelaMudou();
}

/** Publica: vira o prompt que o WhatsApp usa, limpa o rascunho e entra no histórico. */
export async function publicarPrompt(db: Db, adminId: string | null, clinicaId: string, texto: string) {
  const ia = await lerIa(db, clinicaId);
  const t = conferirTexto(texto);
  // pode publicar vazio (24/11/2026): a IA responde "crua", sem instruções do cliente
  await db.transaction(async (tx) => {
    await tx.update(clinicaIa).set({ prompt: t, promptRascunho: null, promptRascunhoPor: null, promptRascunhoEm: null }).where(eq(clinicaIa.clinicaId, clinicaId));
    await tx.insert(promptVersoes).values({ clinicaId, texto: t, publicadoPor: adminId });
  });
  await registrarAuditoria(db, { adminId, acao: "ia.publicar", alvo: clinicaId, antes: { prompt: ia.prompt }, depois: { prompt: t }, sucesso: true });
  // 11/12/2026: o teste do painel do cliente passa a usar o prompt novo na hora (recomeça com aviso)
  if (t !== ia.prompt) recomecarComPromptNovo(chaveTestePortal(clinicaId));
  avisarTelaMudou();
}

/** Joga o rascunho fora (volta a valer só o publicado). */
export async function descartarRascunho(db: Db, adminId: string | null, clinicaId: string) {
  await lerIa(db, clinicaId);
  await db
    .update(clinicaIa)
    .set({ promptRascunho: null, promptRascunhoPor: null, promptRascunhoEm: null })
    .where(eq(clinicaIa.clinicaId, clinicaId));
  await registrarAuditoria(db, { adminId, acao: "ia.descartar_rascunho", alvo: clinicaId, sucesso: true });
  avisarTelaMudou();
}

/** Versões publicadas, a mais nova primeiro. */
export function listarVersoes(db: Db, clinicaId: string) {
  return db
    .select({ id: promptVersoes.id, texto: promptVersoes.texto, publicadoEm: promptVersoes.publicadoEm, quem: admins.nome })
    .from(promptVersoes)
    .leftJoin(admins, eq(admins.id, promptVersoes.publicadoPor))
    .where(eq(promptVersoes.clinicaId, clinicaId))
    .orderBy(desc(promptVersoes.publicadoEm))
    .limit(VERSOES_NA_TELA);
}
