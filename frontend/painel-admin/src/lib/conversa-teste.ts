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
  /** Identificador da fala (03/12/2026): marca quais mensagens do contato a IA já respondeu. */
  id?: string;
  /** Mensagem do contato que a IA já respondeu (as que chegam enquanto ela digita ficam sem marca). */
  respondida?: boolean;
  /** Aviso do sistema na conversa (ex.: "a SYN atualizou a sua IA"); não vai para a IA. */
  sistema?: boolean;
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
const conversas: Map<string, Interna> = (global_.__synConversaTeste ??=
  new Map());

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

let proximoId = 0;
export function adicionarFala(clinicaId: string, fala: FalaTeste) {
  const c = pegar(clinicaId);
  c.falas = [
    ...c.falas,
    { id: `f${Date.now()}-${proximoId++}`, ...fala },
  ].slice(-MAX_FALAS);
}

/**
 * As mensagens do contato que a IA ainda NÃO respondeu (03/12/2026, pedido do Matheus: "se eu mandar
 * mais coisa enquanto ela digita, ela não responde"). Antes valia "o que veio depois da última fala da
 * IA", e a mensagem mandada no meio da resposta ficava para trás. Agora cada uma tem a sua marca.
 * O histórico é todo o resto, na ordem; as pendentes vão juntas como a mensagem nova.
 */
export function pendentesDoTeste(clinicaId: string) {
  const falas = lerConversaTeste(clinicaId).falas.filter((f) => !f.erro && !f.sistema);
  const pendentes = falas
    .filter((f) => f.de === "cliente" && !f.respondida)
    .map(({ id, de, texto, em }) => ({ id: id ?? "", de, texto, em }));
  const ids = new Set(pendentes.map((p) => p.id));
  const historico = falas
    .filter((f) => !ids.has(f.id ?? ""))
    .map(({ de, texto, em, nota }) => ({ de, texto, em, ...(nota ? { nota } : {}) }));
  return { historico, pendentes };
}

/** Marca as mensagens que a IA respondeu (não entram de novo na próxima resposta). */
export function marcarRespondidas(clinicaId: string, ids: string[]) {
  const c = conversas.get(clinicaId);
  if (!c) return;
  const marcar = new Set(ids);
  c.falas = c.falas.map((f) =>
    f.id && marcar.has(f.id) ? { ...f, respondida: true } : f,
  );
}

/** A fala ainda está na conversa? (se recomeçaram a conversa, não está mais) */
export const falaExiste = (clinicaId: string, id: string) =>
  !!conversas.get(clinicaId)?.falas.some((f) => f.id === id);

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
    .falas.filter((f) => !f.erro && !f.sistema)
    .map(({ de, texto, em }) => ({ de, texto, em }));

/** A conversa de teste do painel do cliente (separada da do admin). */
export const chaveTestePortal = (clinicaId: string) => `portal:${clinicaId}`;
export const AVISO_PROMPT_NOVO = "🔄 A SYN atualizou a sua IA agora. A conversa de teste recomeçou com a versão nova.";

/**
 * PROMPT NOVO PUBLICADO (11/12/2026, pedido do Matheus: "atualizar em TEMPO REAL no painel do
 * cliente"): a conversa de teste recomeça na hora, com um aviso, e uma resposta do prompt antigo que
 * estava a caminho não aparece mais (a rodada muda). A tela do cliente confere sozinha e já mostra.
 */
export function recomecarComPromptNovo(chave: string) {
  recomecarConversaTeste(chave);
  adicionarFala(chave, { de: "ia", texto: AVISO_PROMPT_NOVO, em: new Date().toISOString(), sistema: true });
}

/**
 * Separa a conversa em "o que já foi conversado" e "o que o contato mandou depois da última resposta
 * da IA" (as mensagens picadas que a IA responde de uma vez, como no WhatsApp).
 */
export function separarPendentes(falas: FalaSimulada[]) {
  let i = falas.length;
  while (i > 0 && falas[i - 1].de === "cliente") i--;
  return { historico: falas.slice(0, i), pendentes: falas.slice(i) };
}
