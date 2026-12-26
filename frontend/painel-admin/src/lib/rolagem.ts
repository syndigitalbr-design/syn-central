/** Contas da rolagem suave do painel (components/rolagem-suave.tsx). */

/** Tempo (ms) para percorrer ~63% do que falta. Menor = mais seco; maior = desliza mais. */
export const DESLIZE_MS = 85;

/** Próxima posição: anda uma parte do que falta. Dá o mesmo resultado em monitor de 60, 75 ou 144 Hz. */
export function deslizar(pos: number, alvo: number, dt: number): number {
  const nova = alvo + (pos - alvo) * Math.exp(-dt / DESLIZE_MS);
  return Math.abs(alvo - nova) < 0.5 ? alvo : nova;
}

/** Roda de mouse comum (vai de 120 em 120)? Touchpad já desliza sozinho e fica com o navegador. */
export function rodaDeMouse(e: { deltaY: number; deltaX: number; wheelDeltaY?: number }): boolean {
  return e.deltaX === 0 && Math.abs(e.deltaY) >= 1 && !!e.wheelDeltaY && e.wheelDeltaY % 120 === 0;
}
