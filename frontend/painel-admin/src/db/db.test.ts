import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "./teste";
import { clinicas, clinicaRegras } from "./schema";

describe("banco (PGlite com migrações)", () => {
  it("cria cliente e lê de volta", async () => {
    const db = await criarDbTeste();
    const [c] = await db
      .insert(clinicas)
      .values({ nome: "Clínica Sorriso", slug: "clinica-sorriso", nicho: "odonto" })
      .returning();
    const [lida] = await db.select().from(clinicas).where(eq(clinicas.id, c.id));
    expect(lida.nome).toBe("Clínica Sorriso");
    expect(lida.status).toBe("implantacao");
  });

  it("slug duplicado lança erro", async () => {
    const db = await criarDbTeste();
    await db.insert(clinicas).values({ nome: "A", slug: "a", nicho: "odonto" });
    await expect(
      db.insert(clinicas).values({ nome: "A2", slug: "a", nicho: "odonto" }),
    ).rejects.toThrow();
  });

  it("regras têm padrão de pausa humana de 120 min e lista vazia de ignorados", async () => {
    const db = await criarDbTeste();
    const [c] = await db
      .insert(clinicas)
      .values({ nome: "B", slug: "b", nicho: "estetica" })
      .returning();
    const [r] = await db.insert(clinicaRegras).values({ clinicaId: c.id }).returning();
    expect(r.pausaHumanaMinutos).toBe(120);
    expect(r.numerosIgnorados).toEqual([]);
  });
});
