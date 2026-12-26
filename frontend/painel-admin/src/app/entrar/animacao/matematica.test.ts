import { describe, expect, it } from "vitest";
import { AJUSTES } from "./ajustes";
import { afundaCom, alturaQueda, descida, espalhar, intervaloQueda, linhaDoCampo, passoMola, pontoDoArco, posicaoVoo, redistribuir } from "./matematica";

const campo = { w: 320, h: 45, r: 12, borda: 2 };

describe("linha elástica", () => {
  it("é reta sem senha e as pontas ficam presas quando afunda", () => {
    const reta = linhaDoCampo(campo, 0);
    const funda = linhaDoCampo(campo, 20);
    expect(Math.max(...reta.map((p) => p.y))).toBeCloseTo(44);
    expect(funda[0]).toEqual(reta[0]);
    expect(funda.at(-1)).toEqual(reta.at(-1));
    expect(Math.max(...funda.map((p) => p.y))).toBeCloseTo(64);
  });

  it("afunda mais no meio, e nunca passa do limite nem encosta no que vem embaixo", () => {
    expect(descida(campo, 160, 20)).toBeCloseTo(20);
    expect(descida(campo, 60, 20)).toBeLessThan(20);
    expect(afundaCom(0, 320, 100)).toBe(0);
    expect(afundaCom(200, 320, 100)).toBeLessThanOrEqual(320 * AJUSTES.digitando.afundaMax);
    expect(afundaCom(200, 320, 16)).toBeLessThanOrEqual(16 - AJUSTES.digitando.folgaBotao);
  });

  it("a mola balança e para no alvo, mesmo com a tela engasgando", () => {
    const m = { pos: 0, vel: 0 };
    let maior = 0;
    for (let i = 0; i < 60; i++) {
      passoMola(m, 10, AJUSTES.digitando.mola, 50);
      maior = Math.max(maior, m.pos);
    }
    expect(maior).toBeGreaterThan(10);
    expect(m.pos).toBeCloseTo(10, 2);
  });

  it("vira um círculo fechado", () => {
    const r = 50;
    const a = pontoDoArco(100, 150, 2 * Math.PI * r, 2 * Math.PI, 0);
    const b = pontoDoArco(100, 150, 2 * Math.PI * r, 2 * Math.PI, 1);
    expect(a.x).toBeCloseTo(b.x);
    expect(a.y).toBeCloseTo(50);
    const fundo = pontoDoArco(100, 150, 2 * Math.PI * r, 2 * Math.PI, 0.5);
    expect(fundo.y).toBeCloseTo(150);
  });

  it("redistribui sem mudar as pontas", () => {
    const l = linhaDoCampo(campo, 10);
    const r = redistribuir(l, 30);
    expect(r).toHaveLength(30);
    expect(r[0].x).toBeCloseTo(l[0].x);
    expect(r[29].x).toBeCloseTo(l.at(-1)!.x);
  });
});

describe("bolinhas", () => {
  it("no máximo 16, espalhadas, com a primeira e a última", () => {
    const l = Array.from({ length: 40 }, (_, i) => i);
    const e = espalhar(l, 16);
    expect(e).toHaveLength(16);
    expect([e[0], e[15]]).toEqual([0, 39]);
    expect(espalhar([1, 2], 16)).toEqual([1, 2]);
  });

  it("no preenchimento, todas pousam dentro do tempo", () => {
    const p = AJUSTES.preenchimento;
    for (const n of [1, 5, 16]) expect(p.inicioSenha + intervaloQueda(n) * (n - 1) + p.queda).toBeLessThanOrEqual(p.fimSenha + 0.01);
    expect(alturaQueda(0)).toBe(1);
    expect(alturaQueda(0.62)).toBeCloseTo(0);
    expect(alturaQueda(0.8)).toBeGreaterThan(0);
    expect(alturaQueda(1)).toBe(0);
  });

  it("arremessada: sobe até o topo, bate no chão, quica pouco e some", () => {
    const v = { x0: 500, y0: 400, lado: 0, topo: 100, chao: 800, espalha: 200 };
    const e = AJUSTES.erro;
    expect(posicaoVoo(v, 0).y).toBeCloseTo(400);
    expect(posicaoVoo(v, e.sobe).y).toBeCloseTo(100);
    expect(posicaoVoo(v, e.sobe + e.cai).y).toBeCloseTo(800);
    const quique = posicaoVoo(v, e.sobe + e.cai + 80);
    expect(quique.y).toBeLessThan(800);
    expect(quique.y).toBeGreaterThan(700);
    expect(posicaoVoo(v, e.sobe + e.cai + e.quique).fim).toBe(true);
    expect(posicaoVoo({ ...v, lado: 1 }, 300).x).toBeGreaterThan(500);
    expect(posicaoVoo({ ...v, lado: -1 }, 300).x).toBeLessThan(500);
  });
});
