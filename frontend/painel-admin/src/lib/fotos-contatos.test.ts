import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaWhatsapp, contatos, conversas, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { atualizarFotosContatos } from "./fotos-contatos";
import type { Evolution } from "./integracoes/evolution";

describe("foto dos contatos em Conversas", () => {
  it("busca a foto de quem falou nos últimos dias; grupos e @lid ficam de fora; não busca de novo antes de 24 h", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await db.update(clinicaWhatsapp).set({ instancia: "syn-bella", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, id));
    for (const tel of ["5511999990000", "123@lid", "120363@g.us"]) {
      const [c] = await db.insert(contatos).values({ clinicaId: id, telefone: tel }).returning();
      const [cv] = await db.insert(conversas).values({ clinicaId: id, contatoId: c.id }).returning();
      await db.insert(mensagens).values({ clinicaId: id, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "oi" });
    }
    const fotoDoContato = vi.fn(async () => "https://pps.whatsapp.net/foto.jpg");
    const evo = { fotoDoContato } as unknown as Evolution;
    const baixar = vi.fn(async () => "data:image/jpeg;base64,AAA");
    expect(await atualizarFotosContatos(db, evo, { baixar })).toBe(1);
    expect(fotoDoContato).toHaveBeenCalledWith("syn-bella", "5511999990000");
    const [maria] = await db.select().from(contatos).where(eq(contatos.telefone, "5511999990000"));
    expect(maria.foto).toBe("data:image/jpeg;base64,AAA");
    expect(await atualizarFotosContatos(db, evo, { baixar })).toBe(0);
    expect(fotoDoContato).toHaveBeenCalledTimes(1);
  });
});
