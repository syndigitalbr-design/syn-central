import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { crmContatos } from "@/db/schema";
import { criarContato } from "./crm";
import { cadastrarLinhas } from "./crm-hoje";
import { proximoDaSessao, registrarNaSessao } from "./crm-mineracao";

describe("Operação etapa 8 (Mineração)", () => {
  it("cadastro rápido em lote: origem por linha e duplicados de fora", async () => {
    const db = await criarDbTeste();
    await criarContato(db, null, { empresa: "Já Existe", telefone: "(11) 98888-7777" });
    const r = await cadastrarLinhas(
      db,
      null,
      [
        { empresa: "Alfa Odonto", telefone: "11 97777-6666", cidade: "Sorocaba", nicho: "odonto", canal: "google" },
        { empresa: "Repetida", whatsapp: "5511988887777" },
        { empresa: "" , telefone: "1"},
      ],
      "indicacao",
      "crm.minerar",
    );
    expect(r.criados).toBe(1);
    expect(r.duplicados).toEqual(["Repetida"]);
    expect(r.erros[0]).toMatch(/Linha 3/);
    const [a] = await db.select().from(crmContatos).where(eq(crmContatos.empresa, "Alfa Odonto"));
    expect(a.canalOrigem).toBe("google");
  });

  it("sessão: um lead por vez, filtros, e cada resultado tira o lead da fila", async () => {
    const db = await criarDbTeste();
    const a = await criarContato(db, null, { empresa: "Alfa", nicho: "Odontologia", cidade: "Sorocaba" });
    const b = await criarContato(db, null, { empresa: "Beta", nicho: "Estética", cidade: "Sorocaba" });
    const c = await criarContato(db, null, { empresa: "Gama", nicho: "Odontologia", cidade: "Itu" });
    const agora = new Date();

    let s = await proximoDaSessao(db, { nicho: "odonto" }, [], agora);
    expect(s.restantes).toBe(2);
    expect(s.lead?.id).toBe(a);
    expect((await proximoDaSessao(db, { nicho: "odonto" }, [a], agora)).lead?.id).toBe(c); // pular

    await registrarNaSessao(db, null, a, { tipo: "ligacao", resultado: "nao_atendeu" }, agora);
    s = await proximoDaSessao(db, { nicho: "odonto" }, [], agora);
    expect(s.lead?.id).toBe(c);
    expect(s.restantes).toBe(1);

    await expect(registrarNaSessao(db, null, c, { tipo: "whatsapp", resultado: "agendou" }, agora)).rejects.toThrow(/dia e a hora/);
    await registrarNaSessao(db, null, c, { tipo: "whatsapp", resultado: "agendou", quando: "2030-01-10T15:00" }, agora);
    const [lc] = await db.select().from(crmContatos).where(eq(crmContatos.id, c));
    expect(lc.etapa).toBe("reuniao");

    await registrarNaSessao(db, null, b, { tipo: "visita", resultado: "nao_interessado", observacao: "Já tem sistema" }, agora);
    const [lb] = await db.select().from(crmContatos).where(eq(crmContatos.id, b));
    expect(lb.etapa).toBe("perdido");
    expect(lb.motivoPerda).toBe("Sem interesse");
    expect((await proximoDaSessao(db, {}, [], agora)).restantes).toBe(0);
  });
});
