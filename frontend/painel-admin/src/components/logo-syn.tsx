/**
 * Desenho da logo oficial "SYN" (vetor fiel ao arquivo da marca, 26/11/2026): letras geométricas,
 * S com cantos arredondados e pontas cortadas em diagonal, Y com a base em bisel, N azul #1A5DF0.
 * Usada pelo painel do cliente e pelo site. A cor do "SY" vem de `corSY` (padrão: var(--tinta)).
 */
export const AZUL_SYN = "#1a5df0";
export const MARINHO_SYN = "#171c33";

const CAMINHO_SY =
  "M91 0H24A24 24 0 0 0 0 24V33A24 24 0 0 0 24 57H77A10 10 0 0 1 87 67V75A10 10 0 0 1 77 85H11L1 100H78A24 24 0 0 0 102 76V66A24 24 0 0 0 78 42H25A10 10 0 0 1 15 32V25A10 10 0 0 1 25 15H81ZM102 0H121L155.5 37L190 0H209L163.5 48.8V86L147.5 100V48.8Z";
const CAMINHO_N = "M216 0H225L286 70V0H301V100H294L231 28V100H216Z";

export function DesenhoLogoSyn({ className = "", corSY = "var(--tinta)", classeSY }: { className?: string; corSY?: string; classeSY?: string }) {
  return (
    <svg viewBox="0 0 301 100" className={className} role="img" aria-label="SYN">
      <path className={classeSY} fill={corSY} d={CAMINHO_SY} />
      <path fill={AZUL_SYN} d={CAMINHO_N} />
    </svg>
  );
}
