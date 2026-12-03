import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, googleContas } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { contaAgendaDoCliente } from "./agenda-conta";

let db: Db;
let id: string;
const colarId = (cal: string) => db.update(clinicaIa).set({ agendaCalendario: cal }).where(eq(clinicaIa.clinicaId, id));
const conectar = (status = "conectado", calendario = "primary") =>
  db.insert(googleContas).values({ dono: `clinica:${id}`, email: "barbeiro@gmail.com", refreshTokenCifrado: "x", status, calendario });

beforeEach(async () => {
  db = await criarDbTeste();
  id = await criarClinica(db, null, { nome: "Barbearia", nicho: "estetica" });
});

describe("qual conta Google a IA usa", () => {
  it("sem Google do cliente e sem ID colado → null", async () => {
    expect(await contaAgendaDoCliente(db, id)).toBeNull();
  });

  it("só ID colado → conta da SYN com esse ID", async () => {
    await colarId("  agenda@group.calendar.google.com ");
    expect(await contaAgendaDoCliente(db, id)).toEqual({ dono: "syn", calendario: "agenda@group.calendar.google.com" });
  });

  it("Google do cliente conectado vence o ID colado", async () => {
    await colarId("agenda@group.calendar.google.com");
    await conectar("conectado", "barbearia@group.calendar.google.com");
    expect(await contaAgendaDoCliente(db, id)).toEqual({ dono: `clinica:${id}`, calendario: "barbearia@group.calendar.google.com" });
  });

  it("depois de desconectar volta para o ID colado", async () => {
    await colarId("agenda@group.calendar.google.com");
    await conectar();
    await db.delete(googleContas).where(eq(googleContas.dono, `clinica:${id}`));
    expect(await contaAgendaDoCliente(db, id)).toEqual({ dono: "syn", calendario: "agenda@group.calendar.google.com" });
  });

  it("Google do cliente revogado continua sendo a conta (a leitura falha e a IA não confirma)", async () => {
    await colarId("agenda@group.calendar.google.com");
    await conectar("revogado");
    expect(await contaAgendaDoCliente(db, id)).toEqual({ dono: `clinica:${id}`, calendario: "primary" });
  });
});
