import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { contatos, conversas, mensagens, respostasIa } from "@/db/schema";
import { criarClinica } from "@/lib/clinicas";
import {
  atendimentosPainel,
  canaisCliente,
  clientesPainel,
  configuracaoCliente,
  conversasPainel,
  fichaContato,
  definirForaDoHorario,
  definirPlanoCliente,
  numerosInicio,
  resumoHorarios,
  salvarHorarioCliente,
} from "./painel";

let db: Db;
let alfa: string;
let beta: string;
// meio-dia de hoje em Brasília: "há 30 minutos" é sempre hoje (logo depois da meia-noite estes testes falhavam)
const agora = new Date(`${new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })}T15:00:00Z`);
const minAtras = (m: number) => new Date(agora.getTime() - m * 60_000);

async function conversa(clinicaId: string, nome: string, msgs: { origem: "paciente" | "ia" | "humano"; min: number; texto?: string }[], status: "aberta" | "encerrada" = "aberta") {
  const [c] = await db.insert(contatos).values({ clinicaId, telefone: `55119${Math.floor(Math.random() * 1e8)}`, nome }).returning();
  const [cv] = await db.insert(conversas).values({ clinicaId, contatoId: c.id, status }).returning();
  const ids: string[] = [];
  for (const m of msgs) {
    const [x] = await db
      .insert(mensagens)
      .values({ clinicaId, conversaId: cv.id, direcao: m.origem === "paciente" ? "entrada" : "saida", origem: m.origem, texto: m.texto ?? `${nome} ${m.min}`, whatsappId: `W-${Math.random()}`, criadaEm: minAtras(m.min) })
      .returning();
    ids.push(x.id);
  }
  return { contato: c.id, conversa: cv.id, ids };
}

beforeEach(async () => {
  db = await criarDbTeste();
  alfa = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
  beta = await criarClinica(db, null, { nome: "Beta", nicho: "estetica" });
});

