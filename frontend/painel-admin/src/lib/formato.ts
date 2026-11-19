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

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
/** 123456 centavos → "R$ 1.234,56" */
export const reais = (centavos: number) => BRL.format(centavos / 100);

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MESES_LONGOS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
/** "2026-11" → "nov" */
export const mesCurto = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1];
/** "2026-11" → "novembro de 2026" */
export const mesLongo = (mes: string) => `${MESES_LONGOS[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
/** "2026-11" → "Novembro de 2026" (para títulos) */
export const mesTitulo = (mes: string) => {
  const t = mesLongo(mes);
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** "agora", "há 5 min", "há 2 h", "ontem", "há 3 dias" (para listas que se atualizam sozinhas). */
export function haQuanto(d: Date, agora: Date = new Date()): string {
  const min = Math.floor((agora.getTime() - d.getTime()) / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.floor(h / 24);
  return dias === 1 ? "ontem" : `há ${dias} dias`;
}
