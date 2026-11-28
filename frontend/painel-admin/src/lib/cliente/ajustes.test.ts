import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa } from "@/db/schema";
import { criarClinica } from "@/lib/clinicas";
import { agendaCliente, esperaCliente, followupCliente, ligarIaCliente } from "./ajustes";

let db: Db;
let alfa: string;
const ia = async () => (await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, alfa)))[0];

beforeEach(async () => {
  db = await criarDbTeste();
  alfa = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
});

describe("ajustes do cliente (Configurações)", () => {
  it("ligar a IA sem a SYN ter preparado dá um aviso simples; desligar funciona", async () => {
    await expect(ligarIaCliente(db, alfa, true)).rejects.toThrow(/SYN ainda está preparando/);
    await db.update(clinicaIa).set({ modoResposta: "ia", ligada: true }).where(eq(clinicaIa.clinicaId, alfa));
    await ligarIaCliente(db, alfa, false);
    expect((await ia()).modoResposta).toBe("desligado");
  });

  it("agenda, espera e follow-up (a instrução escrita pela SYN continua)", async () => {
    await db.update(clinicaIa).set({ followupInstrucao: "Seja gentil" }).where(eq(clinicaIa.clinicaId, alfa));
    await agendaCliente(db, alfa, true);
    await esperaCliente(db, alfa, 30);
    await followupCliente(db, alfa, { ligado: true, horas: 6, maximo: 2 });
    expect(await ia()).toMatchObject({ agendaLigada: true, esperaSegundos: 30, followupLigado: true, followupHoras: 6, followupMax: 2, followupInstrucao: "Seja gentil" });
    await expect(esperaCliente(db, alfa, 999)).rejects.toThrow();
    await expect(followupCliente(db, alfa, { ligado: true, horas: 0, maximo: 1 })).rejects.toThrow(/horas/);
  });
});
