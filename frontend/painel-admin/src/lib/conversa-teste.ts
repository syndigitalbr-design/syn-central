import type { FalaSimulada } from "./simulador";

/**
 * Conversa de teste do simulador, UMA por cliente, guardada no servidor (23/11/2026): todo mundo
 * que está na aba IA vê as mesmas mensagens, quem perguntou e quando a IA está pensando. Fica só
 * na memória do painel (some se o painel reiniciar); nunca vai para o WhatsApp nem para Conversas.
 *
 * 03/12/2026: o teste segue o mesmo ritmo do WhatsApp (esperar o contato parar de mandar, pensar,
 * "digitando…" e as partes uma por uma). `situacao` diz em que passo está.
 */
export type FalaTeste = FalaSimulada & {
  quem?: string;
  aviso?: string;
  erro?: boolean;
};
export type SituacaoTeste = "esperando" | "pensando" | "digitando" | null;
export type ConversaTeste = {
  falas: FalaTeste[];
  pensando: string | null;
  situacao?: SituacaoTeste;
};

type Interna = ConversaTeste & { rodada: number; ocupada: boolean };

const MAX_FALAS = 60;
const global_ = globalThis as unknown as {
  __synConversaTeste?: Map<string, Interna>;
};
const conversas = (global_.__synConversaTeste ??= new Map());

function pegar(clinicaId: string): Interna {
  let c = conversas.get(clinicaId);
  if (!c) {
    c = {
      falas: [],
      pensando: null,
      situacao: null,
      rodada: 0,
      ocupada: false,
    };
    conversas.set(clinicaId, c);
  }
  return c;
}

export function lerConversaTeste(clinicaId: string): ConversaTeste {
  const c = conversas.get(clinicaId);
  return c
    ? {
        falas: [...c.falas],
        pensando: c.pensando,
        situacao: c.situacao ?? null,
      }
    : { falas: [], pensando: null, situacao: null };
}

export function adicionarFala(clinicaId: string, fala: FalaTeste) {
  const c = pegar(clinicaId);
  c.falas = [...c.falas, fala].slice(-MAX_FALAS);
}

export function marcarPensando(clinicaId: string, quem: string | null) {
  const c = pegar(clinicaId);
  c.pensando = quem;
  c.situacao = quem ? "pensando" : null;
}

/** Em que passo a IA do teste está (aparece embaixo da conversa). */
export function marcarSituacao(
  clinicaId: string,
  situacao: SituacaoTeste,
  quem?: string | null,
) {
  const c = pegar(clinicaId);
  c.situacao = situacao;
  if (quem !== undefined) c.pensando = quem;
  if (!situacao) c.pensando = null;
}

/** Cada mensagem nova do contato abre uma rodada; a resposta só sai se nenhuma outra chegou depois. */
export function novaRodada(clinicaId: string) {
  return ++pegar(clinicaId).rodada;
}
export const rodadaAtual = (clinicaId: string) =>
  conversas.get(clinicaId)?.rodada ?? 0;

/** Uma resposta por vez (no WhatsApp também: termina o assunto antes de responder o resto). */
export function ocupar(clinicaId: string) {
  const c = pegar(clinicaId);
  if (c.ocupada) return false;
  c.ocupada = true;
  return true;
}
export function liberar(clinicaId: string) {
  const c = conversas.get(clinicaId);
  if (c) c.ocupada = false;
}

export function recomecarConversaTeste(clinicaId: string) {
  const c = conversas.get(clinicaId);
  // a rodada continua contando: uma resposta que estava a caminho não aparece na conversa nova
  conversas.set(clinicaId, {
    falas: [],
    pensando: null,
    situacao: null,
    rodada: (c?.rodada ?? 0) + 1,
    ocupada: false,
  });
}

/** O que vai para a IA como histórico (sem as falas de erro). */
export const historicoDaConversa = (clinicaId: string): FalaSimulada[] =>
  lerConversaTeste(clinicaId)
    .falas.filter((f) => !f.erro)
    .map(({ de, texto, em }) => ({ de, texto, em }));

/**
 * Separa a conversa em "o que já foi conversado" e "o que o contato mandou depois da última resposta
 * da IA" (as mensagens picadas que a IA responde de uma vez, como no WhatsApp).
 */
export function separarPendentes(falas: FalaSimulada[]) {
  let i = falas.length;
  while (i > 0 && falas[i - 1].de === "cliente") i--;
  return { historico: falas.slice(0, i), pendentes: falas.slice(i) };
}
