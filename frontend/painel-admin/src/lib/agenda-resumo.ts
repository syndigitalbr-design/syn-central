import type { ConfigAgenda } from "./agenda-config";

const tempo = (m: number) => (m < 60 ? `${m} minutos` : m < 1440 ? `${m / 60} ${m === 60 ? "hora" : "horas"}` : `${m / 1440} ${m === 1440 ? "dia" : "dias"}`);

/**
 * Uma frase simples de quando a IA oferece horário, como exemplo do dia a dia (reescrita em 04/12/2026:
 * "achei meio confuso"). Sem banco: roda no navegador.
 */
export function resumoQuandoMarca(c: Pick<ConfigAgenda, "antecedenciaMin" | "diasAFrente" | "intervaloMin">, duracaoMin: number) {
  const desde = c.antecedenciaMin === 0 ? "já para agora" : `a partir de daqui a ${tempo(c.antecedenciaMin)}`;
  const folga = c.intervaloMin ? `e deixa ${c.intervaloMin} minutos livres entre um atendimento e outro` : "e pode marcar um atendimento colado no outro";
  return `Exemplo: se alguém pedir horário agora, a IA oferece horários ${desde} até daqui a ${c.diasAFrente} dias. Cada atendimento ocupa ${tempo(duracaoMin)} na agenda, ${folga}.`;
}
