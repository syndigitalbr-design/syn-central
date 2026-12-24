import { describe, expect, it } from "vitest";
import { aberturasDoDia, blocoDatasEspeciais, dataLegivel, janelasDeReserva, limparDatas } from "./datas-especiais";
import { conferirReserva, RESERVAS_PADRAO, type ConfigReservas } from "./reservas";
import { horariosLivres } from "./agenda-ia";

const hoje = "2026-12-24";

describe("datas especiais (Rock's: segunda aberta e happy hour extra)", () => {
  it("limpa o que vem da tela: tira datas passadas, inválidas e repetidas, ordena e corrige horas", () => {
    const l = limparDatas(
      [
        { tipo: "evento", data: "2026-12-30", nome: "", das: "16:00", ate: "19:30" },
        { tipo: "abre", data: "2026-12-28", das: "18:30", ate: "23:00", obs: "  fim de ano  " },
        { tipo: "abre", data: "2026-12-28", das: "18:30", ate: "23:00" },
        { tipo: "abre", data: "2026-12-20", das: "18:30", ate: "23:00" },
        { tipo: "abre", data: "28/12/2026" },
        { tipo: "qualquer", data: "2026-12-29", das: "25:00", ate: "lixo" },
      ],
      hoje,
    );
    expect(l).toEqual([
      { tipo: "abre", data: "2026-12-28", nome: "", das: "18:30", ate: "23:00", obs: "fim de ano" },
      { tipo: "abre", data: "2026-12-29", nome: "", das: "", ate: "", obs: "" },
      { tipo: "evento", data: "2026-12-30", nome: "Happy hour", das: "16:00", ate: "19:30", obs: "" },
    ]);
  });

  it("monta o recado da IA só com as datas de hoje em diante, dizendo que o padrão continua", () => {
    const b = blocoDatasEspeciais(
      [
        { tipo: "abre", data: "2026-12-28", nome: "", das: "18:30", ate: "23:00", obs: "" },
        { tipo: "evento", data: "2026-12-29", nome: "Happy hour", das: "16:00", ate: "19:30", obs: "" },
        { tipo: "evento", data: "2026-12-10", nome: "Happy hour", das: "", ate: "", obs: "" },
      ],
      hoje,
    );
    expect(b).toContain("segunda, 28/12/2026: aberto, das 18:30 às 23:00");
    expect(b).toContain("terça, 29/12/2026: Happy hour, das 16:00 às 19:30");
    expect(b).not.toContain("10/12/2026");
    expect(b).toContain("os dias de sempre continuam valendo");
    expect(blocoDatasEspeciais([], hoje)).toBe("");
  });

  it("dia aberto com horário ganha horários livres na agenda, mesmo sendo segunda (que é fechada)", () => {
    const agora = new Date("2026-12-27T15:00:00Z"); // domingo 27/12, 12:00 em Brasília
    const horarios = { ter: [["18:30", "23:00"]] as [string, string][] };
    const base = { ocupados: [], horarios, agora, duracaoMin: 60, dias: 2, antecedenciaMin: 0 };
    const segunda = (l: Date[]) => l.filter((d) => d.toISOString().startsWith("2026-12-28"));
    expect(segunda(horariosLivres(base))).toHaveLength(0);
    const aberturas = aberturasDoDia([{ tipo: "abre", data: "2026-12-28", nome: "", das: "18:30", ate: "23:00", obs: "" }]);
    const livres = segunda(horariosLivres({ ...base, aberturas }));
    expect(livres.length).toBeGreaterThan(0);
    expect(livres[0].toISOString()).toBe("2026-12-28T21:30:00.000Z"); // 18:30 em Brasília
  });

  it("escreve o dia da semana certo", () => {
    expect(dataLegivel("2026-12-28")).toBe("segunda, 28/12/2026");
    expect(dataLegivel("2027-01-01")).toBe("sexta, 01/01/2027");
  });

  it("reserva de mesa: segunda fechada passa a aceitar reserva no dia aberto, só nele", () => {
    const dias = Array.from({ length: 7 }, (_, i) => (i === 1 ? null : { abre: "18:00", fecha: "22:00" }));
    const cfg: ConfigReservas = { ...RESERVAS_PADRAO, ligado: true, antecedenciaMin: 0, dias };
    const agora = new Date("2026-12-24T15:00:00Z");
    const seg28 = new Date("2026-12-28T22:00:00Z"); // 19:00 em Brasília
    expect(conferirReserva(cfg, seg28, 4, 0, agora)).toMatch(/Não aceitamos reserva na segunda/);
    const extras = janelasDeReserva([{ tipo: "abre", data: "2026-12-28", nome: "", das: "18:30", ate: "23:00", obs: "" }], dias);
    expect(conferirReserva({ ...cfg, extras }, seg28, 4, 0, agora)).toBeNull();
    expect(conferirReserva({ ...cfg, extras }, new Date("2027-01-04T22:00:00Z"), 4, 0, agora)).toMatch(/segunda/);
    expect(janelasDeReserva([{ tipo: "abre", data: "2026-12-28", nome: "", das: "", ate: "", obs: "" }], dias)["2026-12-28"]).toEqual({ abre: "18:00", fecha: "22:00" });
  });
});
