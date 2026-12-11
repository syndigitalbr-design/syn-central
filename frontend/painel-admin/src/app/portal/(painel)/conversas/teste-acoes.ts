"use server";

import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clinicaIa } from "@/db/schema";
import { exigirCliente } from "@/lib/cliente/sessao";
import { chaveTestePortal as chaveDo } from "@/lib/conversa-teste";

/**
 * TESTAR A IA no painel do cliente (10/12/2026, pedido do Matheus): o cliente escreve como se fosse um
 * paciente e vê como a IA DELE responde: o prompt PUBLICADO pela SYN, o comportamento, a agenda (só
 * confere, não marca) e o mesmo ritmo do WhatsApp. Nada vai para o WhatsApp nem para Conversas.
 * A clínica vem SEMPRE da sessão; a conversa de teste dele é separada da do admin.
 */
const LIMITE_HORA = 40;
/** O erro de verdade (chave, limite, modelo) é coisa da SYN: o cliente vê só isto. O prompt nunca sai daqui. */
const ERRO_CLIENTE = "A IA não conseguiu responder agora. Tente de novo em instantes.";
/** Qual prompt publicado a conversa de teste de cada cliente usou por último (para recomeçar quando muda). */
const ultimoPrompt: Map<string, string> = ((globalThis as unknown as { __synTestePortalPrompt?: Map<string, string> }).__synTestePortalPrompt ??= new Map());
const usos: Map<string, number[]> = ((globalThis as unknown as { __synTestePortal?: Map<string, number[]> }).__synTestePortal ??= new Map());

export type FalaDoTeste = { de: "cliente" | "ia"; texto: string; em: string; erro?: boolean; sistema?: boolean };
export type EstadoTeste = { falas: FalaDoTeste[]; situacao: "esperando" | "pensando" | "digitando" | null };

export async function acaoLerTeste(): Promise<EstadoTeste> {
  const c = await exigirCliente();
  const { lerConversaTeste } = await import("@/lib/conversa-teste");
  const t = lerConversaTeste(chaveDo(c.clinicaId));
  // sem custo/tokens/nota interna: só a conversa
  return { falas: t.falas.map((f) => ({ de: f.de === "cliente" ? "cliente" : "ia", texto: f.erro ? ERRO_CLIENTE : f.texto, em: f.em, ...(f.erro ? { erro: true } : {}), ...(f.sistema ? { sistema: true } : {}) })), situacao: t.situacao ?? null };
}

export async function acaoEnviarTeste(mensagem: string): Promise<{ erro?: string }> {
  const c = await exigirCliente();
  const msg = mensagem.trim().slice(0, 1000);
  if (!msg) return { erro: "Escreva uma mensagem." };
  const agora = Date.now();
  const recentes = (usos.get(c.clinicaId) ?? []).filter((t) => agora - t < 3_600_000);
  if (recentes.length >= LIMITE_HORA) return { erro: "Muitos testes nesta hora. Tente de novo daqui a pouco." };
  usos.set(c.clinicaId, [...recentes, agora]);
  const banco = await db();
  const [ia] = await banco.select({ prompt: clinicaIa.prompt }).from(clinicaIa).where(eq(clinicaIa.clinicaId, c.clinicaId));
  if (!ia?.prompt?.trim()) return { erro: "A sua IA ainda está sendo configurada pela SYN. Assim que estiver pronta, dá para testar aqui." };
  const conversa = await import("@/lib/conversa-teste");
  const { simular } = await import("@/lib/simulador");
  const { responderTeste } = await import("@/lib/teste-ia");
  const chave = chaveDo(c.clinicaId);
  // 10/12/2026: a SYN publicou um prompt novo? A conversa de teste recomeça sozinha, para as respostas
  // do prompt antigo não puxarem a IA para o jeito velho. O prompt é lido do banco a cada mensagem.
  const assinatura = createHash("sha256").update(ia.prompt).digest("hex");
  const antes = ultimoPrompt.get(chave);
  if (antes !== undefined && antes !== assinatura) conversa.recomecarComPromptNovo(chave);
  ultimoPrompt.set(chave, assinatura);
  const quem = c.nome.trim().split(/\s+/)[0] || "Você";
  conversa.adicionarFala(chave, { de: "cliente", texto: msg, em: new Date().toISOString(), quem });
  const rodada = conversa.novaRodada(chave);
  void responderTeste(banco, c.clinicaId, rodada, { prompt: ia.prompt, versaoPrompt: "publicado", quem, chave }, {
    esperar: (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms))),
    agora: () => new Date(),
    avisar: () => {},
    simular,
  }).catch((e) => {
    console.error("[teste da IA no painel do cliente]", e instanceof Error ? e.message : e);
    conversa.marcarSituacao(chave, null);
    conversa.liberar(chave);
  });
  return {};
}

export async function acaoRecomecarTestePortal(): Promise<void> {
  const c = await exigirCliente();
  const { recomecarConversaTeste } = await import("@/lib/conversa-teste");
  recomecarConversaTeste(chaveDo(c.clinicaId));
}
