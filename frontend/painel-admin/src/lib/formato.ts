const FUSO = "America/Sao_Paulo";

export const dataHora = (d: Date | null) =>
  d ? d.toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" }) : "";

export const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: FUSO, timeStyle: "short" });

/** 5511999999999 → (11) 99999-9999 */
export function telefone(n: string) {
  const d = n.startsWith("55") ? n.slice(2) : n;
  if (d.length < 10) return n;
  const meio = d.length === 11 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, meio)}-${d.slice(meio)}`;
}
