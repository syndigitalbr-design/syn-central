import { describe, expect, it } from "vitest";
import { ceuDe, lerClima } from "./clima";

const base = { temperature_2m: 33.5, weather_code: 3, is_day: 1, cloud_cover_low: 2, cloud_cover_mid: 13, cloud_cover_high: 80, shortwave_radiation: 1040, direct_radiation: 914 };
const ceu = (x: Partial<typeof base> = {}) => ceuDe(lerClima({ ...base, ...x }));

describe("céu do Início", () => {
  it("véu alto com sol forte não é nublado (Porto Feliz, 26/12/2026 12h45)", () => {
    expect(ceu()).toEqual(["poucas_nuvens", "Parcialmente ensolarado"]);
  });
  it("de noite, a mesma nuvem vira parcialmente nublado", () => {
    expect(ceu({ is_day: 0, shortwave_radiation: 0, direct_radiation: 0 })[1]).toBe("Parcialmente nublado");
  });
  it("nuvem baixa fechada continua nublado", () => {
    expect(ceu({ cloud_cover_low: 95, shortwave_radiation: 250, direct_radiation: 20 })[0]).toBe("nublado");
  });
  it("sem nuvem é céu limpo", () => {
    expect(ceu({ weather_code: 0, cloud_cover_low: 0, cloud_cover_mid: 0, cloud_cover_high: 5 })[0]).toBe("limpo");
  });
  it("chuva, neblina e tempestade seguem o código", () => {
    expect([45, 51, 61, 65, 95].map((c) => ceu({ weather_code: c })[0])).toEqual(["neblina", "garoa", "chuva", "chuva_forte", "tempestade"]);
  });
  it("sem os dados das nuvens, usa o código", () => {
    expect(ceuDe({ temp: 20, codigo: 3, dia: true })[0]).toBe("nublado");
    expect(ceuDe({ temp: 20, codigo: 0, dia: true })[0]).toBe("limpo");
  });
});
