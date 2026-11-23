/**
 * Modelos de IA que aparecem na aba IA (tabela para escolher, em vez de digitar o nome).
 * Todos são Claude, pela API da Anthropic (chave em Configurações → APIs). Preço em dólar por
 * 1 milhão de tokens (tabela da Anthropic de nov/2026). Sem dependências: a tela também usa.
 */
export type ModeloIa = {
  id: string;
  nome: string;
  resumo: string;
  /** US$ por 1 milhão de tokens de entrada (o que a IA lê) e de saída (o que ela escreve). */
  entradaUsd: number;
  saidaUsd: number;
};

export const MODELOS_IA: ModeloIa[] = [
  {
    id: "claude-haiku-5-5",
    nome: "Claude Haiku 5.5",
    resumo: "O mais rápido e barato. Bom para dúvidas frequentes e atendimento simples.",
    entradaUsd: 0.1,
    saidaUsd: 0.5,
  },
  {
    id: "claude-sonnet-5-5",
    nome: "Claude Sonnet 5.5",
    resumo: "Equilíbrio entre qualidade e custo. Bom para recepção com agendamento e conversas mais longas.",
    entradaUsd: 2,
    saidaUsd: 10,
  },
  {
    id: "claude-opus-5-5",
    nome: "Claude Opus 5.5",
    resumo: "O mais caprichado. Mais caro; para atendimento que exige mais cuidado.",
    entradaUsd: 4,
    saidaUsd: 20,
  },
];

export const modeloDaTabela = (id: string) => MODELOS_IA.find((m) => m.id === id) ?? null;

/** Custo em dólares de uma resposta, pelos tokens que a API devolveu. */
export function custoUsd(modelo: string, tokensEntrada: number, tokensSaida: number): number | null {
  const m = modeloDaTabela(modelo);
  if (!m) return null;
  return (tokensEntrada * m.entradaUsd + tokensSaida * m.saidaUsd) / 1_000_000;
}

/** "20", "20,50", "US$ 1.234,56" → centavos de dólar (2050). Vazio = 0 (sem limite). null = inválido. */
export function lerDolares(texto: string): number | null {
  const limpo = texto.replace(/US\$|\$|\s/gi, "");
  if (!limpo) return 0;
  // vírgula = decimal (padrão brasileiro); ponto só como milhar
  const normal = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  if (!/^\d+(\.\d{1,2})?$/.test(normal)) return null;
  return Math.round(Number(normal) * 100);
}

/** 2050 → "20,50"; 2000 → "20"; 0 → "" (campo vazio, sem "0,00" para apagar). */
export const dolaresParaCampo = (centavos: number) =>
  centavos ? (centavos % 100 ? (centavos / 100).toFixed(2).replace(".", ",") : String(centavos / 100)) : "";

/** 2050 → "US$ 20,50". */
export const dolares = (centavos: number) =>
  `US$ ${(centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
