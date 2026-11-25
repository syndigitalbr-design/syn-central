import { horaBrasilia, saudacaoDaHora } from "./hora";

/**
 * Frase da animação de boas-vindas (25/11/2026), conforme quanto tempo a pessoa ficou fora.
 * Mais de 20 jeitos de falar, sorteados dentro de cada situação, para não ficar repetido.
 */
type Situacao = "primeira" | "minutos" | "horas" | "outro_dia" | "dias" | "semanas" | "meses";

const FRASES: Record<Situacao, string[]> = {
  primeira: [
    "Seja muito bem-vindo à SYN Central, {nome}!",
    "Primeira vez por aqui, {nome}? Fica à vontade!",
    "Bem-vindo, {nome}! Tudo pronto pra começar.",
  ],
  minutos: [
    "Que bom te ver de volta, {nome}!",
    "Voltou rapidinho, {nome}! Bora continuar?",
    "De volta em minutos. Foco total, {nome}!",
    "Nem deu tempo de sentir falta, {nome}!",
  ],
  horas: [
    "Bem-vindo de volta, {nome}!",
    "{saudacao}, {nome}! Tudo pronto pra você.",
    "Olha quem voltou: {nome}!",
    "De volta à central, {nome}. Vamos nessa?",
  ],
  outro_dia: [
    "{saudacao}, {nome}! Um novo dia começou.",
    "Novo dia, novas conversas, {nome}!",
    "{saudacao}, {nome}! Vamos fazer hoje valer.",
    "Bem-vindo, {nome}! A SYN já está no ar.",
  ],
  dias: [
    "Quanto tempo, {nome}! Sentimos sua falta.",
    "{dias} dias longe, {nome}! Bora colocar em dia?",
    "Que saudade, {nome}! Tudo te esperando aqui.",
  ],
  semanas: [
    "Olha só quem apareceu! Que bom te ver, {nome}.",
    "{nome}, a SYN sentiu sua falta!",
    "Quanto tempo, {nome}! Faz {semanas} semana(s).",
  ],
  meses: [
    "Uau, {nome}! Mais de um mês. Bem-vindo de volta!",
    "Quanto tempo mesmo, {nome}! Vamos ver as novidades?",
  ],
};
const MADRUGADA = ["Trabalhando até tarde, {nome}? Bem-vindo!", "Madrugada produtiva, {nome}! Bora lá."];
const CEDINHO = ["Madrugou, {nome}! Bom dia!", "Acordou cedo, {nome}! Café e bora."];

export const TOTAL_FRASES = Object.values(FRASES).reduce((t, l) => t + l.length, 0) + MADRUGADA.length + CEDINHO.length;

export function situacaoDe(ultimaVez: Date | null, agora: Date): Situacao {
  if (!ultimaVez) return "primeira";
  const min = (agora.getTime() - ultimaVez.getTime()) / 60_000;
  const diaDe = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
  if (min < 60) return "minutos";
  if (diaDe(ultimaVez) === diaDe(agora)) return "horas";
  const dias = min / 1440;
  if (dias < 2) return "outro_dia";
  if (dias < 7) return "dias";
  if (dias < 30) return "semanas";
  return "meses";
}

/** A frase escolhida, com o nome, a saudação da hora e quanto tempo passou. `sorteio` entre 0 e 1. */
export function fraseDeBoasVindas(nome: string, ultimaVez: Date | null, agora: Date, sorteio = Math.random()): string {
  const s = situacaoDe(ultimaVez, agora);
  const hora = horaBrasilia(agora);
  let lista = FRASES[s];
  // de vez em quando, uma frase do horário (madrugada ou bem cedo)
  if (s !== "primeira" && sorteio < 0.35) {
    if (hora >= 23 || hora < 4) lista = MADRUGADA;
    else if (hora >= 4 && hora < 7) lista = CEDINHO;
  }
  const dias = ultimaVez ? Math.floor((agora.getTime() - ultimaVez.getTime()) / 86_400_000) : 0;
  return lista[Math.floor(sorteio * lista.length) % lista.length]
    .replaceAll("{nome}", nome)
    .replaceAll("{saudacao}", saudacaoDaHora(hora))
    .replaceAll("{dias}", String(dias))
    .replaceAll("{semanas}", String(Math.max(1, Math.floor(dias / 7))));
}
