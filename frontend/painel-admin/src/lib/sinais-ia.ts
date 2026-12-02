/**
 * SINAIS DA IA (29/11/2026). Ao responder, a IA pode deixar uma marca escondida no fim do texto para o
 * painel saber o que aconteceu na conversa: combinou um horário ou o contato pediu uma pessoa. A marca
 * é SEMPRE tirada antes de mandar ao contato (inclusive se vier quebrada). É o que alimenta os avisos
 * do grupo, o CRM e "Horários combinados" nos relatórios. Antes disso nada registrava agendamento.
 */
export type Sinais = { agendamento: { quando: string; servico: string } | null; equipe: string | null };

export const BLOCO_SINAL_AGENDA = [
  "Registro interno de horário (a pessoa nunca vê):",
  "Quando, e SOMENTE quando, um dia e horário ficar combinado e confirmado pela pessoa nesta mensagem, escreva a sua resposta normal e, na última linha, sozinha, a marca exata:",
  "[[SYN:AGENDADO|AAAA-MM-DD HH:MM|serviço]]",
  "Exemplo: [[SYN:AGENDADO|2026-12-03 09:00|Limpeza]] (data e hora no horário de Brasília, nesse formato exato)",
  "Sugerir horários não é combinar: sem a confirmação da pessoa, não escreva a marca. Não repita a marca nas mensagens seguintes do mesmo horário e nunca fale dela.",
].join("\n");

export const BLOCO_SINAL_EQUIPE = [
  "Registro interno de pedido de atendimento humano (a pessoa nunca vê):",
  "Se a pessoa pedir claramente para falar com alguém da equipe, ou se você não puder resolver e disser que a equipe vai cuidar, escreva a sua resposta normal e, na última linha, sozinha, a marca exata:",
  "[[SYN:EQUIPE|motivo em poucas palavras]]",
  "Escreva a marca uma vez só por pedido e nunca fale dela.",
].join("\n");

const limpo = (v: string | undefined, max: number) => (v ?? "").replace(/[\r\n*_~`]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function extrairSinais(bruto: string, manterPartes = false): { texto: string } & Sinais {
  let agendamento: Sinais["agendamento"] = null;
  let equipe: string | null = null;
  const texto = bruto
    .replace(/\[\[\s*SYN:([^\]]*)\]\]?/gi, (_, dentro: string) => {
      const [tipo, a, b] = dentro.split("|");
      // marca de "quebre aqui" (modo realista, src/lib/ritmo-ia.ts): fica para o sistema dividir
      if (/^parte$/i.test(tipo.trim())) return manterPartes ? "\n[[SYN:PARTE]]\n" : "\n\n";
      if (/^agendado$/i.test(tipo.trim()) && limpo(a, 80)) agendamento = { quando: limpo(a, 80), servico: limpo(b, 80) };
      if (/^equipe$/i.test(tipo.trim())) equipe = limpo(a, 160) || "pediu atendimento humano";
      return "";
    })
    // marca cortada no meio (resposta truncada): some também
    .replace(/\[\[\s*SYN:(?!PARTE\]\])[\s\S]*$/i, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { texto, agendamento, equipe };
}
