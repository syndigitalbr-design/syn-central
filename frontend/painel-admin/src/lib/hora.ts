/** Hora (0–23) em Brasília. Serve ao servidor e ao navegador. */
export const horaBrasilia = (d: Date) =>
  Number(d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false })) % 24;

/** 0h–11h59 bom dia · 12h–18h59 boa tarde · 19h–23h59 boa noite (horário de Brasília). */
export function saudacaoDaHora(hora: number) {
  return hora < 12 ? "Bom dia" : hora < 19 ? "Boa tarde" : "Boa noite";
}