describe("telas do painel do cliente (layout SYN)", () => {
  it("conversas: não lidas, resolvidas, busca, e só as da clínica", async () => {
    await conversa(alfa, "Maria", [
      { origem: "paciente", min: 30 },
      { origem: "ia", min: 29 },
      { origem: "paciente", min: 5, texto: "Olá, gostaria de mais informações" },
    ]);
    await conversa(alfa, "Ana", [{ origem: "paciente", min: 60 }, { origem: "ia", min: 59, texto: "Obrigada!" }], "encerrada");
    await conversa(beta, "João", [{ origem: "paciente", min: 10 }]);

    const todas = await conversasPainel(db, alfa, "todas");
    expect(todas.lista.map((c) => c.nome)).toEqual(["Maria", "Ana"]);
    expect(todas.totais).toEqual({ todas: 2, nao_lidas: 1, resolvidas: 1 });
    expect(todas.lista[0]).toMatchObject({ naoLidas: 1, ultimoTexto: "Olá, gostaria de mais informações", status: "ia" }); // a IA respondeu por último → "Com a IA" (04/12/2026)
    expect(todas.lista[1].status).toBe("resolvida");
    expect((await conversasPainel(db, alfa, "nao_lidas")).lista.map((c) => c.nome)).toEqual(["Maria"]);
    expect((await conversasPainel(db, alfa, "resolvidas")).lista.map((c) => c.nome)).toEqual(["Ana"]);
    expect((await conversasPainel(db, alfa, "todas", "mar")).lista.map((c) => c.nome)).toEqual(["Maria"]);
    expect((await conversasPainel(db, beta, "todas")).lista.map((c) => c.nome)).toEqual(["João"]);
  });

  it("clientes e atendimentos: contagens certas e só da clínica", async () => {
    await conversa(alfa, "Maria", [{ origem: "paciente", min: 30 }, { origem: "ia", min: 29 }, { origem: "humano", min: 20 }]);
    await conversa(beta, "João", [{ origem: "paciente", min: 10 }]);
    const cl = await clientesPainel(db, alfa);
    expect(cl).toHaveLength(1);
    expect(cl[0]).toMatchObject({ nome: "Maria", mensagens: 3 });
    const at = await atendimentosPainel(db, alfa);
    expect(at).toHaveLength(1);
    expect(at[0]).toMatchObject({ recebidas: 1, daIa: 1, daEquipe: 1 });
    expect(await clientesPainel(db, alfa, "joão")).toHaveLength(0);
  });

  it("ficha do contato: conversas e mensagens de cada lado, e nada de outra clínica", async () => {
    const m = await conversa(alfa, "Maria", [{ origem: "paciente", min: 30 }, { origem: "ia", min: 29 }, { origem: "ia", min: 28 }, { origem: "humano", min: 20 }]);
    const j = await conversa(beta, "João", [{ origem: "paciente", min: 10 }]);
    expect(await fichaContato(db, alfa, m.contato)).toMatchObject({ atendimentos: 1, recebidas: 1, daIa: 2, daEquipe: 1 });
    expect(await fichaContato(db, alfa, j.contato)).toBeNull();
  });

  it("início: mensagens de hoje, contatos novos, tempo de resposta da IA e canais", async () => {
    const c = await conversa(alfa, "Maria", [{ origem: "paciente", min: 10 }, { origem: "ia", min: 9 }]);
    await db.insert(respostasIa).values({ mensagemId: c.ids[0], clinicaId: alfa, conversaId: c.conversa, status: "respondida", respostaMensagemId: c.ids[1], criadoEm: minAtras(9) });
    const n = await numerosInicio(db, alfa, agora);
    expect(n.mensagensHoje.valor).toBe(1);
    expect(n.contatosNovos.valor).toBe(1);
    expect(n.tempoResposta.segundos).toBeCloseTo(60, 0);
    expect(n.taxaResposta.valor).toBe(100);
    expect(n.mensagensHoje.serie).toHaveLength(7);
    expect((await canaisCliente(db, alfa))[0]).toMatchObject({ canal: "WhatsApp", pct: 100 });
    expect((await numerosInicio(db, beta, agora)).mensagensHoje.valor).toBe(0);
  });

  it("horário de atendimento e responder fora do horário", async () => {
    await salvarHorarioCliente(db, alfa, { seg: { de: "08:00", ate: "18:00" }, ter: { de: "08:00", ate: "18:00" }, qua: { de: "08:00", ate: "18:00" }, qui: { de: "08:00", ate: "18:00" }, sex: { de: "08:00", ate: "18:00" }, sab: { de: "08:00", ate: "12:00" } });
    const cfg = await configuracaoCliente(db, alfa);
    expect(resumoHorarios(cfg?.horarios)).toEqual([
      { dias: "Seg a Sex", horas: "08:00 - 18:00" },
      { dias: "Sáb", horas: "08:00 - 12:00" },
    ]);
    await expect(salvarHorarioCliente(db, alfa, { seg: { de: "18:00", ate: "08:00" } })).rejects.toThrow(/depois/);
    expect(cfg?.responderForaHorario).toBe(false);
    await definirForaDoHorario(db, alfa, true);
    expect((await configuracaoCliente(db, alfa))?.responderForaHorario).toBe(true);
    expect((await configuracaoCliente(db, beta))?.responderForaHorario ?? false).toBe(false);
  });

  it("plano: o admin define, vazio volta ao padrão, e não mexe na outra clínica", async () => {
    expect((await configuracaoCliente(db, alfa))?.plano ?? null).toBeNull();
    await definirPlanoCliente(db, alfa, "  Professional ");
    expect((await configuracaoCliente(db, alfa))?.plano).toBe("Professional");
    expect((await configuracaoCliente(db, beta))?.plano ?? null).toBeNull();
    await definirPlanoCliente(db, alfa, "");
    expect((await configuracaoCliente(db, alfa))?.plano ?? null).toBeNull();
    await expect(definirPlanoCliente(db, alfa, "x".repeat(41))).rejects.toThrow(/40/);
  });
});
