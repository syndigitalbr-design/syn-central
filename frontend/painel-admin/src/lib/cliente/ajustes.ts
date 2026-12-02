import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa } from "@/db/schema";
import { definirModo, salvarEspera } from "@/lib/ia";
import { definirAgenda } from "@/lib/ia-contexto";
import { salvarFollowup } from "@/lib/ia-followup";

/**
 * AJUSTES QUE O PRÓPRIO CLIENTE FAZ em Configurações (28/11/2026, pedido do Matheus: "tudo que for
 * de configuração fica em Configurações"). Usam as MESMAS funções do admin (mesmas regras e mesma
 * auditoria, com adminId null); o `clinicaId` vem sempre da sessão do cliente.
 */

/** Liga ("ia") ou desliga a IA. Ligar só dá certo se a SYN já preparou a IA (modelo e chave). */
export async function ligarIaCliente(db: Db, clinicaId: string, ligar: boolean) {
  try {
    await definirModo(db, null, clinicaId, ligar ? "ia" : "desligado");
  } catch (e) {
    if (ligar && e instanceof Error && e.message.startsWith("Para usar a IA")) {
      throw new Error("A SYN ainda está preparando a sua IA. Fale com a SYN para ligar.");
    }
    throw e;
  }
}

/** A IA marca horários na agenda (ou só tira dúvidas). */
export function agendaCliente(db: Db, clinicaId: string, ligada: boolean) {
  return definirAgenda(db, null, clinicaId, ligada);
}

/** A IA ouve os áudios do cliente (só nos planos PRO e ELITE). */
export async function audioCliente(db: Db, clinicaId: string, ligado: boolean) {
  const { definirAudio } = await import("@/lib/audio-ia");
  return definirAudio(db, null, clinicaId, ligado);
}

/** Quanto tempo a IA espera a pessoa terminar de escrever antes de responder (0 a 300 s). */
export function esperaCliente(db: Db, clinicaId: string, segundos: number) {
  return salvarEspera(db, null, clinicaId, String(segundos));
}

/** Follow-up: liga/desliga, depois de quantas horas e quantas vezes. A instrução escrita pela SYN fica. */
export async function followupCliente(db: Db, clinicaId: string, d: { ligado: boolean; horas: number; maximo: number }) {
  const [atual] = await db.select({ instrucao: clinicaIa.followupInstrucao }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  if (!atual) throw new Error("Cliente não encontrado.");
  await salvarFollowup(db, null, clinicaId, { ...d, instrucao: atual.instrucao });
}
