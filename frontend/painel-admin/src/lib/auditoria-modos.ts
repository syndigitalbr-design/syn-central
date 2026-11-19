/** "Ver por" do Arquivo da Auditoria (sem dependências: a tela no navegador também usa). */
export const MODOS = [
  ["semana", "Semana"],
  ["mes", "Mês"],
  ["dia", "Dia"],
  ["periodo", "Período"],
] as const;
export type Modo = (typeof MODOS)[number][0];
