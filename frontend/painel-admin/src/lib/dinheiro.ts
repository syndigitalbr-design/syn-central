/**
 * Valores em reais digitados nos formulários. Vale para a tela (campo que formata
 * sozinho) e para o servidor (que lê o que chegou). Uma regra só nos dois lados.
 */

/** Durante a digitação: só números, vírgula e ponto (letras e outros símbolos somem). */
export function limparDigitacao(texto: string): string {
  return texto.replace(/[^\d.,]/g, "");
}

/**
 * Lê o valor digitado. Vazio → null. Aceita "500", "500,5", "500,00", "1.500,00",
 * "1500.00" e "R$ 1.500,00". Devolve NaN se não der para entender.
 * Regra: se tem vírgula, ela é o decimal (pontos são milhar). Sem vírgula, um ponto
 * seguido de 1 ou 2 números no fim é decimal ("500.5", "500.00"); senão é milhar ("1.500").
 */
export function lerReais(texto: string | null | undefined): number | null {
  const t = (texto ?? "").replace(/R\$|\s/g, "");
  if (!t) return null;
  if (!/^[\d.,]+$/.test(t)) return NaN;
  let normal: string;
  if (t.includes(",")) {
    if (t.indexOf(",") !== t.lastIndexOf(",")) return NaN; // duas vírgulas
    normal = t.replace(/\./g, "").replace(",", ".");
  } else if (/\.\d{1,2}$/.test(t) && t.indexOf(".") === t.lastIndexOf(".")) {
    normal = t;
  } else {
    normal = t.replace(/\./g, "");
  }
  if (normal === "." || normal === "") return NaN;
  const n = Number(normal);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

const FORMATO = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1500 → "1.500,00" (sem "R$": o rótulo do campo já diz). */
export const formatarReais = (valor: number) => FORMATO.format(valor);

/** Centavos guardados no banco → texto do campo. Zero vira campo vazio. */
export const centavosParaCampo = (centavos: number | null | undefined) =>
  centavos ? formatarReais(centavos / 100) : "";

/** Texto do formulário → centavos. Vazio = 0. Lança erro com mensagem clara se for inválido. */
export function reaisParaCentavos(texto: string | null | undefined, maximo = 1_000_000): number {
  const v = lerReais(texto);
  if (v === null) return 0;
  if (Number.isNaN(v) || v < 0) throw new Error("Valor inválido. Use só números, por exemplo 500 ou 500,00.");
  if (v > maximo) throw new Error(`Valor grande demais (máximo ${formatarReais(maximo)}).`);
  return Math.round(v * 100);
}
