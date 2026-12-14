/**
 * ENDEREÇO NOVO DO WHATSAPP ("@lid") DE CADA CONTATO (14/12/2026).
 * O WhatsApp passou a identificar parte dos contatos por um código interno ("…@lid") em vez do
 * número. O painel responde para o número (a mensagem chega igual), mas o "digitando…" mandado para o
 * número pode não aparecer na conversa que, no celular do contato, está no endereço @lid. Quando o
 * contato escreve, a entrada anota aqui "este número = este @lid"; o "digitando" vai para os dois.
 * Fica só na memória do painel (o atendente responde segundos depois de a mensagem chegar).
 */
const MAXIMO = 5_000;
const mapa: Map<string, string> = ((globalThis as unknown as { __synLid?: Map<string, string> }).__synLid ??= new Map());

const chave = (instancia: string, numero: string) => `${instancia}|${numero.replace(/\D/g, "")}`;

export function anotarLid(instancia: string, numero: string, lid: string) {
  if (!numero || !/^\d+$/.test(numero.replace(/\D/g, "")) || !lid.endsWith("@lid")) return;
  if (mapa.size >= MAXIMO) mapa.clear();
  mapa.set(chave(instancia, numero), lid);
}

/** O "@lid" conhecido deste número nesta conexão (null = não se sabe ou o contato não usa @lid). */
export function lidDe(instancia: string, numero: string): string | null {
  if (numero.includes("@")) return null;
  return mapa.get(chave(instancia, numero)) ?? null;
}
