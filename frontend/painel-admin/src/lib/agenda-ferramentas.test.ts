import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, contatos, conversas, eventos, googleContas } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { AVISO_CONFIRMOU_SEM_MARCAR, BLOCO_AGENDA_FERRAMENTAS, confirmouSemMarcar, ferramentasDaAgenda } from "./agenda-ferramentas";
import { montarSistema } from "./ia-contexto";
import { conversarIa, montarPedidoIa, type ClienteIa } from "./simulador";

// segunda, 07/12/2026, 09:00 em Brasília
const AGORA = new Date("2026-12-07T12:00:00Z");
// terça 08/12 10:00 em Brasília
const TERCA_10 = new Date("2026-12-08T13:00:00Z");

let db: Db;
let cli: string;
let contato: string;
let conversa: string;

function fakes(ocupados: { inicio: Date; fim: Date }[] = []) {
  const criar = vi.fn(async (_db: Db, _c: unknown, _e: { titulo: string; inicio: Date; fim: Date; descricao: string; convidados?: string[] }) => "g-ev-1");
  const ler = vi.fn(async () => ocupados);
  return { criar, ler };
}
const ferramentas = async (f: ReturnType<typeof fakes>, simulacao = false) =>
  (await ferramentasDaAgenda(db, cli, { contatoId: contato, conversaId: conversa, nome: "Maria", telefone: "5511999990000", agora: AGORA, criar: f.criar, ler: f.ler, simulacao }))!;

beforeEach(async () => {
  db = await criarDbTeste();
  cli = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
  await db.update(clinicaIa).set({ agendaLigada: true, agendaDuracaoMin: 60 }).where(eq(clinicaIa.clinicaId, cli));
  await db.insert(googleContas).values({ dono: `clinica:${cli}`, email: "bella@gmail.com", refreshTokenCifrado: "x" });
  const [ct] = await db.insert(contatos).values({ clinicaId: cli, telefone: "5511999990000", nome: "Maria" }).returning();
  contato = ct.id;
  const [cv] = await db.insert(conversas).values({ clinicaId: cli, contatoId: contato }).returning();
  conversa = cv.id;
});

