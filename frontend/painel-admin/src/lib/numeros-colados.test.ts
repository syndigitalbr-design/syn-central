import { describe, expect, it } from "vitest";
import { numerosDoTexto } from "./numeros-colados";

describe("colar números na prospecção", () => {
  it("acha números em qualquer formato, põe o 55 e não repete", () => {
    const r = numerosDoTexto("(15) 99100-0380, +55 11 98888-7777\n15991000380; 011 3333-4444 e 123");
    expect(r.map((n) => n.digitos)).toEqual(["5515991000380", "5511988887777", "551133334444"]);
    expect(r[0]).toEqual({ digitos: "5515991000380", bonito: "(15) 99100-0380", link: "https://wa.me/5515991000380" });
    expect(r[2].bonito).toBe("(11) 3333-4444");
  });
  it("texto sem número dá lista vazia", () => {
    expect(numerosDoTexto("nada aqui")).toEqual([]);
  });
});
