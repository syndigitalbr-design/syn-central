import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { auditoria, clinicaRegras } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { atendePeloDia, lerDiasIa, limparDiasIa, salvarDiasIa, type DiaIa } from "./horario-ia-dias";
import { avisoForaDoHorarioNoTeste, iaAtendeAgora, salvarHorarioNoTeste } from "./regras";

const HOJE = "2026-12-31";
/** Hora de Brasília → Date. */
const em = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`);
const dia = (data: string, de: string, ate: string): DiaIa => ({ data, modo: "horario", de, ate });

describe("Horário da IA em dias específicos", () => {
  it("confere a lista: tira o que passou, ordena e recusa erros", () => {
    expect(limparDiasIa([dia("2027-01-02", "10:00", "12:00"), dia("2026-12-30", "08:00", "09:00"), dia(HOJE, "08:00", "09:00")], HOJE).map((d) => d.data)).toEqual([HOJE, "2027-01-02"]);
    expect(limparDiasIa([{ data: HOJE, modo: "desligada", de: "08:00", ate: "lixo" }], HOJE)).toEqual([{ data: HOJE, modo: "desligada", de: "", ate: "" }]);
    expect(() => limparDiasIa([dia("", "08:00", "09:00")], HOJE)).toThrow(/Escolha o dia/);
    expect(() => limparDiasIa([dia("2027-02-31", "08:00", "09:00")], HOJE)).toThrow(/Escolha o dia/);
    expect(() => limparDiasIa([dia(HOJE, "18:00", "08:00")], HOJE)).toThrow(/depois/);
    expect(() => limparDiasIa([dia(HOJE, "", "08:00")], HOJE)).toThrow(/preencha/);
    expect(() => limparDiasIa([dia(HOJE, "08:00", "12:00"), dia(HOJE, "11:00", "15:00")], HOJE)).toThrow(/misturam/);
    expect(() => limparDiasIa([dia(HOJE, "08:00", "12:00"), { data: HOJE, modo: "desligada" }], HOJE)).toThrow(/repetido/);
  });

  it("dois horários no mesmo dia, dia todo, desligada e 23:59 até o fim do dia", () => {
    const dois = [dia(HOJE, "08:00", "12:00"), dia(HOJE, "18:00", "23:59")];
    expect(atendePeloDia(dois, em(HOJE, "09:00"))).toBe(true);
    expect(atendePeloDia(dois, em(HOJE, "12:00"))).toBe(false);
    expect(atendePeloDia(dois, em(HOJE, "23:59"))).toBe(true);
    expect(atendePeloDia(dois, em("2027-01-01", "00:00"))).toBeNull();
    expect(atendePeloDia([{ data: HOJE, modo: "dia_todo", de: "", ate: "" }], em(HOJE, "03:00"))).toBe(true);
    expect(atendePeloDia([{ data: HOJE, modo: "desligada", de: "", ate: "" }], em(HOJE, "10:00"))).toBe(false);
  });

  it("vale mais que o horário da semana e que 'responder fora do horário', só naquele dia e naquele cliente", async () => {
    const db = await criarDbTeste();
    const a = await criarClinica(db, null, { nome: "Alfa", nicho: "estetica" });
    const b = await criarClinica(db, null, { nome: "Beta", nicho: "estetica" });
    const semana = { horarios: { qui: [["08:00", "18:00"]], sex: [["08:00", "18:00"]] } as Record<string, [string, string][]>, responderForaHorario: false };
    await salvarDiasIa(db, null, a, [dia(HOJE, "19:00", "22:00")], "cliente", em(HOJE, "07:00"));
    expect(await lerDiasIa(db, a)).toHaveLength(1);
    // 31/12/2026 é quinta
    expect(await iaAtendeAgora(db, a, semana, em(HOJE, "10:00"))).toBe(false);
    expect(await iaAtendeAgora(db, a, semana, em(HOJE, "20:00"))).toBe(true);
    expect(await iaAtendeAgora(db, a, { ...semana, responderForaHorario: true }, em(HOJE, "10:00"))).toBe(false);
    expect(await iaAtendeAgora(db, a, semana, em("2027-01-01", "10:00"))).toBe(true);
    expect(await iaAtendeAgora(db, b, semana, em(HOJE, "10:00"))).toBe(true);
    expect(await iaAtendeAgora(db, b, null, em(HOJE, "10:00"))).toBe(true);
    expect((await db.select().from(auditoria).where(eq(auditoria.acao, "regras.dias-especificos")))[0]).toMatchObject({ alvo: a, sucesso: true });
  });

  it("a conversa de teste segue o dia específico e mostra o horário dele", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Alfa", nicho: "estetica" });
    await db.update(clinicaRegras).set({ horarios: { qui: [["08:00", "18:00"]] } }).where(eq(clinicaRegras.clinicaId, id));
    await salvarHorarioNoTeste(db, null, id, true);
    await salvarDiasIa(db, null, id, [dia(HOJE, "19:00", "22:00")], "cliente", em(HOJE, "07:00"));
    expect(await avisoForaDoHorarioNoTeste(db, id, em(HOJE, "10:00"))).toContain("19:00 às 22:00");
    expect(await avisoForaDoHorarioNoTeste(db, id, em(HOJE, "20:00"))).toBeNull();
  });
});
