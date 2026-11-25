import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { lancamentos } from "@/db/schema";
import { criarLancamento, editarLancamento } from "./financeiro";

describe("lançamentos: datas do serviço e editar", () => {
  it("guarda começo, expiração e dia do vencimento; editar troca 'todo mês' e o valor", async () => {
    const db = await criarDbTeste();
    const id = await criarLancamento(db, null, {
      tipo: "despesa", categoria: "servidor", descricao: "Hostinger KVM 1", valorReais: "49,90", data: "2026-11-05",
      inicioEm: "2026-01-05", expiraEm: "2027-01-05", diaVencimento: "5",
    });
    let [l] = await db.select().from(lancamentos).where(eq(lancamentos.id, id));
    expect(l).toMatchObject({ inicioEm: "2026-01-05", expiraEm: "2027-01-05", diaVencimento: 5, recorrente: false });

    await editarLancamento(db, null, id, {
      tipo: "despesa", categoria: "servidor", descricao: "Hostinger KVM 1", valorReais: "59,90", data: "2026-11-05",
      recorrente: true, inicioEm: "2026-01-05", expiraEm: "", diaVencimento: "",
    });
    [l] = await db.select().from(lancamentos).where(eq(lancamentos.id, id));
    expect(l).toMatchObject({ valorCentavos: 5990, recorrente: true, expiraEm: null, diaVencimento: null });
  });

  it("recusa expirar antes de começar e dia de vencimento fora de 1–31", async () => {
    const db = await criarDbTeste();
    const base = { tipo: "despesa" as const, categoria: "servidor", descricao: "X serviço", valorReais: "10", data: "2026-11-05" };
    await expect(criarLancamento(db, null, { ...base, inicioEm: "2026-12-01", expiraEm: "2026-11-01" })).rejects.toThrow();
    await expect(criarLancamento(db, null, { ...base, diaVencimento: "32" })).rejects.toThrow();
  });
});
