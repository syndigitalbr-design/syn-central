/**
 * RESPOSTAS QUE A IA ACABOU DE MANDAR (01/12/2026). O WhatsApp devolve cada envio ao webhook como
 * "enviada por mim". Se essa cópia chegava antes de a IA gravar a resposta, o painel achava que alguém
 * da equipe tinha respondido pelo celular e PAUSAVA a IA por 12 h, conversa após conversa (parecia
 * que a IA desligava em todas). Agora a IA anota o que vai mandar e a entrada reconhece a cópia.
 * Fica na memória do processo (a entrada e a IA rodam no mesmo painel).
 */
const VALIDADE_MS = 3 * 60_000;
const recentes = new Map<string, { texto: string; em: number }[]>();
const igual = (t: string) => t.replace(/\s+/g, " ").trim();

function limpar(agora: number) {
  for (const [id, lista] of recentes) {
    const vivos = lista.filter((x) => agora - x.em < VALIDADE_MS);
    if (vivos.length) recentes.set(id, vivos);
    else recentes.delete(id);
  }
}

/** Chame ANTES de mandar a resposta da IA pelo WhatsApp. */
export function anotarEnvioDaIa(conversaId: string, texto: string, agora = Date.now()) {
  limpar(agora);
  recentes.set(conversaId, [...(recentes.get(conversaId) ?? []), { texto: igual(texto), em: agora }]);
}

/** A mensagem "enviada por mim" que chegou é a cópia de uma resposta da IA? (vale uma vez) */
export function foiEnvioDaIa(conversaId: string, texto: string, agora = Date.now()): boolean {
  limpar(agora);
  const lista = recentes.get(conversaId) ?? [];
  const i = lista.findIndex((x) => x.texto === igual(texto));
  if (i < 0) return false;
  lista.splice(i, 1);
  return true;
}
