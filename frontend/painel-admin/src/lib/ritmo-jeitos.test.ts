import { describe, expect, it } from "vitest";
import {
  JEITOS_RITMO,
  jeitoDoRitmo,
  lerRitmo,
  RITMO_PADRAO,
  resumoDoRitmo,
} from "./ritmo-ia";

describe("jeitos prontos do modo humanizado", () => {
  it("reconhece cada jeito pronto e o personalizado", () => {
    expect(jeitoDoRitmo(lerRitmo({}))).toBe("natural");
    expect(jeitoDoRitmo(lerRitmo(JEITOS_RITMO.agil.config))).toBe("agil");
    expect(jeitoDoRitmo(lerRitmo(JEITOS_RITMO.calmo.config))).toBe("calmo");
    expect(jeitoDoRitmo(lerRitmo({ ...RITMO_PADRAO, maxPartes: 7 }))).toBe(
      "personalizado",
    );
  });

  it("os jeitos ficam dentro dos limites e o resumo é em português", () => {
    for (const j of Object.values(JEITOS_RITMO))
      expect(lerRitmo(j.config)).toEqual(j.config);
    expect(resumoDoRitmo(RITMO_PADRAO)[0]).toBe(
      "Espera o contato terminar de escrever: 8 s",
    );
  });
});
