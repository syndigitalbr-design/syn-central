import { describe, expect, it } from "vitest";
import { eq, like } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { crmCadencias, crmTarefas } from "@/db/schema";
import { criarContato } from "./crm";
import { registrarInteracao } from "./crm-interacoes";
import { concluirTarefa } from "./crm-hoje";
import {
  colocarNaCadencia,
  leadsEmCadencia,
  lerPassos,
  listarCadencias,
  preencherModelo,
  salvarCadencia,
  textosDasTarefas,
  tirarDaCadencia,
} from "./crm-cadencias";

describe("Operação etapa 6 (Cadências)", () => {
  it("preenche o modelo com os dados do lead", () => {
    const t = preencherModelo("Oi, {{nome}}! A {{empresa}} ({{segmento}}) {{x}}", { empresa: "Alfa", responsavel: "Ana Souza", nicho: "clínicas" });
    expect(t).toBe("Oi, Ana! A Alfa (clínicas) {{x}}");
    expect(preencherModelo("{{nome}}", { empresa: "Beta" })).toBe("Beta");
  });

  it("valida e ordena os passos", () => {
    expect(lerPassos('[{"dia":3,"canal":"ligacao","texto":""},{"dia":0,"canal":"whatsapp","texto":"Oi"}]')).toEqual([
      { dia: 0, canal: "whatsapp", texto: "Oi" },
      { dia: 3, canal: "ligacao", texto: "Ligação" },
    ]);
    expect(() => lerPassos("[]")).toThrow(/pelo menos/);
    expect(() => lerPassos('[{"dia":99,"canal":"whatsapp"}]')).toThrow(/0 a 90/);
    expect(() => lerPassos('[{"dia":1,"canal":"nota"}]')).toThrow(/canal/);
  });

  it("colocar → tarefas na agenda; concluir avança; responder pausa e apaga as futuras", async () => {
    const db = await criarDbTeste();
    await salvarCadencia(db, null, { nome: "Rápida", ativa: true, passos: lerPassos('[{"dia":0,"canal":"whatsapp","texto":"Oi"},{"dia":2,"canal":"ligacao","texto":"Ligar"}]') });
    const [cad] = await db.select().from(crmCadencias).where(eq(crmCadencias.nome, "Rápida"));
    const lead = await criarContato(db, null, { empresa: "Alfa Odonto" });
    expect(await colocarNaCadencia(db, null, [lead], cad.id)).toBe(1);
    expect(await colocarNaCadencia(db, null, [lead], cad.id)).toBe(0); // já estava
    let tarefas = await db.select().from(crmTarefas).where(like(crmTarefas.chave, "cadencia:%"));
    expect(tarefas).toHaveLength(2);
    expect((await listarCadencias(db)).find((c) => c.id === cad.id)?.leadsAtivos).toBe(1);

    const textos = await textosDasTarefas(db, tarefas.map((t) => t.chave));
    expect([...textos.values()].some((t) => t.canal === "whatsapp" && t.texto.includes("Alfa Odonto"))).toBe(true); // usa o modelo de WhatsApp

    const primeira = tarefas.find((t) => t.chave!.endsWith(":0"))!;
    await concluirTarefa(db, null, primeira.id);
    expect((await leadsEmCadencia(db))[0].passoAtual).toBe(1);

    await registrarInteracao(db, null, lead, { tipo: "whatsapp", resultado: "respondeu", proximoPasso: "2030-01-01T09:00" });
    const [v] = await leadsEmCadencia(db);
    expect(v.pausada).toBe(true);
    tarefas = await db.select().from(crmTarefas).where(like(crmTarefas.chave, "cadencia:%"));
    expect(tarefas.map((t) => t.concluida)).toEqual([true]); // a feita fica, a futura sumiu

    await tirarDaCadencia(db, null, v.id);
    expect(await leadsEmCadencia(db)).toHaveLength(0);
  });

  it("cadência desligada não recebe leads", async () => {
    const db = await criarDbTeste();
    await salvarCadencia(db, null, { nome: "Off", ativa: false, passos: lerPassos('[{"dia":0,"canal":"email","texto":""}]') });
    const [cad] = await db.select().from(crmCadencias).where(eq(crmCadencias.nome, "Off"));
    const lead = await criarContato(db, null, { empresa: "Beta" });
    await expect(colocarNaCadencia(db, null, [lead], cad.id)).rejects.toThrow(/desligada/);
  });
});
