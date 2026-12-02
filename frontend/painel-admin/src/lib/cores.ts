/**
 * Cores do painel. Ficam no banco e valem para todos (sócios e, no futuro, o painel
 * das clínicas). Quatro cores bastam; o resto (contornos, textos) é calculado.
 */
export type CoresPainel = {
  fundo: string; // fundo da página
  principal: string; // menu e cartões
  destaque: string; // botões e itens ativos
  secundaria: string; // detalhes, gráficos
  // 03/12/2026: mais lugares para mudar (vazio = automático, calculado das cores acima)
  texto?: string;
  menu?: string;
  contorno?: string;
  ok?: string;
  falha?: string;
  atencao?: string;
};

export type CampoCor = { chave: keyof CoresPainel; nome: string; ajuda: string; grupo: "Base" | "Destaques" | "Sinais"; opcional?: boolean };
/** Todos os lugares que dá para mudar na Aparência. */
export const CAMPOS_COR: CampoCor[] = [
  { chave: "fundo", nome: "Fundo", ajuda: "Atrás de tudo", grupo: "Base" },
  { chave: "principal", nome: "Cartões", ajuda: "Caixas e quadros", grupo: "Base" },
  { chave: "menu", nome: "Menu lateral", ajuda: "Automático: igual aos cartões", grupo: "Base", opcional: true },
  { chave: "texto", nome: "Texto", ajuda: "Automático: o que mais contrasta", grupo: "Base", opcional: true },
  { chave: "contorno", nome: "Bordas e sombras", ajuda: "Automático: escurece o fundo", grupo: "Base", opcional: true },
  { chave: "destaque", nome: "Botões e item ativo", ajuda: "A cor da marca", grupo: "Destaques" },
  { chave: "secundaria", nome: "Secundária", ajuda: "Detalhes e gráficos", grupo: "Destaques" },
  { chave: "ok", nome: "Bom (verde)", ajuda: "Lucro, conectado, feito", grupo: "Sinais", opcional: true },
  { chave: "falha", nome: "Ruim (vermelho)", ajuda: "Prejuízo, erro, atrasado", grupo: "Sinais", opcional: true },
  { chave: "atencao", nome: "Atenção (amarelo)", ajuda: "Esperando, quase lá", grupo: "Sinais", opcional: true },
];
/** Verde para o bom e vermelho para o ruim, em qualquer paleta (03/12/2026). */
export const SINAIS_PADRAO = { ok: "#22c55e", falha: "#ef4444", atencao: "#f59e0b" } as const;

export const PALETAS: { id: string; nome: string; cores: CoresPainel }[] = [
  { id: "syn", nome: "SYN (padrão)", cores: { fundo: "#111827", principal: "#211d3a", destaque: "#f5c542", secundaria: "#35d6b0" } },
  { id: "oceano", nome: "Oceano", cores: { fundo: "#0b1724", principal: "#12304a", destaque: "#38bdf8", secundaria: "#34d399" } },
  { id: "floresta", nome: "Floresta", cores: { fundo: "#0f1a14", principal: "#1d3a2b", destaque: "#a3e635", secundaria: "#2dd4bf" } },
  { id: "por-do-sol", nome: "Pôr do sol", cores: { fundo: "#1a1214", principal: "#3a1f2b", destaque: "#fb923c", secundaria: "#f472b6" } },
  { id: "grafite", nome: "Grafite", cores: { fundo: "#121212", principal: "#262626", destaque: "#e5e7eb", secundaria: "#60a5fa" } },
  { id: "uva", nome: "Uva", cores: { fundo: "#160f24", principal: "#2e1a4f", destaque: "#c084fc", secundaria: "#facc15" } },
  // 02/12/2026: mais opções prontas
  { id: "rubi", nome: "Rubi", cores: { fundo: "#170c10", principal: "#36141f", destaque: "#f43f5e", secundaria: "#fbbf24" } },
  { id: "menta", nome: "Menta", cores: { fundo: "#0c1716", principal: "#163532", destaque: "#5eead4", secundaria: "#a78bfa" } },
  { id: "cafe", nome: "Café", cores: { fundo: "#16110d", principal: "#33261c", destaque: "#d6a15c", secundaria: "#86efac" } },
  { id: "noite-azul", nome: "Noite azul", cores: { fundo: "#0a0f1f", principal: "#16204a", destaque: "#818cf8", secundaria: "#22d3ee" } },
  { id: "limao", nome: "Limão", cores: { fundo: "#11140b", principal: "#262e14", destaque: "#d9f99d", secundaria: "#f472b6" } },
  { id: "areia", nome: "Areia", cores: { fundo: "#14120f", principal: "#2d2822", destaque: "#fcd34d", secundaria: "#60a5fa" } },
  // 03/12/2026: claras (o painel não fica mais preso no escuro)
  { id: "claro-syn", nome: "Claro SYN", cores: { fundo: "#eef1f8", principal: "#ffffff", destaque: "#1a5df0", secundaria: "#12a37c", contorno: "#1f2440" } },
  { id: "branco-limpo", nome: "Branco limpo", cores: { fundo: "#f6f7f9", principal: "#ffffff", destaque: "#111827", secundaria: "#2563eb", contorno: "#d1d5db" } },
  { id: "creme", nome: "Creme", cores: { fundo: "#f7f1e6", principal: "#fffaf2", destaque: "#c2410c", secundaria: "#0f766e", contorno: "#3b2f20" } },
  { id: "menta-clara", nome: "Menta clara", cores: { fundo: "#ecf8f3", principal: "#ffffff", destaque: "#0f9d74", secundaria: "#6d4aff", contorno: "#123b2e" } },
];
export const PADRAO = PALETAS[0].cores;


