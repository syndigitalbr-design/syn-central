/**
 * Modelos de IA que aparecem na aba IA (tabela para escolher, em vez de digitar o nome).
 * Todos são Claude, pela API da Anthropic (chave em Configurações → APIs). Preço em dólar por
 * 1 milhão de tokens (tabela da Anthropic, conferida em 03/12/2026). Sem dependências: a tela também usa.
 */
export type ModeloIa = {
  id: string;
  nome: string;
  resumo: string;
  /** US$ por 1 milhão de tokens de entrada (o que a IA lê) e de saída (o que ela escreve). */
  entradaUsd: number;
  saidaUsd: number;
  /** US$ por 1 milhão de tokens lidos do cache (o prompt fixo já guardado: bem mais barato). */
  cacheLeituraUsd: number;
  /** Haiku 5.5: acima de 100 mil tokens lidos num pedido, todos os preços multiplicam por 5. */
  acimaDe100mil?: number;
};

/** O que a Anthropic devolve em `usage` (os campos de cache podem vir vazios). */
export type UsoIa = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

/**
 * Tokens LIDOS num pedido (03/12/2026): o que a IA leu para responder. É o prompt, o comportamento,
 * a base, a agenda, o histórico e a mensagem. Inclui o que veio do cache, que a Anthropic conta
 * à parte (`input_tokens` sozinho mostrava bem menos do que a IA leu de verdade).
 */
export const tokensLidos = (u: UsoIa) =>
  (u.input_tokens ?? 0) +
  (u.cache_creation_input_tokens ?? 0) +
  (u.cache_read_input_tokens ?? 0);
export const tokensEscritos = (u: UsoIa) => u.output_tokens ?? 0;

export const MODELOS_IA: ModeloIa[] = [
  {
    id: "claude-haiku-5-5",
    nome: "Claude Haiku 5.5",
    resumo:
      "O mais rápido e barato. Bom para dúvidas frequentes e atendimento simples.",
    entradaUsd: 0.1,
    saidaUsd: 0.5,
    cacheLeituraUsd: 0.01,
    acimaDe100mil: 5,
  },
  {
    id: "claude-sonnet-5-5",
    nome: "Claude Sonnet 5.5",
    resumo:
      "Equilíbrio entre qualidade e custo. Bom para recepção com agendamento e conversas mais longas.",
    entradaUsd: 2,
    saidaUsd: 10,
    cacheLeituraUsd: 0.1,
  },
  {
    id: "claude-opus-5-5",
    nome: "Claude Opus 5.5",
    resumo:
      "O mais caprichado. Mais caro; para atendimento que exige mais cuidado.",
    entradaUsd: 4,
    saidaUsd: 20,
    cacheLeituraUsd: 0.2,
  },
];

export const modeloDaTabela = (id: string) =>
  MODELOS_IA.find((m) => m.id === id) ?? null;

/**
 * Custo em dólares de um pedido, pelo `usage` completo (03/12/2026): leitura normal, gravação no cache
 * (1,25 vez o preço de leitura), leitura do cache (preço próprio) e escrita.
 */
export function custoDoUso(modelo: string, u: UsoIa): number | null {
  const m = modeloDaTabela(modelo);
  if (!m) return null;
  const mult =
    m.acimaDe100mil && tokensLidos(u) > 100_000 ? m.acimaDe100mil : 1;
  const usd =
    (u.input_tokens ?? 0) * m.entradaUsd +
    (u.cache_creation_input_tokens ?? 0) * m.entradaUsd * 1.25 +
    (u.cache_read_input_tokens ?? 0) * m.cacheLeituraUsd +
    (u.output_tokens ?? 0) * m.saidaUsd;
  return (usd * mult) / 1_000_000;
}

/** Custo em dólares de uma resposta, só por leitura e escrita (estimativas da tela). */
export function custoUsd(
  modelo: string,
  tokensEntrada: number,
  tokensSaida: number,
): number | null {
  const m = modeloDaTabela(modelo);
  if (!m) return null;
  return (tokensEntrada * m.entradaUsd + tokensSaida * m.saidaUsd) / 1_000_000;
}

/** "20", "20,50", "US$ 1.234,56" → centavos de dólar (2050). Vazio = 0 (sem limite). null = inválido. */
export function lerDolares(texto: string): number | null {
  const limpo = texto.replace(/US\$|\$|\s/gi, "");
  if (!limpo) return 0;
  // vírgula = decimal (padrão brasileiro); ponto só como milhar
  const normal = limpo.includes(",")
    ? limpo.replace(/\./g, "").replace(",", ".")
    : limpo;
  if (!/^\d+(\.\d{1,2})?$/.test(normal)) return null;
  return Math.round(Number(normal) * 100);
}

/** 2050 → "20,50"; 2000 → "20"; 0 → "" (campo vazio, sem "0,00" para apagar). */
export const dolaresParaCampo = (centavos: number) =>
  centavos
    ? centavos % 100
      ? (centavos / 100).toFixed(2).replace(".", ",")
      : String(centavos / 100)
    : "";

/** 2050 → "US$ 20,50". */
export const dolares = (centavos: number) =>
  `US$ ${(centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
