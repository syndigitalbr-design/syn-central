import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { admins } from "@/db/schema";
import { criarContato } from "./crm";
import { registrarInteracao } from "./crm-interacoes";
import { filaDeHoje } from "./crm-hoje";
import { excluirMeta, janela, listarMetas, painelMetas, resumoMetas, salvarMeta } from "./crm-metas";

describe("Metas da Operação", () => {
  it("janela do período (Brasília; semana começa na segunda)", () => {
    const agora = new Date("2026-11-25T15:00:00Z"); // quarta
    expect(janela("dia", agora)).toMatchObject({ ini: "2026-11-25", fim: "2026-11-26" });
    expect(janela("semana", agora)).toMatchObject({ ini: "2026-11-23", fim: "2026-11-30" });
    expect(janela("mes", agora)).toMatchObject({ ini: "2026-11-01", fim: "2026-12-01" });
  });

  it("metas da equipe e por pessoa contam sozinhas; salvar de novo troca o número", async () => {
    const db = await criarDbTeste();
    const base = { senhaHash: "x", totpSegredoCifrado: "x" };
    const [b] = await db.insert(admins).values({ ...base, nome: "Breno", email: "b@x.dev" }).returning();
    await salvarMeta(db, null, { pessoaId: null, periodo: "dia", tipo: "ligacoes", alvo: 20 });
    await salvarMeta(db, null, { pessoaId: b.id, periodo: "semana", tipo: "reunioes", alvo: 3 });
    await salvarMeta(db, null, { pessoaId: b.id, periodo: "semana", tipo: "reunioes", alvo: 5 });
    expect((await listarMetas(db)).filter((m) => m.pessoaId === b.id)).toHaveLength(1);
    await expect(salvarMeta(db, null, { pessoaId: null, periodo: "ano", tipo: "ligacoes", alvo: 1 })).rejects.toThrow(/período/);

    const lead = await criarContato(db, b.id, { empresa: "Alfa" });
    await registrarInteracao(db, b.id, lead, { tipo: "ligacao", resultado: "atendeu", proximoPasso: "2030-01-01T09:00" });
    await registrarInteracao(db, b.id, lead, { tipo: "ligacao", resultado: "agendou", proximoPasso: "2030-01-02T09:00" });

    const p = await painelMetas(db);
    // a meta antiga da aba Hoje (30 contatos por dia) já vem como meta da equipe (migração 0029)
    expect(p.equipe.metas.find((m) => m.tipo === "contatos")).toMatchObject({ alvo: 30, feito: 2 });
    expect(p.equipe.metas.find((m) => m.tipo === "ligacoes")).toMatchObject({ alvo: 20, feito: 2 });
    const breno = p.pessoas.find((x) => x.nome === "Breno")!;
    expect(breno.metas[0]).toMatchObject({ tipo: "reunioes", alvo: 5, feito: 1 });
    expect(breno.hoje).toMatchObject({ contatos: 2, ligacoes: 2, atendidas: 2, reunioes: 1 });
    expect(breno.leadsAtivos).toBe(0); // sem responsável definido
    expect(await resumoMetas(db)).toHaveLength(2); // só as da equipe, dia/semana

    // a meta "contatos por dia" da equipe vira a meta da aba Hoje
    await salvarMeta(db, null, { pessoaId: null, periodo: "dia", tipo: "contatos", alvo: 12 });
    expect((await filaDeHoje(db)).meta).toBe(12);

    await excluirMeta(db, null, p.equipe.metas.find((m) => m.tipo === "ligacoes")!.id);
    expect((await painelMetas(db)).equipe.metas.map((m) => m.tipo)).toEqual(["contatos"]);
  });
});

describe("ritmo esperado das metas (04/12/2026)", () => {
  it("dia: pelo horário comercial 9h–18h", async () => {
    const { ritmoMeta } = await import("./crm-metas");
    // quinta 03/12/2026, 16:30 em Brasília → 7,5 de 9 horas
    const agora = new Date("2026-12-03T19:30:00Z");
    expect(ritmoMeta({ periodo: "dia", alvo: 30, feito: 2 }, agora)).toEqual({ esperado: 25, faltam: 28, situacao: "muito_atras" });
    expect(ritmoMeta({ periodo: "dia", alvo: 30, feito: 20 }, agora).situacao).toBe("atras");
    expect(ritmoMeta({ periodo: "dia", alvo: 30, feito: 25 }, agora).situacao).toBe("no_ritmo");
    expect(ritmoMeta({ periodo: "dia", alvo: 30, feito: 31 }, agora)).toMatchObject({ faltam: 0, situacao: "batida" });
    // antes das 9h ninguém está atrasado
    expect(ritmoMeta({ periodo: "dia", alvo: 30, feito: 0 }, new Date("2026-12-03T10:00:00Z"))).toMatchObject({ esperado: 0, situacao: "no_ritmo" });
  });

  it("semana e mês: pelos dias úteis que passaram", async () => {
    const { ritmoMeta } = await import("./crm-metas");
    // quarta 02/12/2026, 18h → seg e ter inteiros + quarta inteira = 3 de 5 dias úteis
    const agora = new Date("2026-12-02T21:00:00Z");
    expect(ritmoMeta({ periodo: "semana", alvo: 10, feito: 6 }, agora)).toMatchObject({ esperado: 6, situacao: "no_ritmo" });
    // dezembro/2026 tem 23 dias úteis; até 02/12 18h passaram 2
    expect(ritmoMeta({ periodo: "mes", alvo: 23, feito: 0 }, agora)).toMatchObject({ esperado: 2, situacao: "muito_atras" });
    expect(ritmoMeta({ periodo: "mes", alvo: 23, feito: 1 }, agora).situacao).toBe("atras");
  });
});
