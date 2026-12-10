import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { clinicas } from "@/db/schema";
import { ehTeste, fimDoTeste, garantirTeste, lerDiasTestePadrao, lerTeste, nomeDoPlano, nomeDoTeste, salvarDiasTestePadrao, salvarTeste, situacaoTeste } from "./teste-gratis";

describe("teste grátis", () => {
  it("termina no último dia, na hora escolhida (Brasília)", () => {
    // segunda 09/12/2026 10:00 em Brasília = 13:00 UTC
    const agora = new Date("2026-12-09T13:00:00Z");
    expect(fimDoTeste(3, "18:00", agora).toISOString()).toBe("2026-12-12T21:00:00.000Z");
    // 23h em Brasília já é o dia seguinte em UTC: continua contando o dia de Brasília
    const noite = new Date("2026-12-10T02:00:00Z"); // 09/12 23:00 em Brasília
    expect(fimDoTeste(1, "08:30", noite).toISOString()).toBe("2026-12-10T11:30:00.000Z");
  });

  it("o nome muda com os dias e o padrão vale para o próximo teste", async () => {
    expect(nomeDoTeste(7)).toBe("SYN TESTE GRÁTIS DE 7 DIAS");
    expect(nomeDoTeste(1)).toBe("SYN TESTE GRÁTIS DE 1 DIA");
    expect(nomeDoPlano("SYN TESTE GRÁTIS", 7)).toBe("SYN TESTE GRÁTIS DE 7 DIAS");
    expect(nomeDoPlano("SYN PRO", 7)).toBe("SYN PRO");
    const db = await criarDbTeste();
    expect(await lerDiasTestePadrao(db)).toBe(3);
    await salvarDiasTestePadrao(db, null, 7);
    await expect(salvarDiasTestePadrao(db, null, 0)).rejects.toThrow(/1 a 365/);
    const [c] = await db.insert(clinicas).values({ nome: "Teste", slug: "teste-dias", nicho: "outro" }).returning();
    await garantirTeste(db, null, c.id);
    expect((await lerTeste(db, c.id))?.dias).toBe(7);
  });

  it("recusa hora ou dias errados", () => {
    expect(() => fimDoTeste(3, "25:00")).toThrow(/hora/);
    expect(() => fimDoTeste(0, "18:00")).toThrow(/dias/);
  });

  it("diz quanto falta", () => {
    const ate = new Date("2026-12-12T21:00:00Z");
    expect(situacaoTeste({ ate }, new Date("2026-12-09T13:00:00Z")).texto).toBe("4 dias restantes");
    expect(situacaoTeste({ ate }, new Date("2026-12-12T19:30:00Z")).texto).toBe("Termina em 2 horas");
    expect(situacaoTeste({ ate }, new Date("2026-12-13T00:00:00Z")).terminou).toBe(true);
  });

  it("reconhece o plano", () => {
    expect(ehTeste("SYN TESTE GRÁTIS")).toBe(true);
    expect(ehTeste("SYN PRO")).toBe(false);
    expect(ehTeste(null)).toBe(false);
  });

  it("salva, lê e não sobrescreve ao escolher o plano de novo", async () => {
    const db = await criarDbTeste();
    const [c] = await db.insert(clinicas).values({ nome: "Clínica T", slug: "clinica-t", nicho: "odonto" }).returning();
    const agora = new Date("2026-12-09T13:00:00Z");
    await garantirTeste(db, null, c.id, agora);
    const t = await lerTeste(db, c.id);
    expect(t?.dias).toBe(3);
    expect(t?.hora).toBe("10:00");
    await salvarTeste(db, null, c.id, 7, "18:00", agora);
    await garantirTeste(db, null, c.id, agora);
    const t2 = await lerTeste(db, c.id);
    expect(t2?.dias).toBe(7);
    expect(t2?.ate.toISOString()).toBe("2026-12-16T21:00:00.000Z");
  });
});
