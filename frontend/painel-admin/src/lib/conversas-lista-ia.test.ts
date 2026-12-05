import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaIa, contatos, conversas, mensagens, respostasIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { alternarIaContato, historicoDoContato, listarContatos, porQueSemResposta, type Dono } from "./conversas";

describe("'Números que a IA responde' aparece em Conversas (04/12/2026)", () => {
  it("com a lista preenchida, só os números dela ficam marcados; ligar um põe na lista; esvaziar volta tudo", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    const dono: Dono = { tipo: "clinica", id };
    const [a] = await db.insert(contatos).values({ clinicaId: id, telefone: "5511999990001" }).returning();
    const [b] = await db.insert(contatos).values({ clinicaId: id, telefone: "5511999990002" }).returning();
    for (const c of [a, b]) await db.insert(conversas).values({ clinicaId: id, contatoId: c.id });
    const marcados = async () => Object.fromEntries((await listarContatos(db, dono)).map((c) => [c.telefone, c.iaLigada]));

    expect(await marcados()).toEqual({ "5511999990001": true, "5511999990002": true });
    // número digitado sem o 9 (o WhatsApp às vezes tira): ainda é o mesmo
    await db.update(clinicaIa).set({ numerosIa: ["551199990001"] }).where(eq(clinicaIa.clinicaId, id));
    expect(await marcados()).toEqual({ "5511999990001": true, "5511999990002": false });

    await alternarIaContato(db, null, dono, b.id, true);
    expect(await marcados()).toEqual({ "5511999990001": true, "5511999990002": true });
    const [ia] = await db.select({ n: clinicaIa.numerosIa }).from(clinicaIa).where(eq(clinicaIa.clinicaId, id));
    expect(ia.n).toHaveLength(2);

    await db.update(clinicaIa).set({ numerosIa: [] }).where(eq(clinicaIa.clinicaId, id));
    expect(await marcados()).toEqual({ "5511999990001": true, "5511999990002": true });
  });

  it("mensagem sem resposta mostra o motivo que a IA gravou", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    const [c] = await db.insert(contatos).values({ clinicaId: id, telefone: "5511999990003" }).returning();
    const [cv] = await db.insert(conversas).values({ clinicaId: id, contatoId: c.id }).returning();
    const [m] = await db.insert(mensagens).values({ clinicaId: id, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "oi", whatsappId: "W1" }).returning();
    await db.insert(respostasIa).values({ mensagemId: m.id, clinicaId: id, conversaId: cv.id, status: "pulada", motivo: "fora do horário de atendimento" });
    const [h] = await historicoDoContato(db, { tipo: "clinica", id }, c.id);
    expect(porQueSemResposta(h.iaStatus, h.iaMotivo)).toBe("a IA não respondeu: fora do horário de atendimento");
    expect(porQueSemResposta(null, null)).toMatch(/nem chegou a ver/);
  });
});
