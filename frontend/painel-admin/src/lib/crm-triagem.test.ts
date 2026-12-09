import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { admins, crmContatos } from "@/db/schema";
import { distribuir, puxarDoMonte, triagem } from "./crm-triagem";

describe("triagem: o monte de leads sem dono (09/12/2026)", () => {
  it("lista o monte, puxa os mais antigos para alguém e devolve", async () => {
    const db = await criarDbTeste();
    const [m] = await db.insert(admins).values({ nome: "Matheus", email: "m@x.com", senhaHash: "x", totpSegredoCifrado: "x" }).returning();
    const base = new Date("2026-12-01T12:00:00Z").getTime();
    const ls = await db
      .insert(crmContatos)
      .values(
        ["A", "B", "C"].map((e, i) => ({ empresa: e, origem: i < 2 ? "Barbearias" : "Estética", criadoEm: new Date(base + i * 60_000) })),
      )
      .returning();
    await db.insert(crmContatos).values({ empresa: "Fechado", etapa: "fechado" });

    let t = await triagem(db);
    expect(t.total).toBe(3);
    expect(t.grupos).toEqual([
      { nome: "Barbearias", n: 2 },
      { nome: "Estética", n: 1 },
    ]);

    expect(await puxarDoMonte(db, null, m.id, 1, { grupo: "Barbearias" })).toBe(1);
    t = await triagem(db);
    expect(t.lista.map((l) => l.empresa)).toEqual(["B", "C"]);
    expect(t.pessoas.find((p) => p.id === m.id)?.leads).toBe(1);

    await distribuir(db, null, [ls[0].id], null);
    expect((await triagem(db)).total).toBe(3);
    await expect(distribuir(db, null, [], m.id)).rejects.toThrow();
  });
});
