import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { crmContatos, crmTarefas } from "@/db/schema";
import { criarContato } from "./crm";
import { registrarInteracao } from "./crm-interacoes";
import { adiarLeads, concluirTarefa, filaDeHoje, followupsAgrupados, importarLeads, lerCsv } from "./crm-hoje";

describe("Operação etapa 4", () => {
  it("Hoje: tarefas atrasadas e de hoje, leads sem próximo passo e a meta do dia", async () => {
    const db = await criarDbTeste();
    const a = await criarContato(db, null, { empresa: "Alfa Odonto" });
    await criarContato(db, null, { empresa: "Beta Estética" }); // sem próximo passo
    const agora = new Date();
    const ontem = new Date(agora.getTime() - 86_400_000 - 3 * 3600_000).toISOString().slice(0, 16);
    await registrarInteracao(db, null, a, { tipo: "ligacao", resultado: "nao_atendeu", proximoPasso: ontem });
    const f = await filaDeHoje(db, agora);
    expect(f.atrasadas.map((t) => t.empresa)).toEqual(["Alfa Odonto"]);
    expect(f.semProximo.map((l) => l.empresa)).toEqual(["Beta Estética"]);
    expect(f.feitosHoje).toBe(1);
    expect(f.meta).toBe(30);
    await concluirTarefa(db, null, f.atrasadas[0].id);
    expect((await filaDeHoje(db, agora)).atrasadas).toHaveLength(0);
  });

  it("Follow-ups: grupos e adiar em lote", async () => {
    const db = await criarDbTeste();
    const a = await criarContato(db, null, { empresa: "Alfa Odonto", proximoFollowup: "2020-01-01T09:00" });
    const b = await criarContato(db, null, { empresa: "Beta Estética" });
    let g = await followupsAgrupados(db);
    expect(g.atrasados.map((l) => l.id)).toEqual([a]);
    expect(g.sem_proximo.map((l) => l.id)).toEqual([b]);
    expect(await adiarLeads(db, null, [a, b], 2)).toBe(2);
    g = await followupsAgrupados(db);
    expect(g.atrasados).toHaveLength(0);
    expect(g.sem_proximo).toHaveLength(0);
    const [la] = await db.select().from(crmContatos).where(eq(crmContatos.id, a));
    expect(la.proximoFollowupEm!.getTime()).toBeGreaterThan(Date.now());
  });

  it("Prospecção: lê CSV com ; ou , e aspas; importa e avisa duplicados", async () => {
    expect(lerCsv('Empresa;Telefone;Cidade\n"Clínica; Sorriso";(15) 99999-1111;Sorocaba')).toEqual([{ empresa: "Clínica; Sorriso", telefone: "(15) 99999-1111", cidade: "Sorocaba" }]);
    const db = await criarDbTeste();
    await criarContato(db, null, { empresa: "Já Existe", telefone: "(15) 98888-2222" });
    const r = await importarLeads(
      db,
      null,
      "empresa,telefone,e-mail,nicho\nNova Clínica,15 97777-3333,a@b.com,odonto\nOutra,(15) 98888-2222,,estetica\n,11 9999-0000,,\nNova Clínica,,,",
      "cold_call",
    );
    expect(r).toMatchObject({ criados: 1, duplicados: ["Outra", "Nova Clínica"] });
    expect(r.erros).toHaveLength(1);
    const [nova] = await db.select().from(crmContatos).where(eq(crmContatos.empresa, "Nova Clínica"));
    expect(nova).toMatchObject({ canalOrigem: "cold_call", etapa: "lead_frio", nicho: "odonto" });
    expect(await db.select().from(crmTarefas)).toHaveLength(0);
  });
});
