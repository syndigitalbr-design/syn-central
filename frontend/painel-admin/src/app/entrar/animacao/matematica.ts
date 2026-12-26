/** Contas da animação do login: sem tela e sem senha, só números (testadas em matematica.test.ts). */
import { AJUSTES } from "./ajustes";

export type Ponto = { x: number; y: number };
export type Mola = { pos: number; vel: number };
/** Campo de senha: largura, altura, canto arredondado e grossura da borda. */
export type Campo = { w: number; h: number; r: number; borda: number };

export const limitar = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const mistura = (a: number, b: number, p: number) => a + (b - a) * p;
/** Em que ponto (0 a 1) de um trecho de tempo estamos. */
export const trecho = (t: number, ini: number, fim: number) => limitar((t - ini) / (fim - ini));
export const suave = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
export const freia = (p: number) => 1 - (1 - p) ** 3;

/** Mola com peso, em passos pequenos para não "explodir" se a tela engasgar. */
export function passoMola(m: Mola, alvo: number, { rigidez, freio }: { rigidez: number; freio: number }, dtMs: number): void {
  const passos = Math.max(1, Math.ceil(dtMs / 4));
  const dt = dtMs / 1000 / passos;
  for (let i = 0; i < passos; i++) {
    m.vel += (rigidez * (alvo - m.pos) - freio * m.vel) * dt;
    m.pos += m.vel * dt;
  }
}

/** Formato da linha: u vai de -1 (ponta) a 1 (ponta), 0 é o meio. bico: 0 = curva, 1 = V. */
export function formato(u: number, bico = 0): number {
  if (Math.abs(u) >= 1) return 0;
  const e = 0.004;
  const v = (Math.sqrt(1 + e) - Math.sqrt(u * u + e)) / (Math.sqrt(1 + e) - Math.sqrt(e));
  return mistura(1 - u * u, v, bico);
}

/** Quanto a linha (e a bolinha em cima dela) desce na posição x do campo. */
export const descida = (c: Campo, x: number, afunda: number, bico = 0) => afunda * formato((x - c.w / 2) / (c.w / 2 - c.r), bico);

/** A borda de baixo do campo, com os dois cantos, como uma fila de pontos. */
export function linhaDoCampo(c: Campo, afunda: number, bico = 0): Ponto[] {
  const m = c.borda / 2;
  const raio = c.r - m;
  const base = c.h - m;
  const pts: Ponto[] = [];
  for (let i = 0; i <= 6; i++) {
    const a = (Math.PI / 2) * (i / 6);
    pts.push({ x: c.r - raio * Math.cos(a), y: c.h - c.r + raio * Math.sin(a) });
  }
  const n = 48;
  for (let i = 1; i < n; i++) {
    const x = mistura(c.r, c.w - c.r, i / n);
    pts.push({ x, y: base + descida(c, x, afunda, bico) });
  }
  for (let i = 6; i >= 0; i--) {
    const a = (Math.PI / 2) * (i / 6);
    pts.push({ x: c.w - c.r + raio * Math.cos(a), y: c.h - c.r + raio * Math.sin(a) });
  }
  return pts;
}

