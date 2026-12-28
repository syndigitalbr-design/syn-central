/**
 * FERRAMENTAS EXCLUSIVAS DE UM CLIENTE (18/12/2026, regra do Matheus: "tudo que for exclusivo de uma
 * empresa a SYN vai ter também"). Cada ferramenta diz quais clientes a têm, pelo nome; o cliente da
 * própria SYN tem todas, para a equipe testar. Para liberar a outro cliente, some o nome dele aqui.
 */
const normal = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`´]/g, "")
    .trim();

const EXCLUSIVAS = {
  /** Reservas de mesa: Rock's Pizza Bar / Rocks Pizzaria. */
  reservas: [/^rocks?\b/],
  /** Tela Cardápio no painel do cliente (28/12/2026). */
  cardapio: [/^rocks?\b/],
} as const;
export type Exclusiva = keyof typeof EXCLUSIVAS;

/** O cliente que é a própria SYN ("SYN", "SYN Group", "Syngroup"). */
export const ehClienteSyn = (nome: string) => /^syn( ?(group|digital|central))?$/.test(normal(nome));

export const temExclusiva = (nome: string, qual: Exclusiva) => ehClienteSyn(nome) || EXCLUSIVAS[qual].some((r) => r.test(normal(nome)));

/** Tem a tela Cardápio e nada de Catálogos (28/12/2026, "será só cardápio"). A SYN tem as duas, para testar. */
export const soCardapio = (nome: string) => !ehClienteSyn(nome) && temExclusiva(nome, "cardapio");
