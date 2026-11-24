import type { FalaSimulada } from "./simulador";

/**
 * Conversa de teste do simulador, UMA por cliente, guardada no servidor (23/11/2026): todo mundo
 * que está na aba IA vê as mesmas mensagens, quem perguntou e quando a IA está pensando. Fica só
 * na memória do painel (some se o painel reiniciar); nunca vai para o WhatsApp nem para Conversas.
 */
export type FalaTeste = FalaSimulada & { quem?: string; aviso?: string; erro?: boolean };
export type ConversaTeste = { falas: FalaTeste[]; pensando: string | null };

const MAX_FALAS = 60;
const global_ = globalThis as unknown as { __synConversaTeste?: Map<string, ConversaTeste> };
const conversas = (global_.__synConversaTeste ??= new Map());

export function lerConversaTeste(clinicaId: string): ConversaTeste {
  const c = conversas.get(clinicaId);
  return c ? { falas: [...c.falas], pensando: c.pensando } : { falas: [], pensando: null };
}

export function adicionarFala(clinicaId: string, fala: FalaTeste) {
  const c = conversas.get(clinicaId) ?? { falas: [], pensando: null };
  c.falas = [...c.falas, fala].slice(-MAX_FALAS);
  conversas.set(clinicaId, c);
}

export function marcarPensando(clinicaId: string, quem: string | null) {
  const c = conversas.get(clinicaId) ?? { falas: [], pensando: null };
  c.pensando = quem;
  conversas.set(clinicaId, c);
}

export function recomecarConversaTeste(clinicaId: string) {
  conversas.delete(clinicaId);
}

/** O que vai para a IA como histórico (sem as falas de erro). */
export const historicoDaConversa = (clinicaId: string): FalaSimulada[] =>
  lerConversaTeste(clinicaId)
    .falas.filter((f) => !f.erro)
    .map(({ de, texto, em }) => ({ de, texto, em }));
