import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { crmContatos } from "@/db/schema";
import { criarContato } from "./crm";
import { criarTarefa, dataParaDia, diaParaData, excluirTarefa, lerModoAgenda, moverTarefa, periodoDaVista, salvarModoAgenda, tarefasDoPeriodo } from "./crm-agenda";

describe("Operação etapa 5 (Agenda)", () => {
  it("datas no horário de Brasília", () => {
    expect(diaParaData("2026-11-25")!.toISOString()).toBe("2026-11-25T03:00:00.000Z");
    expect(dataParaDia(new Date("2026-11-26T02:30:00Z"))).toBe("2026-11-25"); // 23h30 em Brasília
    expect(diaParaData("lixo")).toBeNull();
  });

  it("semana vai de segunda a domingo; mês cobre semanas inteiras", () => {
    const s = periodoDaVista("semana", "2026-11-25"); // quarta
    expect(s.dias[0]).toBe("2026-11-23");
    expect(s.dias[6]).toBe("2026-11-29");
    const m = periodoDaVista("mes", "2026-11-25");
    expect(m.dias[0]).toBe("2026-10-26");
    expect(m.dias.at(-1)).toBe("2026-12-06");
    expect(m.dias.length % 7).toBe(0);
    expect(periodoDaVista("dia", "2026-11-25").dias).toEqual(["2026-11-25"]);
  });

  it("criar, listar no período, remarcar (o lead acompanha) e excluir", async () => {
    const db = await criarDbTeste();
    const lead = await criarContato(db, null, { empresa: "Alfa Odonto", proximoFollowup: "2026-11-25T09:00" });
    const [l] = await db.select().from(crmContatos).where(eq(crmContatos.id, lead));
    const id = await criarTarefa(db, null, { tipo: "followup", titulo: " Ligar Alfa ", inicio: l.proximoFollowupEm!, fim: null, contatoId: lead });
    const p = periodoDaVista("semana", "2026-11-25");
    let ts = await tarefasDoPeriodo(db, p.inicio, p.fim);
    expect(ts.map((t) => [t.titulo, t.empresa])).toContainEqual(["Ligar Alfa", "Alfa Odonto"]);

    const novo = new Date("2026-11-27T17:00:00Z");
    await moverTarefa(db, null, id, novo, null);
    const [l2] = await db.select().from(crmContatos).where(eq(crmContatos.id, lead));
    expect(l2.proximoFollowupEm!.toISOString()).toBe(novo.toISOString());

    await expect(criarTarefa(db, null, { tipo: "tarefa", titulo: "", inicio: novo, fim: null })).rejects.toThrow(/título/);
    await expect(criarTarefa(db, null, { tipo: "tarefa", titulo: "x", inicio: novo, fim: new Date(novo.getTime() - 1) })).rejects.toThrow(/depois/);

    await excluirTarefa(db, null, id);
    ts = await tarefasDoPeriodo(db, p.inicio, p.fim);
    expect(ts.find((t) => t.id === id)).toBeUndefined();
  });

  it("modo da agenda: só do painel (padrão) ou integrada ao Google", async () => {
    const db = await criarDbTeste();
    expect(await lerModoAgenda(db)).toBe("painel");
    await salvarModoAgenda(db, null, "google");
    expect(await lerModoAgenda(db)).toBe("google");
    await expect(salvarModoAgenda(db, null, "outro")).rejects.toThrow(/Escolha/);
  });
});
