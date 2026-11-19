import { normalizarNumero } from "./regras";

/**
 * Lista de telefones digitada no painel (ex.: "Responder só estes números"): um por linha, ou
 * separados por vírgula/ponto e vírgula. Usa a mesma regra dos "números ignorados" (só dígitos,
 * com 55). O motor também compara sem/com o 9º dígito (o WhatsApp às vezes tira o 9).
 */
export function lerListaNumeros(texto: string): { numeros: string[]; invalidos: string[] } {
  const numeros: string[] = [];
  const invalidos: string[] = [];
  for (const parte of texto.split(/[\n,;]+/)) {
    const bruto = parte.trim();
    if (!bruto) continue;
    const n = normalizarNumero(bruto);
    if (n) {
      if (!numeros.includes(n)) numeros.push(n);
    } else invalidos.push(bruto);
  }
  return { numeros, invalidos };
}
