import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { contatos, conversas, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { historicoPaginado, quantasVer } from "./conversas";

describe("conversas pesadas abrem aos poucos", () => {
  it("?ver= vira 100, 200, 300… (nunca menos de 100 nem mais de 5000)", () => {
    expect([
      quantasVer(undefined),
      quantasVer("abc"),
      quantasVer("50"),
      quantasVer("200"),
      quantasVer("250"),
      quantasVer("999999"),
    ]).toEqual([100, 100, 100, 200, 300, 5000]);
  });

  it("mostra as mais recentes e avisa quando existem mais antigas", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, {
      nome: "Bella",
      nicho: "estetica",
    });
    const [c] = await db
      .insert(contatos)
      .values({ clinicaId: id, telefone: "5511999990000" })
      .returning();
    const [cv] = await db
      .insert(conversas)
      .values({ clinicaId: id, contatoId: c.id })
      .returning();
    const inicio = Date.UTC(2026, 11, 1);
    await db
      .insert(mensagens)
      .values(
        Array.from({ length: 130 }, (_, i) => ({
          clinicaId: id,
          conversaId: cv.id,
          direcao: "entrada" as const,
          origem: "paciente" as const,
          texto: `m${i}`,
          criadaEm: new Date(inicio + i * 60_000),
        })),
      );
    const dono = { tipo: "clinica" as const, id };
    const primeira = await historicoPaginado(db, dono, c.id);
    expect(primeira.temMais).toBe(true);
    expect(primeira.mensagens).toHaveLength(100);
    expect(primeira.mensagens[0].texto).toBe("m30");
    expect(primeira.mensagens.at(-1)!.texto).toBe("m129");
    const tudo = await historicoPaginado(db, dono, c.id, 200);
    expect(tudo.temMais).toBe(false);
    expect(tudo.mensagens).toHaveLength(130);
  });
});
