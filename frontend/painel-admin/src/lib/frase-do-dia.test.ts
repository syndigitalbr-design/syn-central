import { describe, expect, it } from "vitest";
import { dataEspecial, FRASES, fraseDaVez, fraseDoDia, fraseSabiaDaVez, pascoa } from "./frase-do-dia";
import { FRASES_SABIAS } from "./frases-sabias";

const base = { aniversarios: [], metasHoje: [], fechadosMes: 0, perdidosMes: 0 };
const as15h = (d: string) => new Date(`${d}T18:00:00Z`); // 15h em Brasília

describe("frase do dia no Início", () => {
  it("aniversário vem antes de tudo; depois feriado; senão uma frase aleatória de destaque", () => {
    expect(fraseDoDia({ ...base, agora: as15h("2026-12-25"), aniversarios: [{ nome: "Breno Silva", diaMes: "25/12" }] })).toBe("Feliz aniversário, Breno! 🎂");
    expect(fraseDoDia({ ...base, agora: as15h("2026-12-25") })).toContain("Feliz Natal");
    expect(fraseDoDia({ ...base, agora: as15h("2026-12-02"), sorteio: 0 })).toBe(FRASES[0]);
    expect(FRASES).toContain(fraseDoDia({ ...base, agora: as15h("2026-12-02") }));
  });

  it("datas móveis pela Páscoa", () => {
    expect(pascoa(2027).toISOString().slice(0, 10)).toBe("2027-03-28");
    expect(dataEspecial(new Date("2027-02-09T12:00:00Z"))).toContain("Carnaval"); // terça de Carnaval
    expect(dataEspecial(new Date("2027-03-26T12:00:00Z"))).toContain("Sexta-feira Santa");
    expect(dataEspecial(new Date("2027-05-27T12:00:00Z"))).toContain("Corpus Christi");
    expect(dataEspecial(new Date("2027-03-10T12:00:00Z"))).toBeNull();
  });

  it("mais de 1000 frases, nenhuma repetida, e não repete até passar por todas", () => {
    expect(FRASES.length).toBeGreaterThanOrEqual(1000);
    const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    expect(new Set(FRASES.map(norm)).size).toBe(FRASES.length);
    const inicio = Date.UTC(2026, 11, 3);
    const vistas = new Set<string>();
    for (let i = 0; i < FRASES.length; i++) vistas.add(fraseDaVez(new Date(inicio + i * 30 * 60_000)));
    expect(vistas.size).toBe(FRASES.length);
    // dentro dos mesmos 30 minutos, a frase não muda (a tela atualiza a cada 10 s)
    expect(fraseDaVez(new Date(inicio + 60_000))).toBe(fraseDaVez(new Date(inicio + 20 * 60_000)));
  });

  it("100 frases de filósofos e gênios, todas diferentes, com autor, passando por todas antes de repetir", () => {
    expect(FRASES_SABIAS.length).toBe(100);
    expect(new Set(FRASES_SABIAS.map((f) => f.texto)).size).toBe(100);
    expect(FRASES_SABIAS.every((f) => f.autor.trim().length > 0)).toBe(true);
    const inicio = Date.UTC(2026, 11, 3);
    const vistas = new Set<string>();
    for (let i = 0; i < 100; i++) vistas.add(fraseSabiaDaVez(new Date(inicio + i * 30 * 60_000)).texto);
    expect(vistas.size).toBe(100);
  });
});
