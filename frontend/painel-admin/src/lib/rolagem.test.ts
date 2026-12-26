import { describe, expect, it } from "vitest";
import { deslizar, rodaDeMouse } from "./rolagem";

describe("rolagem suave", () => {
  const andar = (dt: number, total: number) => {
    let p = 0;
    for (let t = 0; t < total; t += dt) p = deslizar(p, 300, dt);
    return p;
  };
  it("chega exatamente no alvo, sem passar dele", () => {
    let p = 0;
    for (let i = 0; i < 100; i++) {
      const nova = deslizar(p, 300, 13);
      expect(nova).toBeGreaterThanOrEqual(p);
      expect(nova).toBeLessThanOrEqual(300);
      p = nova;
    }
    expect(p).toBe(300);
  });
  it("anda igual em monitores com velocidades diferentes", () => {
    expect(andar(5, 100)).toBeCloseTo(andar(20, 100), 3);
  });
  it("só assume a roda de mouse; touchpad e rolagem para o lado ficam com o navegador", () => {
    expect(rodaDeMouse({ deltaY: 100, deltaX: 0, wheelDeltaY: -120 })).toBe(true);
    expect(rodaDeMouse({ deltaY: -200, deltaX: 0, wheelDeltaY: 240 })).toBe(true);
    expect(rodaDeMouse({ deltaY: 7.5, deltaX: 0, wheelDeltaY: -9 })).toBe(false);
    expect(rodaDeMouse({ deltaY: 100, deltaX: 12, wheelDeltaY: -120 })).toBe(false);
    expect(rodaDeMouse({ deltaY: 3, deltaX: 0 })).toBe(false);
  });
});
