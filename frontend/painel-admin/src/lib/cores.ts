/**
 * Cores do painel. Ficam no banco e valem para todos (sócios e, no futuro, o painel
 * das clínicas). Quatro cores bastam; o resto (contornos, textos) é calculado.
 */
export type CoresPainel = {
  fundo: string; // fundo da página
  principal: string; // menu e cartões
  destaque: string; // botões e itens ativos
  secundaria: string; // detalhes, "ok", gráficos
};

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
export function cssDasCores(c: CoresPainel): string {
  const tinta = textoSobre(c.principal);
  const suave = misturar(tinta, c.principal, 0.35);
  const contorno = misturar(c.fundo, "#000000", 0.6);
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
    "--lateral": c.principal,
    "--secundaria": c.secundaria,
    "--ok": c.secundaria,
    "--apagado": linhaForte,
    "--serie-1": misturar(c.secundaria, "#000000", 0.2),
    "--grafico-pos": misturar(c.secundaria, "#000000", 0.25),
    "--grafico-barra": misturar(c.destaque, "#000000", 0.2),
  };
  const corpo = Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(";");
  // no tema claro só valem as cores de marca (destaque, secundária e menu)
  const claro = [
    `--acao:${c.destaque}`,
    `--acao-escura:${misturar(c.destaque, "#ffffff", 0.15)}`,
    `--acao-texto:${textoSobre(c.destaque)}`,
    `--secundaria:${c.secundaria}`,
    // menu lateral claro (24/11/2026): um tom bem clarinho da cor principal, com texto escuro
    `--lateral:${misturar(c.principal, "#ffffff", 0.8)}`,
  ].join(";");
  return `:root{${corpo}}:root[data-theme="light"]{${claro}}`;
}