describe("ferramentas da agenda (a IA marca de verdade)", () => {
  it("sem Google conectado ou com a agenda desligada: sem ferramentas", async () => {
    await db.delete(googleContas);
    expect(await ferramentasDaAgenda(db, cli, { contatoId: contato, conversaId: conversa, nome: "M", telefone: "1", agora: AGORA })).toBeNull();
  });

  it("marcar_horario: cria no Google com nome, serviço e o e-mail como convidado, e só então diz MARCADO", async () => {
    const f = fakes();
    const r = await (await ferramentas(f)).executar("marcar_horario", { inicio: "2026-12-08 10:00", servico: "Limpeza", nome: "Maria Souza", email: "Maria@Email.com" });
    expect(r).toMatchObject({ ok: true, acao: "marcou" });
    expect(r.texto).toMatch(/^MARCADO de verdade/);
    const e = f.criar.mock.calls[0][2];
    expect(e).toMatchObject({ titulo: "Limpeza — Maria Souza", inicio: TERCA_10, convidados: ["maria@email.com"] });
    expect(e.fim.getTime() - e.inicio.getTime()).toBe(60 * 60_000);
    expect(e.descricao).toContain("Telefone: 5511999990000");
    expect(await db.select().from(eventos)).toMatchObject([{ tipo: "agendamento", dados: { googleEvento: "g-ev-1", servico: "Limpeza", origem: "ia", email: "maria@email.com" } }]);
    const [ct] = await db.select().from(contatos).where(eq(contatos.id, contato));
    expect(ct).toMatchObject({ nome: "Maria Souza", email: "maria@email.com" });
  });

  it("horário ocupado, fora do expediente ou e-mail errado: ERRO e nada é criado", async () => {
    const f = fakes([{ inicio: TERCA_10, fim: new Date(TERCA_10.getTime() + 3600_000) }]);
    const t = await ferramentas(f);
    const ocupado = await t.executar("marcar_horario", { inicio: "2026-12-08 10:00", servico: "Limpeza", nome: "Maria" });
    expect(ocupado).toMatchObject({ ok: false });
    expect(ocupado.texto).toMatch(/não está livre[\s\S]*Livres nesse dia: .*11:00/);
    expect((await t.executar("marcar_horario", { inicio: "2026-12-08 22:00", servico: "Limpeza", nome: "Maria" })).ok).toBe(false);
    expect((await t.executar("marcar_horario", { inicio: "2026-12-08 11:00", servico: "Limpeza", nome: "Maria", email: "maria@" })).texto).toMatch(/e-mail/);
    expect((await t.executar("marcar_horario", { inicio: "amanhã 10h", servico: "Limpeza", nome: "Maria" })).texto).toMatch(/AAAA-MM-DD/);
    expect(f.criar).not.toHaveBeenCalled();
    expect(await db.select().from(eventos)).toEqual([]);
  });

  it("Google falhou ao criar: ERRO (a IA não pode dizer que marcou)", async () => {
    const f = fakes();
    f.criar.mockRejectedValueOnce(new Error("403"));
    const r = await (await ferramentas(f)).executar("marcar_horario", { inicio: "2026-12-08 10:00", servico: "Limpeza", nome: "Maria" });
    expect(r.ok).toBe(false);
    expect(r.texto).toMatch(/Nada foi feito/);
  });

  it("simulação: marca DE VERDADE no Google com [TESTE] no título, sem registro nem CRM", async () => {
    const f = fakes();
    const r = await (await ferramentas(f, true)).executar("marcar_horario", { inicio: "2026-12-08 10:00", servico: "Limpeza", nome: "Maria" });
    expect(r).toMatchObject({ ok: true, acao: "marcou" });
    expect(f.criar.mock.calls.length).toBe(1);
    expect(f.criar.mock.calls[0][2].titulo).toBe("[TESTE] Limpeza — Maria");
    expect(r.texto).toMatch(/^MARCADO de verdade/);
    expect(await db.select().from(eventos)).toEqual([]);
  });

  it("o prompt fixo das ferramentas vai no sistema quando o Google está conectado", async () => {
    const s = await montarSistema(db, cli, "Você é a Bia. Nunca agende nada.");
    const blocos = s as string[];
    // um bloco só de agenda, DEPOIS do prompt da empresa (04/12/2026)
    const i = blocos.findIndex((b) => b.startsWith(BLOCO_AGENDA_FERRAMENTAS));
    expect(i).toBeGreaterThan(blocos.indexOf("Você é a Bia. Nunca agende nada."));
    expect(blocos.some((b) => b.includes("[[SYN:AGENDADO"))).toBe(false);
  });
});

