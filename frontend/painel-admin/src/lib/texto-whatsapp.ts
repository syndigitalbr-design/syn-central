/**
 * Formatação do WhatsApp → pedaços para a tela (sem HTML cru, então não tem como injetar nada):
 *   *negrito*   _itálico_   ~riscado~   ```mono```   `mono`
 * Igual ao WhatsApp: o marcador só vale colado no texto (`*oi*`, não `* oi *`) e não no meio de
 * uma palavra (`2*3*4` fica como está). Negrito/itálico/riscado podem ficar um dentro do outro;
 * dentro de mono nada é formatado. Quebras de linha ficam por conta do CSS (pre-wrap).
 */

export type Pedaco = string | { tipo: "negrito" | "italico" | "riscado" | "mono"; filhos: Pedaco[] };

const MARCAS = { "*": "negrito", _: "italico", "~": "riscado" } as const;
const LETRA = /[\p{L}\p{N}]/u;

export function analisarWhatsapp(texto: string): Pedaco[] {
  const saida: Pedaco[] = [];
  let solto = "";
  let i = 0;
  const juntar = () => {
    if (solto) saida.push(solto);
    solto = "";
  };
  while (i < texto.length) {
    const ch = texto[i];
    const antes = i > 0 ? texto[i - 1] : "";
    const podeAbrir = !antes || !LETRA.test(antes);

    // ```bloco mono``` (pode ter várias linhas)
    if (texto.startsWith("```", i) && podeAbrir) {
      const fim = texto.indexOf("```", i + 3);
      if (fim > i + 3) {
        juntar();
        saida.push({ tipo: "mono", filhos: [texto.slice(i + 3, fim)] });
        i = fim + 3;
        continue;
      }
    }
    // `mono` numa linha
    if (ch === "`" && podeAbrir) {
      const fim = texto.indexOf("`", i + 1);
      const dentro = fim > i + 1 ? texto.slice(i + 1, fim) : "";
      if (dentro && !dentro.includes("\n") && dentro.trim() === dentro) {
        juntar();
        saida.push({ tipo: "mono", filhos: [dentro] });
        i = fim + 1;
        continue;
      }
    }
    // *negrito* _itálico_ ~riscado~
    if (ch in MARCAS && podeAbrir && texto[i + 1] && !/\s/.test(texto[i + 1])) {
      const fim = procurarFecho(texto, ch, i + 1);
      if (fim !== -1) {
        juntar();
        saida.push({ tipo: MARCAS[ch as keyof typeof MARCAS], filhos: analisarWhatsapp(texto.slice(i + 1, fim)) });
        i = fim + 1;
        continue;
      }
    }
    solto += ch;
    i++;
  }
  juntar();
  return saida;
}

/** Fecho válido: mesmo marcador, na mesma linha, sem espaço antes e sem letra logo depois. */
function procurarFecho(texto: string, marca: string, de: number): number {
  for (let j = de + 1; j < texto.length; j++) {
    const c = texto[j];
    if (c === "\n") return -1;
    if (c === marca && !/\s/.test(texto[j - 1]) && !(texto[j + 1] && LETRA.test(texto[j + 1]))) return j;
  }
  return -1;
}
