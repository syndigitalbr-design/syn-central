import { describe, expect, it } from "vitest";
import { dataEspecial, fraseDoDia, pascoa } from "./frase-do-dia";

const base = { aniversarios: [], metasHoje: [], fechadosMes: 0, perdidosMes: 0 };
const as15h = (d: string) => new Date(`${d}T18:00:00Z`); // 15h em Brasília

describe("frase do dia no Início", () => {
  it("aniversário vem antes de tudo; depois feriado; depois meta; depois conversão; senão motivação", () => {
    expect(fraseDoDia({ ...base, agora: as15h("2026-12-25"), aniversarios: [{ nome: "Breno Silva", diaMes: "25/12" }] })).toBe("Feliz aniversário, Breno! 🎂");
    expect(fraseDoDia({ ...base, agora: as15h("2026-12-25") })).toContain("Feliz Natal");
    expect(fraseDoDia({ ...base, agora: as15h("2026-12-02"), metasHoje: [{ nome: "Contatos", falta: 4 }] })).toBe("Faltam 4 contatos para a meta de hoje. Dá tempo! 🎯");
    expect(fraseDoDia({ ...base, agora: as15h("2026-12-02"), fechadosMes: 2, perdidosMes: 2 })).toContain("Conversão do mês: 50%");
    expect(fraseDoDia({ ...base, agora: as15h("2026-12-02") }).length).toBeGreaterThan(10);
  });

  it("datas móveis pela Páscoa", () => {
    expect(pascoa(2027).toISOString().slice(0, 10)).toBe("2027-03-28");
    expect(dataEspecial(new Date("2027-02-09T12:00:00Z"))).toContain("Carnaval"); // terça de Carnaval
    expect(dataEspecial(new Date("2027-03-26T12:00:00Z"))).toContain("Sexta-feira Santa");
    expect(dataEspecial(new Date("2027-05-27T12:00:00Z"))).toContain("Corpus Christi");
    expect(dataEspecial(new Date("2027-03-10T12:00:00Z"))).toBeNull();
  });
});
