import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { contatos, conversas, mensagens, respostasIa } from "@/db/schema";
import { criarClinica } from "@/lib/clinicas";
import { periodoCliente } from "./dados";
import { clinicaWhatsapp } from "@/db/schema";
import { depsFalsas } from "@/lib/orquestracao.falsas";
import { numerosInicio } from "./painel";
import {
  contaNova,
  devolverParaIa,
  estadoConversa,
  linkWhatsapp,
  mostrarBoasVindas,
  travadoSemWhatsapp,
  prepararWhatsappCliente,
  MINUTOS_POR_RESPOSTA,
  pausarIaCliente,
  planilhaRelatorio,
  resolverConversa,
  retornoDoMes,
  salvarSuporteSyn,
  suporteSyn,
} from "./recursos";

let db: Db;
let alfa: string;
let beta: string;
const agora = new Date();
const minAtras = (m: number) => new Date(agora.getTime() - m * 60_000);

async function conversa(clinicaId: string, msgs: ("paciente" | "ia" | "humano")[], transferida = false) {
  const [c] = await db.insert(contatos).values({ clinicaId, telefone: `55119${Math.floor(Math.random() * 1e8)}`, nome: "Maria" }).returning();
  const [cv] = await db.insert(conversas).values({ clinicaId, contatoId: c.id, transferida }).returning();
  const ids: string[] = [];
  for (const [i, origem] of msgs.entries()) {
    const [m] = await db
      .insert(mensagens)
      .values({ clinicaId, conversaId: cv.id, direcao: origem === "paciente" ? "entrada" : "saida", origem, texto: `t${i}`, whatsappId: `W-${Math.random()}`, criadaEm: minAtras(30 - i) })
      .returning();
    ids.push(m.id);
  }
  return { contato: c.id, conversa: cv.id, ids };
}

beforeEach(async () => {
  db = await criarDbTeste();
  alfa = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
  beta = await criarClinica(db, null, { nome: "Beta", nicho: "estetica" });
});

