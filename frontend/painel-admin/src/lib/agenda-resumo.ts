import type { ConfigAgenda } from "./agenda-config";

/** Uma frase simples de quando a IA oferece horário (para bater o olho na aba Agenda). Sem banco: roda no navegador. */
export function resumoQuandoMarca(c: Pick<ConfigAgenda, "antecedenciaMin" | "diasAFrente" | "intervaloMin">, duracaoMin: number) {
  const m = c.antecedenciaMin;
  const antes =
    m === 0
      ? "a partir de agora"
      : `a partir de ${m < 60 ? `${m} min` : m < 1440 ? `${m / 60} ${m === 60 ? "hora" : "horas"}` : `${m / 1440} ${m === 1440 ? "dia" : "dias"}`} depois de agora`;
  const folga = c.intervaloMin ? `com ${c.intervaloMin} min de folga` : "sem folga";
  return `A IA oferece horários de ${duracaoMin} min, ${antes}, até ${c.diasAFrente} dias à frente, ${folga} entre um atendimento e outro.`;
}