describe("conversa com ferramentas", () => {
  const resposta = (content: unknown[], stop = "end_turn") => ({ model: "claude-haiku-5-5", stop_reason: stop, content, usage: { input_tokens: 10, output_tokens: 5 } });

  it("a IA chama marcar_horario, recebe o resultado e só então responde", async () => {
    const f = fakes();
    const create = vi
      .fn()
      .mockResolvedValueOnce(resposta([{ type: "text", text: "Vou marcar." }, { type: "tool_use", id: "tu1", name: "marcar_horario", input: { inicio: "2026-12-08 10:00", servico: "Limpeza", nome: "Maria" } }], "tool_use"))
      .mockResolvedValueOnce(resposta([{ type: "text", text: "Prontinho, está marcado para terça 08/12 às 10:00!" }]));
    const cliente = { beta: { messages: { create } } } as unknown as ClienteIa;
    const c = await conversarIa(cliente, montarPedidoIa("claude-haiku-5-5", "x", [], "pode ser terça 10h, Maria"), await ferramentas(f));
    expect(c.texto).toBe("Prontinho, está marcado para terça 08/12 às 10:00!");
    expect(c.respostas).toHaveLength(2);
    expect(f.criar).toHaveBeenCalledTimes(1);
    const segundo = create.mock.calls[1][0] as { tools: { name: string }[]; messages: { role: string; content: unknown }[] };
    expect(segundo.tools.map((t) => t.name)).toContain("marcar_horario");
    expect(segundo.messages.at(-1)).toMatchObject({ role: "user", content: [{ type: "tool_result", tool_use_id: "tu1", is_error: false, content: expect.stringMatching(/^MARCADO/) }] });
  });

  it("rede de segurança: disse 'está agendado' sem marcar → volta com o aviso e ela marca de verdade", async () => {
    const f = fakes();
    const create = vi
      .fn()
      .mockResolvedValueOnce(resposta([{ type: "text", text: "Perfeito, está agendado!" }]))
      .mockResolvedValueOnce(resposta([{ type: "tool_use", id: "tu2", name: "marcar_horario", input: { inicio: "2026-12-08 10:00", servico: "Limpeza", nome: "Maria" } }], "tool_use"))
      .mockResolvedValueOnce(resposta([{ type: "text", text: "Marcado: terça 08/12 às 10:00." }]));
    const cliente = { beta: { messages: { create } } } as unknown as ClienteIa;
    const c = await conversarIa(cliente, montarPedidoIa("claude-haiku-5-5", "x", [], "terça 10h"), await ferramentas(f));
    expect((create.mock.calls[1][0] as { messages: { content: unknown }[] }).messages.map((m) => m.content)).toContain(AVISO_CONFIRMOU_SEM_MARCAR);
    expect(f.criar).toHaveBeenCalledTimes(1);
    expect(c.texto).toBe("Marcado: terça 08/12 às 10:00.");
  });

  it("detecta confirmação sem marcar, mas não confunde sugestão", () => {
    expect(confirmouSemMarcar("Prontinho, já está agendado para terça!", [])).toBe(true);
    expect(confirmouSemMarcar("Marquei aqui para você.", [])).toBe(true);
    expect(confirmouSemMarcar("Tenho terça às 10h ou quarta às 14h. Qual prefere?", [])).toBe(false);
    expect(confirmouSemMarcar("Está agendado!", [{ ok: true, acao: "marcou", texto: "" }])).toBe(false);
  });
});

describe("agenda inteira e trava sem Google (04/12/2026)", () => {
  it("ver_horarios_livres com data: todos os horários do dia; fora do prazo, avisa", async () => {
    const f = fakes([{ inicio: TERCA_10, fim: new Date(TERCA_10.getTime() + 3600_000) }]);
    const t = await ferramentas(f);
    const terca = await t.executar("ver_horarios_livres", { data: "2026-12-08" });
    expect(terca.texto).toContain("08:00, 09:00, 11:00, 12:00, 13:00, 14:00, 15:00, 16:00, 17:00");
    expect(terca.texto).not.toContain("10:00");
    expect((await t.executar("ver_horarios_livres", { data: "2027-03-01" })).texto).toMatch(/fora do prazo/);
    // a lista do prazo mostra também os dias sem vaga (sábado e domingo, sem expediente)
    expect((await t.executar("ver_horarios_livres", {})).texto).toContain("sábado 12/12 (2026-12-12): sem horário livre");
  });

  it("sem Google (sem ferramentas): disse 'agendado' → volta e reescreve sem dizer que marcou", async () => {
    const create = vi
      .fn()
      .mockResolvedValueOnce({ model: "m", stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "text", text: "Pronto, está agendado para terça!" }] })
      .mockResolvedValueOnce({ model: "m", stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "text", text: "Anotei! A equipe confirma o horário com você." }] });
    const c = await conversarIa({ beta: { messages: { create } } } as unknown as ClienteIa, montarPedidoIa("claude-haiku-5-5", "x", [], "terça"), null);
    expect(c.texto).toBe("Anotei! A equipe confirma o horário com você.");
    expect(create).toHaveBeenCalledTimes(2);
    expect((create.mock.calls[0][0] as { tools?: unknown }).tools).toBeUndefined();
  });
});
