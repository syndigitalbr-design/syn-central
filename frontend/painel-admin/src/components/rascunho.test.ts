import { describe, expect, it } from "vitest";
import { rascunhoVale, type Valores } from "./rascunho";

const servidor: Valores = [["modo", 0, false], ["modo", 1, true], ["uma:tom", 0, true], ["uma:tom", 1, false]];
const marcadoPelaIa: Valores = [["modo", 0, false], ["modo", 1, true], ["uma:tom", 0, false], ["uma:tom", 1, true]];
const agora = Date.parse("2026-12-18T12:00:00Z");

describe("rascunho do formulário (18/12/2026: um sócio salva, o outro via o rascunho velho)", () => {
  it("volta o rascunho quando o que está salvo não mudou", () => {
    expect(rascunhoVale({ em: agora - 1000, campos: marcadoPelaIa, base: JSON.stringify(servidor) }, agora, servidor)).toBe("usar");
  });

  it("NÃO volta quando alguém salvou depois (o salvo agora é outro)", () => {
    const salvoPeloBreno = marcadoPelaIa;
    const rascunhoDoMatheus: Valores = [["modo", 0, true], ["modo", 1, false], ["uma:tom", 0, true], ["uma:tom", 1, false]];
    expect(rascunhoVale({ em: agora - 1000, campos: rascunhoDoMatheus, base: JSON.stringify(servidor) }, agora, salvoPeloBreno)).toBe("velho");
  });

  it("depois de salvar, o rascunho que sobrou não passa por cima", () => {
    expect(rascunhoVale({ em: agora - 1000, campos: marcadoPelaIa, base: JSON.stringify(servidor) }, agora, marcadoPelaIa)).toBe("velho");
  });

  it("rascunho do jeito antigo (sem base) é descartado", () => {
    expect(rascunhoVale({ em: agora - 1000, campos: marcadoPelaIa }, agora, servidor)).toBe("velho");
  });

  it("rascunho igual ao salvo não conta como recuperado", () => {
    expect(rascunhoVale({ em: agora - 1000, campos: servidor, base: JSON.stringify(servidor) }, agora, servidor)).toBe("igual");
  });

  it("rascunho de mais de 7 dias vence", () => {
    expect(rascunhoVale({ em: agora - 8 * 86_400_000, campos: marcadoPelaIa, base: JSON.stringify(servidor) }, agora, servidor)).toBe("vencido");
  });
});
