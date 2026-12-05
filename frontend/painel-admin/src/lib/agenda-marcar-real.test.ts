import { describe, expect, it } from "vitest";
import { horariosLivres, quandoLegivel } from "./agenda-ia";
import { tempoLegivel } from "./agenda-ferramentas";
import { limparConfig } from "./agenda-config";

describe("marcação com o tamanho real (04/12/2026)", () => {
  const agora = new Date("2026-12-04T12:00:00Z");
  const base = { ocupados: [], horarios: { seg: [["08:00", "12:00"]] as [string, string][] }, agora, dias: 7, antecedenciaMin: 60 };
  it("horários redondos: 25 min começa de 30 em 30; 3 h de 3 em 3 h", () => {
    expect(horariosLivres({ ...base, duracaoMin: 25 }).map((d) => quandoLegivel(d).slice(-5)).slice(0, 3)).toEqual(["08:00", "08:30", "09:00"]);
    expect(horariosLivres({ ...base, duracaoMin: 180 }).map((d) => quandoLegivel(d).slice(-5))).toEqual(["08:00"]);
  });
  it("duração legível e convidados da equipe limpos", () => {
    expect(tempoLegivel(25)).toBe("25 min");
    expect(tempoLegivel(180)).toBe("3 h");
    expect(tempoLegivel(90)).toBe("1 h 30 min");
    expect(limparConfig({ convidados: "A@x.com, lixo, b@y.com.br; a@x.com", local: " Rua 1 " })).toMatchObject({ convidados: ["a@x.com", "b@y.com.br"], local: "Rua 1" });
  });
  it("em blocos: 20 min + 40 de intervalo = 8h, 9h…; depois de um compromisso fora da grade, começa logo depois dele", () => {
    const seg = (h: string) => new Date(`2026-12-07T${h}:00-03:00`);
    const b = { ...base, duracaoMin: 20, intervaloMin: 40, dias: 4 };
    const dia7 = (l: Date[]) => l.filter((d) => quandoLegivel(d).includes("07/12")).map((d) => quandoLegivel(d).slice(-5));
    expect(dia7(horariosLivres(b))).toEqual(["08:00", "09:00", "10:00", "11:00"]);
    // compromisso 10:15–10:45: 10h não cabe (encosta), o próximo é 10:45 + 40 = 11:25 → 11:30
    expect(dia7(horariosLivres({ ...b, ocupados: [{ inicio: seg("10:15"), fim: seg("10:45") }] }))).toEqual(["08:00", "09:00", "11:30"]);
  });
});