describe("recursos do painel do cliente", () => {
  it("suporte da SYN: guarda o número com DDI, link com mensagem pronta, vazio apaga", async () => {
    expect(await suporteSyn(db)).toBeNull();
    expect(linkWhatsapp(null, "oi")).toBeNull();
    await salvarSuporteSyn(db, null, "(15) 99999-1234");
    expect(await suporteSyn(db)).toBe("5515999991234");
    expect(linkWhatsapp("5515999991234", "Esqueci a senha")).toBe("https://wa.me/5515999991234?text=Esqueci%20a%20senha");
    await expect(salvarSuporteSyn(db, null, "123")).rejects.toThrow(/inválido/);
    await salvarSuporteSyn(db, null, "");
    expect(await suporteSyn(db)).toBeNull();
  });

  it("pausar a IA, devolver e marcar como resolvida (só na clínica do contato)", async () => {
    const x = await conversa(alfa, ["paciente", "ia"]);
    expect((await estadoConversa(db, alfa, x.contato)).pausadaAte).toBeNull();
    await expect(pausarIaCliente(db, beta, x.contato, "Bia")).rejects.toThrow(/não encontrada/);
    await pausarIaCliente(db, alfa, x.contato, "Ana");
    const e = await estadoConversa(db, alfa, x.contato);
    expect(e.pausadaAte!.getTime()).toBeGreaterThan(agora.getTime() + 11 * 3600_000);
    await devolverParaIa(db, alfa, x.contato, "Ana");
    expect((await estadoConversa(db, alfa, x.contato)).pausadaAte).toBeNull();
    await resolverConversa(db, alfa, x.contato, "Ana");
    const [cv] = await db.select().from(conversas).where(and(eq(conversas.id, x.conversa)));
    expect(cv.status).toBe("encerrada");
    expect((await estadoConversa(db, alfa, x.contato)).aberta).toBe(false);
    await expect(pausarIaCliente(db, alfa, x.contato, "Ana")).rejects.toThrow(/terminou/);
  });

  it("seu retorno: respostas da IA, resolvidos sem ninguém da equipe e horas economizadas", async () => {
    const a = await conversa(alfa, ["paciente", "ia", "paciente", "ia"]);
    await conversa(alfa, ["paciente", "ia", "humano"]);
    await conversa(alfa, ["paciente", "ia"], true);
    await conversa(beta, ["paciente", "ia"]);
    await db.insert(respostasIa).values([
      { mensagemId: a.ids[0], clinicaId: alfa, conversaId: a.conversa, status: "respondida", respostaMensagemId: a.ids[1] },
      { mensagemId: a.ids[2], clinicaId: alfa, conversaId: a.conversa, status: "respondida", respostaMensagemId: a.ids[3] },
    ]);
    const r = await retornoDoMes(db, alfa, agora);
    expect(r.respostasIa).toBe(4);
    expect(r.semHumano).toBe(1);
    expect(r.horasEconomizadas).toBe(Math.round(((2 * MINUTOS_POR_RESPOSTA) / 60) * 10) / 10);
    expect((await retornoDoMes(db, beta, agora)).semHumano).toBe(1);
  });

  it("conta nova esconde comparações; variação só com dados suficientes", async () => {
    expect(await contaNova(db, alfa)).toBe(true);
    await conversa(alfa, ["paciente"]);
    expect(await contaNova(db, alfa)).toBe(true);
    expect(await contaNova(db, alfa, new Date(agora.getTime() + 20 * 86_400_000))).toBe(false);
    // 1 contato agora e 0 antes: sem "↑/↓ %"
    expect((await numerosInicio(db, alfa, agora)).contatosNovos.variacao).toBeNull();
  });

  it("planilha do relatório: um dia por linha, total e separador ';'", async () => {
    await conversa(alfa, ["paciente", "ia"]);
    const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    // meio-dia de hoje: "há 30 minutos" caía em ontem quando o teste rodava logo depois da meia-noite
    await db.update(mensagens).set({ criadaEm: new Date(`${hoje}T15:00:00Z`) });
    const csv = await planilhaRelatorio(db, alfa, periodoCliente("hoje", hoje));
    const linhas = csv.replace("﻿", "").trim().split("\r\n");
    expect(linhas[0]).toBe("Dia;Mensagens recebidas;Respostas da IA");
    expect(linhas[1]).toMatch(/^\d{2}\/\d{2}\/\d{4};1;1$/);
    expect(linhas[2]).toBe("Total;1;1");
  });

  it("WhatsApp do cliente: sem instância, o painel monta igual ao admin (instância, webhook, pasta); de novo não duplica", async () => {
    const f = depsFalsas();
    const ler = async () => (await db.select().from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, alfa)))[0];
    expect((await ler())?.instancia ?? null).toBeNull();
    expect(await prepararWhatsappCliente(db, alfa, f.deps)).toBe("pronto");
    const w = await ler();
    expect(w.instancia).toBe("syn-alfa");
    expect(w.webhookOk).toBe(true);
    expect(f.instancias.size).toBe(1);
    expect(await prepararWhatsappCliente(db, alfa, f.deps)).toBe("pronto");
    expect(f.instancias.size).toBe(1);
  });

  it("boas-vindas com QR: só quem nunca conectou, não pulou e não é administrador", () => {
    expect(mostrarBoasVindas({ whatsapp: "sem_instancia", numero: null }, false)).toBe(true);
    expect(mostrarBoasVindas({ whatsapp: "desconectado", numero: null }, false)).toBe(true);
    expect(mostrarBoasVindas({ whatsapp: "desconectado", numero: "5515999990000" }, false)).toBe(false); // já conectou um dia: só o aviso
    expect(mostrarBoasVindas({ whatsapp: "conectado", numero: "5515999990000" }, false)).toBe(false);
    expect(mostrarBoasVindas({ whatsapp: "sem_instancia", numero: null }, true)).toBe(false); // pulou
    expect(mostrarBoasVindas({ whatsapp: "sem_instancia", numero: null }, false, true)).toBe(false); // administrador
  });

  it("quem pulou o QR e nunca conectou fica sem ver conversas e números (o administrador vê)", () => {
    expect(travadoSemWhatsapp({ whatsapp: "sem_instancia", numero: null })).toBe(true);
    expect(travadoSemWhatsapp({ whatsapp: "desconectado", numero: "5515999990000" })).toBe(false); // já conectou um dia
    expect(travadoSemWhatsapp({ whatsapp: "conectado", numero: null })).toBe(false);
    // desconectou pelo painel (o número some): as conversas continuam dele
    expect(travadoSemWhatsapp({ whatsapp: "desconectado", numero: null, jaUsou: true })).toBe(false);
    expect(travadoSemWhatsapp({ whatsapp: "sem_instancia", numero: null }, true)).toBe(false);
  });
});
