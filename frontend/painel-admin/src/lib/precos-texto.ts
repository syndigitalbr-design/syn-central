import { lerReais } from "./dinheiro";

/**
 * PREÇOS (29/12/2026), a parte sem banco, usada também pela tela: os quadros da tela Preços, a leitura do
 * que já está no prompt (só para a tela abrir preenchida) e a troca de preço dentro do texto do cardápio.
 */
export const GRUPOS = {
  rodizio: { titulo: "Rodízio", explica: "Valores, dias, horários e regras de criança.", nome: "Ex.: Rodízio premium", detalhe: "Ex.: por pessoa, com chopp à vontade" },
  extras: { titulo: "Bordas e adicionais", explica: "O que se paga a mais no pedido.", nome: "Ex.: Borda recheada", detalhe: "Ex.: catupiry, cheddar ou Nutella" },
  entrega: { titulo: "Taxa de entrega", explica: "Quanto custa em cada bairro.", nome: "Ex.: Centro", detalhe: "Ex.: Vila América, Tenda" },
  promocoes: { titulo: "Promoções e happy hour", explica: "O que está valendo agora. Acabou? É só tirar da lista.", nome: "Ex.: Chopp com 50% de desconto", detalhe: "Ex.: quinta a sábado, das 16h às 19h30" },
} as const;
export type Grupo = keyof typeof GRUPOS;
export const CHAVES = Object.keys(GRUPOS) as Grupo[];
/** `valor` em centavos; null = sem preço (é uma regra ou informação). */
export type ItemPreco = { nome: string; valor: number | null; detalhe: string };
/** null = este quadro nunca teve nada: valem as instruções. [] = o dono tirou tudo. */
export type Precos = Record<Grupo, ItemPreco[] | null>;

const REAL = /R\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d+(?:,\d{2})?)/;
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const semPonta = (s: string) => s.replace(/^[\s,;:.–—-]+/, "").replace(/[\s.;,]+$/, "");

function itemDaLinha(linha: string, valorE: string): ItemPreco {
  const m = linha.match(REAL);
  const doisPontos = linha.match(/^([^:(]{2,80}):\s*(.+)$/);
  if (doisPontos) {
    const nome = /^valor$/i.test(doisPontos[1].trim()) ? valorE : doisPontos[1].trim();
    // só o preço que abre a frase é o preço do item; no meio dela, faz parte da explicação
    const abre = m && doisPontos[2].startsWith(m[0]);
    return { nome, valor: abre ? Math.round((lerReais(m[1]) ?? 0) * 100) : null, detalhe: semPonta(abre ? doisPontos[2].slice(m[0].length) : doisPontos[2]) };
  }
  const parenteses = linha.match(/^([^(]{2,80})\((.+)\)\.?$/);
  if (parenteses) return { nome: parenteses[1].trim(), valor: null, detalhe: parenteses[2].trim() };
  return { nome: "Regra", valor: null, detalhe: semPonta(linha) };
}

/** O que o prompt publicado já diz sobre cada quadro. Serve só para a tela abrir preenchida. */
export function precosDoPrompt(prompt: string): Precos {
  const r: Precos = { rodizio: null, extras: null, entrega: null, promocoes: null };
  const por = (g: Grupo, i: ItemPreco) => (r[g] ??= []).push(i);
  let secao: Grupo | null = null;
  for (const bruta of prompt.split("\n")) {
    const titulo = bruta.match(/^#+\s*(.+)$/)?.[1].trim();
    if (titulo) {
      secao = /^rod[ií]zio/i.test(titulo) ? "rodizio" : /^(happy hour|promo[cç])/i.test(titulo) ? "promocoes" : null;
      const quando = secao === "promocoes" && titulo.match(/^([^(]+)\((.+)\)$/);
      if (quando) por("promocoes", { nome: quando[1].trim(), valor: null, detalhe: quando[2].trim() });
      continue;
    }
    const linha = bruta.match(/^\s*[-*•]\s+(.+)$/)?.[1].trim();
    if (!linha) continue;
    if (secao) por(secao, itemDaLinha(linha, secao === "rodizio" ? "Rodízio" : "Promoção"));
    else if (/^(borda|adicional)\b/i.test(linha) && REAL.test(linha)) for (const p of linha.split(/(?<=\d)\.\s+(?=[A-ZÀ-Ú])/)) por("extras", itemDaLinha(p, "Adicional"));
    else {
      const taxa = linha.match(/^R\$\s*([\d.,]*\d)\s*:\s*(.+)$/);
      if (taxa) por("entrega", { nome: maiuscula(semPonta(taxa[2])), valor: Math.round((lerReais(taxa[1]) ?? 0) * 100), detalhe: "" });
    }
  }
  return r;
}

// ── cardápio: os preços dentro do texto que a IA leu ──

/** "R$ 84,00", "1.084,00", "R$ 84". Número solto sem centavos nem R$ não conta (pode ser "2 pessoas"). */
const PRECO = /R\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d+(?:,\d{2})?)(?![\d,]\d)|(?<![\d.,])(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(?!\d|\s*(?:%|kg|g|ml|l|cm)\b|%)/gi;

/** Uma linha do cardápio com preço: `partes` tem sempre um pedaço a mais que `valores` (o texto em volta deles). */
export type LinhaPreco = { linha: number; texto: string; secao: string; partes: string[]; valores: string[] };

function separar(texto: string) {
  const partes: string[] = [];
  const valores: string[] = [];
  let fim = 0;
  for (const m of texto.matchAll(PRECO)) {
    const v = m[1] ?? m[2];
    const em = m.index + m[0].length - v.length;
    partes.push(texto.slice(fim, em));
    valores.push(v);
    fim = em + v.length;
  }
  partes.push(texto.slice(fim));
  return { partes, valores };
}

export function acharPrecos(texto: string): LinhaPreco[] {
  let secao = "";
  return texto.split("\n").flatMap((t, linha) => {
    if (/^\s*#/.test(t)) secao = t.replace(/^[#\s]+/, "").replace(/\*\*/g, "").replace(/^p[aá]gina\s+\d+\s*:\s*/i, "").trim();
    const { partes, valores } = separar(t);
    return valores.length ? [{ linha, texto: t, secao, partes, valores }] : [];
  });
}

export type MudancaPreco = { linha: number; texto: string; valores: string[] };

/** Troca só os números. `texto` é a linha como a tela mostrou: se mudou nesse meio-tempo, recusa. */
export function trocarPrecos(cardapio: string, mudancas: MudancaPreco[]): string {
  const linhas = cardapio.split("\n");
  for (const m of mudancas) {
    if (linhas[m.linha] === undefined || linhas[m.linha] !== m.texto) throw new Error("O cardápio mudou enquanto você editava. Atualize a página e tente de novo.");
    const { partes, valores } = separar(m.texto);
    if (valores.length !== m.valores.length) throw new Error("Não consegui ler a tela. Atualize a página e tente de novo.");
    linhas[m.linha] = partes.map((p, i) => (i < valores.length ? p + precoNovo(m.valores[i], valores[i]) : p)).join("");
  }
  return linhas.join("\n");
}

function precoNovo(novo: string, antes: string) {
  if (novo.trim() === antes) return antes;
  const v = lerReais(novo);
  if (v === null || Number.isNaN(v) || v <= 0 || v > 100_000) throw new Error(`Não entendi o preço “${novo}”. Use só números, por exemplo 84 ou 84,00.`);
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
}
