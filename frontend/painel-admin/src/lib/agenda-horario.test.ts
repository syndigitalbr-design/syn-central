import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaRegras } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { horariosDaAgenda, salvarHorarioAgenda } from "./agenda-horario";

describe("horário de atendimento na aba Agenda (03/12/2026)", () => {
  it("com pausa de almoço vira dois intervalos; dia sem marcar fica fechado", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Sorriso", nicho: "odonto" });
    await salvarHorarioAgenda(db, null, id, {
      seg: { de: "08:00", ate: "18:00", pausaDe: "12:00", pausaAte: "13:00" },
      ter: { de: "09:00", ate: "17:00" },
      qua: null,
    });
    expect(await horariosDaAgenda(db, id)).toEqual({ seg: [["08:00", "12:00"], ["13:00", "18:00"]], ter: [["09:00", "17:00"]] });
    // 05/12/2026: agenda é uma coisa, Regras é outra: o horário em que a IA responde não muda
    const [r] = await db.select().from(clinicaRegras).where(eq(clinicaRegras.clinicaId, id));
    expect(r?.horarios ?? {}).toEqual({});
  });

  it("recusa hora estranha, fechar antes de abrir e pausa fora do expediente", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Sorriso", nicho: "odonto" });
    await expect(salvarHorarioAgenda(db, null, id, { seg: { de: "8h", ate: "18:00" } })).rejects.toThrow(/segunda.*08:00/);
    await expect(salvarHorarioAgenda(db, null, id, { seg: { de: "18:00", ate: "08:00" } })).rejects.toThrow(/depois/);
    await expect(salvarHorarioAgenda(db, null, id, { seg: { de: "08:00", ate: "12:00", pausaDe: "13:00", pausaAte: "14:00" } })).rejects.toThrow(/pausa/);
  });
});
