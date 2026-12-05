import type { ConfigAgenda } from "./agenda-config";

const tempo = (m: number) => (m < 60 ? `${m} minutos` : m < 1440 ? `${m / 60} ${m === 60 ? "hora" : "horas"}` : `${m / 1440} ${m === 1440 ? "dia" : "dias"}`);

/**
 * Uma frase simples de quando a IA oferece horário, como exemplo do dia a dia (reescrita em 04/12/2026:
 * "achei meio confuso"). Sem banco: roda no navegador.
 */
export function resumoQuandoMarca(c: Pick<ConfigAgenda, "antecedenciaMin" | "diasAFrente" | "intervaloMin">, duracaoMin: number) {
  const desde = c.antecedenciaMin === 0 ? "já para agora" : `a partir de daqui a ${tempo(c.antecedenciaMin)}`;
  const bloco = minutosDoBloco(duracaoMin, c.intervaloMin);
  const seq = [0, 1, 2, 3].map((i) => hora(8 * 60 + i * bloco));
  const intervalo = c.intervaloMin ? ` + ${c.intervaloMin} minutos de intervalo` : ", sem intervalo";
  return `Como fica: cada atendimento dura ${tempo(duracaoMin)}${intervalo}. Num dia livre que abre às 8h, a IA oferece ${seq.join(", ")}… Se alguém marcar às ${seq[0]}, o próximo livre é ${seq[1]}. Ela oferece horários ${desde} e até ${c.diasAFrente} dias à frente.`;
}

/** Tamanho de cada "bloco" da agenda: atendimento + intervalo, arredondado para 15 min (25 → 30; 20 + 40 → 60). */
export function minutosDoBloco(duracaoMin: number, intervaloMin: number) {
  return Math.max(15, Math.ceil((Math.max(5, duracaoMin) + Math.max(0, intervaloMin)) / 15) * 15);
}
const hora = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
