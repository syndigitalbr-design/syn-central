/**
 * ÁREAS DO PAINEL (02/12/2026): o dono escolhe, para cada pessoa, quais áreas ela vê. A área
 * bloqueada some do menu e, se a pessoa abrir o endereço, volta para uma área liberada (a
 * conferência fica em exigirAdmin, que roda em toda tela e em toda ação). Configurações nunca é
 * bloqueada (perfil e senha de cada um ficam lá); o dono nunca é bloqueado.
 */
export const AREAS = [
  ["inicio", "Início"],
  ["clinicas", "Clientes"],
  ["servidor", "Servidor"],
  ["dashboard", "Dashboard"],
  ["operacao", "Operação"],
  ["auditoria", "Auditoria"],
  ["controle", "Controle"],
] as const;
export type Area = (typeof AREAS)[number][0];
const IDS = AREAS.map(([a]) => a) as readonly string[];

/** De qual área é este endereço ("/operacao/metas" → "operacao"); null = livre (Configurações, /api…). */
export function areaDoCaminho(caminho: string): Area | null {
  const primeiro = caminho.split("/")[1] ?? "";
  if (primeiro === "crm") return "operacao";
  return IDS.includes(primeiro) ? (primeiro as Area) : null;
}

export const limparAreas = (lista: unknown): Area[] =>
  Array.isArray(lista) ? [...new Set(lista.map(String).filter((a) => IDS.includes(a)))] as Area[] : [];

/** Para onde mandar quem abriu uma área bloqueada: a primeira liberada, ou Configurações. */
export const primeiraLiberada = (bloqueadas: readonly string[]) => {
  const a = AREAS.find(([id]) => !bloqueadas.includes(id));
  return a ? `/${a[0]}` : "/configuracoes";
};
