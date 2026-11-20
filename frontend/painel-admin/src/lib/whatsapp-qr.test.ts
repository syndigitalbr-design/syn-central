import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaWhatsapp } from "@/db/schema";
import { criarClinica } from "./clinicas";
import type { Evolution } from "./integracoes/evolution";
import { conferirConexao, pedirQr } from "./whatsapp-qr";

const evo = (estado: "desconectado" | "conectado") =>
  ({
    status: vi.fn(async () => estado),
    qrCode: vi.fn(async () => ({ base64: "data:image/png;base64,AAA", codigo: null })),
    perfil: vi.fn(async () => null),
  }) as unknown as Evolution;

describe("QR Code reaproveitável (sem login)", () => {
  it("devolve o QR quando desconectado e avisa quando já conectou", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    expect(await pedirQr(db, evo("desconectado"), id)).toEqual({ status: "sem_instancia" });
    await db.update(clinicaWhatsapp).set({ instancia: "syn-bella", status: "desconectado" }).where(eq(clinicaWhatsapp.clinicaId, id));
    expect(await pedirQr(db, evo("desconectado"), id)).toEqual({ status: "desconectado", qr: "data:image/png;base64,AAA" });
    expect(await conferirConexao(db, evo("conectado"), id)).toEqual({ status: "conectado" });
  });

  it("erro da Evolution vira mensagem, não quebra", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await db.update(clinicaWhatsapp).set({ instancia: "syn-bella", status: "desconectado" }).where(eq(clinicaWhatsapp.clinicaId, id));
    const quebrada = { status: vi.fn(async () => { throw new Error("Evolution fora do ar"); }) } as unknown as Evolution;
    expect(await pedirQr(db, quebrada, id)).toEqual({ status: "erro", erro: "Evolution fora do ar" });
  });
});
