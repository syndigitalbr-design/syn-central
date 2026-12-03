import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicaRegras, googleContas } from "@/db/schema";
import { ErroGoogle } from "./integracoes/google";
import { criarClinica } from "./clinicas";
import { AGENDA_FORA, blocoAgendaLivre, blocoAgora, esquecerAgenda, horariosLivres, lerInicio, quandoLegivel } from "./agenda-ia";

// terça, 01/12/2026, 10:00 em Brasília (13:00 UTC)
const AGORA = new Date("2026-12-01T13:00:00Z");
const br = (dia: string, hora: string) => new Date(`2026-12-${dia}T${hora}:00-03:00`);

describe("agenda real: horários livres", () => {
  it("só dentro do horário, depois da antecedência e fora do que está ocupado", () => {
    const livres = horariosLivres({
      agora: AGORA,
      duracaoMin: 60,
      dias: 2,
      horarios: { ter: [["08:00", "12:00"]], qua: [["09:00", "11:00"]] },
      ocupados: [{ inicio: br("02", "09:30"), fim: br("02", "10:00") }],
    });
    // terça: 08 e 09 já passaram, 10 é antes da antecedência de 1 h, sobra 11; quarta: 09 ocupado em parte, sobra 10
    expect(livres.map(quandoLegivel)).toEqual(["ter 01/12 às 11:00", "qua 02/12 às 10:00"]);
  });

  it("sem horário de atendimento cadastrado, usa segunda a sexta das 8h às 18h", () => {
    const livres = horariosLivres({ agora: new Date("2026-12-05T13:00:00Z"), duracaoMin: 120, dias: 3, horarios: {}, ocupados: [] });
    expect(livres.map(quandoLegivel)).toEqual(["seg 07/12 às 08:00", "seg 07/12 às 10:00", "seg 07/12 às 12:00", "seg 07/12 às 14:00", "seg 07/12 às 16:00"]);
  });

  it("data e hora de agora, e a data combinada pela IA", () => {
    expect(blocoAgora(AGORA)).toContain("terça-feira, 01/12/2026, 10:00");
    expect(lerInicio("2026-12-03 09:00")?.toISOString()).toBe("2026-12-03T12:00:00.000Z");
    expect(lerInicio("terça às 9h")).toBeNull();
    expect(lerInicio("2026-02-31 09:00")).toBeNull();
  });
});

describe("agenda real: o que a IA recebe", () => {
  let db: Db;
  let id: string;
  beforeEach(async () => {
    db = await criarDbTeste();
    id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    esquecerAgenda(id);
  });

  it("sem agenda configurada não consulta nada; com ela, manda os livres; com erro, manda não confirmar", async () => {
    const ler = vi.fn(async () => [{ inicio: br("02", "08:00"), fim: br("02", "18:00") }]);
    expect(await blocoAgendaLivre(db, id, AGORA, ler)).toBe("");
    await db.update(clinicaIa).set({ agendaLigada: true, agendaCalendario: "agenda@group.calendar.google.com", agendaDuracaoMin: 60 }).where(eq(clinicaIa.clinicaId, id));
    await db.update(clinicaRegras).set({ horarios: { ter: [["08:00", "12:00"]], qua: [["08:00", "18:00"]] } }).where(eq(clinicaRegras.clinicaId, id));
    const bloco = await blocoAgendaLivre(db, id, AGORA, ler);
    expect(bloco).toContain("terça-feira 01/12 (2026-12-01): 11:00");
    expect(bloco).not.toContain("quarta-feira 02/12"); // dia todo ocupado
    expect(ler).toHaveBeenCalledWith(db, { dono: "syn", calendario: "agenda@group.calendar.google.com" }, AGORA, expect.any(Date));
    esquecerAgenda(id);
    expect(await blocoAgendaLivre(db, id, AGORA, async () => Promise.reject(new Error("fora")))).toBe(AGENDA_FORA);
  });

  it("com o Google do próprio cliente conectado, lê a conta dele", async () => {
    await db.update(clinicaIa).set({ agendaLigada: true }).where(eq(clinicaIa.clinicaId, id));
    await db.insert(googleContas).values({ dono: `clinica:${id}`, email: "b@gmail.com", refreshTokenCifrado: "x" });
    const ler = vi.fn(async () => []);
    await blocoAgendaLivre(db, id, AGORA, ler);
    expect(ler).toHaveBeenCalledWith(db, { dono: `clinica:${id}`, calendario: "primary" }, AGORA, expect.any(Date));
  });

  it("conta revogada → bloco AGENDA_FORA (a IA não confirma horário)", async () => {
    await db.update(clinicaIa).set({ agendaLigada: true }).where(eq(clinicaIa.clinicaId, id));
    await db.insert(googleContas).values({ dono: `clinica:${id}`, email: "b@gmail.com", refreshTokenCifrado: "x", status: "revogado" });
    const ler = async () => Promise.reject(new ErroGoogle("A permissão do Google Agenda foi cancelada. Conecte de novo.", 401));
    expect(await blocoAgendaLivre(db, id, AGORA, ler)).toBe(AGENDA_FORA);
  });
});
