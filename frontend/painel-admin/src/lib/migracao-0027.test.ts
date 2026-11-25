import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { crmTemplates } from "@/db/schema";

describe("migração 0027", () => {
  it("o modelo de e-mail tem quebras de linha de verdade", async () => {
    const db = await criarDbTeste();
    const [m] = await db.select().from(crmTemplates).where(eq(crmTemplates.nome, "Primeiro e-mail"));
    expect(m.texto).toContain("\n\nA SYN");
    expect(m.texto).not.toContain("\\n");
  });
});