/** A mesma linha com n pontos igualmente espaçados (para virar outra forma ponto a ponto). */
export function redistribuir(pts: Ponto[], n: number): Ponto[] {
  const dist = [0];
  for (let i = 1; i < pts.length; i++) dist.push(dist[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = dist[dist.length - 1];
  const saida: Ponto[] = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const d = n === 1 ? 0 : (total * i) / (n - 1);
    while (j < pts.length - 1 && dist[j] < d) j++;
    const p = limitar((d - dist[j - 1]) / (dist[j] - dist[j - 1] || 1));
    saida.push({ x: mistura(pts[j - 1].x, pts[j].x, p), y: mistura(pts[j - 1].y, pts[j].y, p) });
  }
  return saida;
}

/**
 * Ponto de um arco pendurado: q de 0 (ponta esquerda) a 1 (ponta direita). Com angulo perto de 0 é
 * uma linha reta; com 2π é um círculo fechado em cima. `dentro` afasta o ponto para o lado de dentro.
 */
export function pontoDoArco(cx: number, fundo: number, comprimento: number, angulo: number, q: number, dentro = 0): Ponto {
  const a = Math.max(angulo, 0.001);
  const R = comprimento / a;
  const f = (q - 0.5) * a;
  return { x: cx + (R - dentro) * Math.sin(f), y: fundo - R + (R - dentro) * Math.cos(f) };
}

export const vertices = (cx: number, cy: number, r: number): Ponto[] => [
  { x: cx - 0.4 * r, y: cy + 0.04 * r },
  { x: cx - 0.11 * r, y: cy + 0.32 * r },
  { x: cx + 0.43 * r, y: cy - 0.3 * r },
];

export const caminho = (pts: Ponto[]) => pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("");

/** Afundamento da linha para n caracteres: cresce rápido no começo e para no máximo. */
export function afundaCom(n: number, largura: number, espacoAbaixo: number): number {
  const d = AJUSTES.digitando;
  const max = Math.max(0, Math.min(largura * d.afundaMax, espacoAbaixo - d.folgaBotao));
  return n <= 0 ? 0 : max * (1 - Math.exp(-n / d.peso));
}

/** Escolhe no máximo `max` itens, espalhados por igual. */
export function espalhar<T>(lista: T[], max: number): T[] {
  if (lista.length <= max) return lista;
  return Array.from({ length: max }, (_, i) => lista[Math.round((i * (lista.length - 1)) / (max - 1))]);
}

/** Intervalo entre uma bolinha e outra no preenchimento, para todas caberem no tempo. */
export function intervaloQueda(n: number): number {
  const p = AJUSTES.preenchimento;
  const janela = p.fimSenha - p.inicioSenha - p.queda;
  return n <= 1 ? 0 : Math.min(p.entreBolinhas, janela / (n - 1));
}

/** Altura (0 = na linha, 1 = lá em cima) da bolinha que cai, com um quique. p de 0 a 1. */
export function alturaQueda(p: number): number {
  if (p <= 0) return 1;
  if (p >= 1) return 0;
  const pouso = 0.62;
  if (p < pouso) return 1 - (p / pouso) ** 2;
  const q = (p - pouso) / (1 - pouso);
  return 0.18 * 4 * q * (1 - q);
}

export type Voo = { x0: number; y0: number; lado: number; topo: number; chao: number; espalha: number };

/** Bolinha arremessada no tempo t (ms depois do lançamento): sobe, cai com gravidade, quica e some. */
export function posicaoVoo(v: Voo, t: number): { x: number; y: number; escala: number; opacidade: number; fim: boolean } {
  const e = AJUSTES.erro;
  const topo = v.topo + e.curvaDoArco * v.lado * v.lado;
  const total = e.sobe + e.cai;
  const x = v.x0 + v.lado * v.espalha * (t / total);
  const escala = mistura(1, e.cresce, freia(limitar(t / e.sobe)));
  if (t <= e.sobe) return { x, y: mistura(v.y0, topo, 1 - (1 - t / e.sobe) ** 2), escala, opacidade: 1, fim: false };
  // a mesma gravidade para todas: quem parte de mais baixo chega antes
  const g = (2 * (v.chao - v.topo)) / e.cai ** 2;
  const batida = Math.sqrt((2 * Math.max(1, v.chao - topo)) / g);
  const q = t - e.sobe;
  if (q <= batida) return { x, y: topo + (g * q * q) / 2, escala, opacidade: 1, fim: false };
  const s = q - batida;
  const v0 = g * batida * e.forcaQuique;
  return { x, y: Math.min(v.chao, v.chao - v0 * s + (g * s * s) / 2), escala, opacidade: 1 - limitar(s / e.quique), fim: s >= e.quique };
}
