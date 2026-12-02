import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { dataDaReuniao, historicoReunioes, horasEmTexto, mudarDuracaoReuniao, registrarReuniao, totaisDeHoras } from "./reunioes";

describe("reuniões: histórico e horas", () => {
  it("sem hora vale o dia (meio-dia de Brasília); com hora converte para UTC", () => {
    expect(dataDaReuniao("2026-12-03", "")).toEqual({ inicio: new Date("2026-12-03T15:00:00Z"), semHorario: true });
    expect(dataDaReuniao("2026-12-03", "09:30")).toEqual({ inicio: new Date("2026-12-03T12:30:00Z"), semHorario: false });
    expect(() => dataDaReuniao("", "")).toThrow(/dia/);
  });

  it("registra, ajusta a duração e soma as horas", async () => {
    const db = await criarDbTeste();
    const id = await registrarReuniao(db, null, { titulo: "Apresentação", contatoId: null, dia: "2026-11-20", hora: "", duracaoMin: 45 });
    await registrarReuniao(db, null, { titulo: "Alinhamento", contatoId: null, dia: "2026-12-01", hora: "10:00", duracaoMin: 30 });
    await mudarDuracaoReuniao(db, null, id, 90);
    const h = await historicoReunioes(db, new Date("2026-12-03T12:00:00Z"));
    expect(h.map((x) => x.t.titulo)).toEqual(["Alinhamento", "Apresentação"]);
    expect(h[1].t.semHorario).toBe(true);
    const tot = totaisDeHoras(h.map((x) => x.t), new Date("2026-12-03T12:00:00Z"));
    expect(tot).toMatchObject({ mes: 30, mesPassado: 90, total: 120, nMes: 1, n: 2 });
    expect(horasEmTexto(tot.total)).toBe("2h");
    expect(horasEmTexto(90)).toBe("1h30");
    expect(horasEmTexto(45)).toBe("45 min");
  });

  it("recusa duração absurda", async () => {
    const db = await criarDbTeste();
    await expect(registrarReuniao(db, null, { titulo: "X", contatoId: null, dia: "2026-12-01", hora: "", duracaoMin: 0 })).rejects.toThrow(/duração/);
  });
});
