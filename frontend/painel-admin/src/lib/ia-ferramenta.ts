/**
 * O que a IA mandou para a ferramenta (10/12/2026). O Sonnet 5.5 não aceita ser OBRIGADO a usar uma
 * ferramenta (tool_choice "tool" dá erro 400), então pedimos no texto e, se ela responder em texto,
 * aproveitamos o JSON que vier. Sem nada aproveitável, dá erro (nunca finge que veio vazio).
 */
export function entradaDaFerramenta(conteudo: readonly { type: string }[]): unknown {
  const bloco = conteudo.find((b) => b.type === "tool_use") as { input?: unknown } | undefined;
  if (bloco?.input && typeof bloco.input === "object") return bloco.input;
  const texto = conteudo.map((b) => (b.type === "text" ? (b as { text?: string }).text ?? "" : "")).join("");
  const m = texto.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      return JSON.parse(m[0]);
    } catch {
      /* cai no erro abaixo */
    }
  }
  throw new Error("A IA não devolveu a resposta no formato certo. Tente de novo.");
}
