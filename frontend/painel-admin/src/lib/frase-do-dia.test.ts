import { describe, expect, it } from "vitest";
import {
  dataEspecial,
  FRASES,
  fraseDaVez,
  fraseDoDia,
  fraseMisturadaDaVez,
  fraseMisturadaPorVez,
  fraseSabiaDaVez,
  pascoa,
  proximaFraseDoInicio,
} from "./frase-do-dia";
import { FRASES_SABIAS } from "./frases-sabias";
import { FRASES_FANTASTICAS } from "./frases-fantasticas";

const base = {
  aniversarios: [],
  metasHoje: [],
  fechadosMes: 0,
  perdidosMes: 0,
};
const as15h = (d: string) => new Date(`${d}T18:00:00Z`); // 15h em Brasília

describe("frase do dia no Início", () => {
  it("aniversário vem antes de tudo; depois feriado; senão uma frase aleatória de destaque", () => {
    expect(
      fraseDoDia({
        ...base,
        agora: as15h("2026-12-25"),
        aniversarios: [{ nome: "Breno Silva", diaMes: "25/12" }],
      }),
    ).toBe("Feliz aniversário, Breno! 🎂");
    expect(fraseDoDia({ ...base, agora: as15h("2026-12-25") })).toContain(
      "Feliz Natal",
    );
    expect(
      fraseDoDia({ ...base, agora: as15h("2026-12-02"), sorteio: 0 }),
    ).toBe(FRASES[0]);
    expect(FRASES).toContain(
      fraseDoDia({ ...base, agora: as15h("2026-12-02") }),
    );
  });

  it("datas móveis pela Páscoa", () => {
    expect(pascoa(2027).toISOString().slice(0, 10)).toBe("2027-03-28");
    expect(dataEspecial(new Date("2027-02-09T12:00:00Z"))).toContain(
      "Carnaval",
    ); // terça de Carnaval
    expect(dataEspecial(new Date("2027-03-26T12:00:00Z"))).toContain(
      "Sexta-feira Santa",
    );
    expect(dataEspecial(new Date("2027-05-27T12:00:00Z"))).toContain(
      "Corpus Christi",
    );
    expect(dataEspecial(new Date("2027-03-10T12:00:00Z"))).toBeNull();
  });

  it("mais de 1000 frases, nenhuma repetida, e não repete até passar por todas", () => {
    expect(FRASES.length).toBeGreaterThanOrEqual(1000);
    const norm = (t: string) =>
      t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    expect(new Set(FRASES.map(norm)).size).toBe(FRASES.length);
    const inicio = Date.UTC(2026, 11, 3);
    const vistas = new Set<string>();
    for (let i = 0; i < FRASES.length; i++)
      vistas.add(fraseDaVez(new Date(inicio + i * 30 * 60_000)));
    expect(vistas.size).toBe(FRASES.length);
    // dentro dos mesmos 30 minutos, a frase não muda (a tela atualiza a cada 10 s)
    expect(fraseDaVez(new Date(inicio + 60_000))).toBe(
      fraseDaVez(new Date(inicio + 20 * 60_000)),
    );
  });

  it("100 frases de filósofos e gênios, todas diferentes, com autor, passando por todas antes de repetir", () => {
    expect(FRASES_SABIAS.length).toBe(100);
    expect(new Set(FRASES_SABIAS.map((f) => f.texto)).size).toBe(100);
    expect(FRASES_SABIAS.every((f) => f.autor.trim().length > 0)).toBe(true);
    const inicio = Date.UTC(2026, 11, 3);
    const vistas = new Set<string>();
    for (let i = 0; i < 100; i++)
      vistas.add(fraseSabiaDaVez(new Date(inicio + i * 30 * 60_000)).texto);
    expect(vistas.size).toBe(100);
  });

  it("o Início mistura: metade fantásticas, a outra metade alternando prospecção e filósofo", () => {
    const tipo = (v: { texto: string; autor?: string }) =>
      v.autor
        ? "filosofo"
        : FRASES_FANTASTICAS.includes(v.texto)
          ? "fantastica"
          : FRASES.includes(v.texto)
            ? "prospeccao"
            : "?";
    const vezes = Array.from({ length: 8 }, (_, i) => fraseMisturadaPorVez(i));
    expect(vezes.map(tipo)).toEqual([
      "fantastica",
      "prospeccao",
      "fantastica",
      "filosofo",
      "fantastica",
      "prospeccao",
      "fantastica",
      "filosofo",
    ]);
    expect(new Set(vezes.map((v) => v.texto)).size).toBe(8);
    // a cada 30 minutos (relógio) também mistura
    expect(fraseMisturadaDaVez(new Date(0)).texto).toBe(vezes[0].texto);
  });

  it("frases fantásticas: muitas (600+), nenhuma repetida, sem repetir as outras listas, e com a do Matheus", () => {
    const norm = (t: string) =>
      t
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, "")
        .trim();
    expect(FRASES_FANTASTICAS.length).toBeGreaterThanOrEqual(600);
    const todas = [
      ...FRASES_FANTASTICAS,
      ...FRASES,
      ...FRASES_SABIAS.map((f) => f.texto),
    ].map(norm);
    expect(new Set(todas).size).toBe(todas.length);
    expect(FRASES_FANTASTICAS).toContain(
      "Disciplina é lembrar do que você quer.",
    );
    // passa por todas as fantásticas antes de repetir
    const vistas = new Set(
      Array.from(
        { length: FRASES_FANTASTICAS.length },
        (_, i) => fraseMisturadaPorVez(i * 2).texto,
      ),
    );
    expect(vistas.size).toBe(FRASES_FANTASTICAS.length);
  });

  it("cada vez que o Início abre vem uma frase nova", () => {
    const vezes = Array.from({ length: 12 }, () => proximaFraseDoInicio());
    expect(new Set(vezes.map((v) => v.texto)).size).toBe(12);
  });
});