export const HEX = /^#[0-9a-f]{6}$/i;

// ── cálculo das cores derivadas ─────────────────────────────────────────
function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Luminância relativa (0 = preto, 1 = branco), como na regra de contraste WCAG. */
export function luminancia(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Texto escuro ou claro, o que tiver mais contraste com o fundo dado. */
export const textoSobre = (fundo: string) => (contraste(fundo, "#111111") >= contraste(fundo, "#ffffff") ? "#111111" : "#ffffff");

/** Mistura duas cores (0 = só a primeira, 1 = só a segunda). */
export function misturar(a: string, b: string, t: number) {
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** CSS que troca as variáveis de cor do painel. */
export function variaveisDasCores(c: CoresPainel): Record<string, string> {
  const tinta = c.texto ?? textoSobre(c.principal);
  const suave = misturar(tinta, c.principal, 0.35);
  const contorno = c.contorno ?? misturar(c.fundo, "#000000", 0.6);
  const sup2 = misturar(c.principal, tinta, 0.08);
  const linha = misturar(c.principal, tinta, 0.14);
  const linhaForte = misturar(c.principal, tinta, 0.28);
  const vars = {
    "--papel": c.fundo,
    "--superficie": c.principal,
    "--superficie-2": sup2,
    "--tinta": tinta,
    "--tinta-suave": suave,
    "--linha": linha,
    "--linha-forte": linhaForte,
    "--contorno": contorno,
    "--sombra": contorno,
    "--acao": c.destaque,
    "--acao-escura": misturar(c.destaque, "#ffffff", 0.15),
    "--acao-texto": textoSobre(c.destaque),
    "--lateral": c.menu ?? c.principal,
    // texto do menu sempre legível sobre a cor do menu (03/12/2026: paletas claras)
    "--lateral-tinta": textoSobre(c.menu ?? c.principal),
    "--lateral-suave": misturar(textoSobre(c.menu ?? c.principal), c.menu ?? c.principal, 0.2),
    "--lateral-realce": textoSobre(c.menu ?? c.principal) === "#ffffff" ? "rgb(255 255 255 / 0.1)" : "rgb(0 0 0 / 0.06)",
    "--lateral-ativo": textoSobre(c.menu ?? c.principal) === "#ffffff" ? "rgb(255 255 255 / 0.15)" : "rgb(255 255 255 / 0.9)",
    "--secundaria": c.secundaria,
    "--ok": c.ok ?? SINAIS_PADRAO.ok,
    "--falha": c.falha ?? SINAIS_PADRAO.falha,
    "--atencao": c.atencao ?? SINAIS_PADRAO.atencao,
    "--apagado": linhaForte,
    "--serie-1": misturar(c.secundaria, "#000000", 0.2),
    "--grafico-pos": misturar(c.secundaria, "#000000", 0.25),
    "--grafico-barra": misturar(c.destaque, "#000000", 0.2),
  };
  return vars;
}

/**
 * CSS que troca as variáveis de cor do painel. 03/12/2026: a paleta escolhida vale nos DOIS temas
 * (escolha uma paleta clara para um painel claro): antes o tema claro ignorava quase tudo.
 */
export function cssDasCores(c: CoresPainel): string {
  const corpo = Object.entries(variaveisDasCores(c))
    .map(([k, v]) => `${k}:${v}`)
    .join(";");
  return `:root{${corpo}}:root[data-theme="light"]{${corpo}}`;
}
