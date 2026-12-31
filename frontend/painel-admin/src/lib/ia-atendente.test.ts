import { beforeEach, describe, expect, it, vi } from "vitest";
import { SEM_AGENDA_REAL } from "./agenda-ia";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicaRegras, clinicaWhatsapp, contatos, conversas, crmCliente, custosIa, eventos, mensagens, respostasIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { dentroDoHorario, rodarAtendente, type DepsAtendente } from "./ia-atendente";
import type { Evolution } from "./integracoes/evolution";
import type { ClienteIa } from "./simulador";
import { BLOCO_SEGURANCA } from "./ia-contexto";
import { BLOCO_CONVERSA_VIVA, BLOCO_SINAL_AGENDA } from "./sinais-ia";

// segunda, 23/11/2026, 15:00 em Brasília
const AGORA = new Date("2026-11-23T18:00:00Z");
const segAtras = (s: number) => new Date(AGORA.getTime() - s * 1000);

let db: Db;
let clinica: string;
let conversa: string;
let contato: string;

function deps(opcoes: { texto?: string; stop?: string } = {}) {
  const create = vi.fn(async (_p: unknown) => ({
    model: "claude-haiku-5-5",
    stop_reason: opcoes.stop ?? "end_turn",
    content: [{ type: "text", text: opcoes.texto ?? "Abrimos sábado das 8h às 12h." }],
    usage: { input_tokens: 2000, output_tokens: 200 },
  }));
  let n = 0;
  const enviarTexto = vi.fn(async (_i: string, _n: string, _t: string, _a?: number) => `WA-OUT-${++n}`);
  const d: DepsAtendente = {
    evo: async () => ({ enviarTexto }) as unknown as Evolution,
    claude: () => ({ beta: { messages: { create } } }) as unknown as ClienteIa,
    chave: async () => "sk-ant-teste",
    agora: () => AGORA,
  };
  return { d, create, enviarTexto };
}

async function chegou(texto: string, segundosAtras = 10, id = `WA-IN-${Math.random()}`) {
  await db.insert(mensagens).values({ clinicaId: clinica, conversaId: conversa, direcao: "entrada", origem: "paciente", texto, whatsappId: id, criadaEm: segAtras(segundosAtras) });
}

const status = async () => (await db.select({ s: respostasIa.status, m: respostasIa.motivo }).from(respostasIa)).map((r) => [r.s, r.m]);

beforeEach(async () => {
  db = await criarDbTeste();
  clinica = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
  await db.update(clinicaWhatsapp).set({ instancia: "syn-bella", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, clinica));
  // ritmoModo "padrao" (o banco agora nasce no humanizado): estes testes são do Tempo padrão; o humanizado tem os dele
  await db.update(clinicaIa).set({ modoResposta: "ia", ligada: true, prompt: "Você é a Bia.", modelo: "claude-haiku-5-5", agendaLigada: true, ritmoModo: "padrao" }).where(eq(clinicaIa.clinicaId, clinica));
  const [ct] = await db.insert(contatos).values({ clinicaId: clinica, telefone: "5511999990000", nome: "Maria" }).returning();
  contato = ct.id;
  const [cv] = await db.insert(conversas).values({ clinicaId: clinica, contatoId: contato }).returning();
  conversa = cv.id;
});

describe("atendente de IA no WhatsApp", () => {
  it("horário combinado: o contato não vê a marca, vira evento e anda no CRM", async () => {
    const f = deps({ texto: "Combinado, até terça!\n[[SYN:AGENDADO|terça 9h|Limpeza]]" });
    await chegou("Pode ser terça 9h");
    await rodarAtendente(db, f.d);
    expect(f.enviarTexto.mock.calls[0][2]).toBe("Combinado, até terça!");
    expect((await db.select().from(mensagens)).some((m) => m.texto.includes("SYN:"))).toBe(false);
    expect(await db.select().from(eventos)).toMatchObject([{ tipo: "agendamento", clinicaId: clinica, dados: { quando: "terça 9h", servico: "Limpeza", origem: "ia" } }]);
    expect(await db.select().from(crmCliente)).toMatchObject([{ contatoId: contato, etapa: "agendado" }]);
  });

  it("a IA não sabe: passa a situação à equipe; o mesmo assunto não repete, uma dúvida nova avisa de novo (26/12/2026)", async () => {
    const perguntar = async (texto: string, situacao: string) => {
      await chegou(texto);
      await rodarAtendente(db, deps({ texto: `Vou confirmar com a equipe.\n[[SYN:EQUIPE|${situacao}]]` }).d);
    };
    await perguntar("Posso levar uma banda?", "Quer trazer uma banda própria no aniversário de sábado. Não sei se a casa permite.");
    await perguntar("E aí, e a banda?", "Perguntou de novo da banda no aniversário.");
    await perguntar("Vocês têm nota fiscal para empresa?", "Precisa de nota fiscal no CNPJ da empresa. Não sei como emitir.");
    const l = (await db.select().from(eventos).where(eq(eventos.tipo, "transferencia"))).map((e) => (e.dados as { motivo: string }).motivo);
    expect(l.sort()).toEqual(["Precisa de nota fiscal no CNPJ da empresa. Não sei como emitir.", "Quer trazer uma banda própria no aniversário de sábado. Não sei se a casa permite."]);
  });

  it("contato manda mensagem → a IA responde com o prompt PUBLICADO, pelo WhatsApp, e fica em Conversas", async () => {
    const f = deps();
    await chegou("Vocês abrem sábado?");
    expect(await rodarAtendente(db, f.d)).toEqual({ respondidas: 1, puladas: 0, erros: 0 });
    expect(f.create.mock.calls[0][0]).toMatchObject({ model: "claude-haiku-5-5", messages: [{ role: "user", content: "Vocês abrem sábado?" }] });
    // regra fixa de segurança primeiro, o prompt publicado por último (auditoria 27/11/2026)
    expect((f.create.mock.calls[0][0] as { system: unknown[] }).system).toMatchObject([{ text: BLOCO_SEGURANCA }, { text: BLOCO_SINAL_AGENDA }, { text: "Você é a Bia." }, { text: BLOCO_CONVERSA_VIVA, cache_control: { type: "ephemeral" } }, { text: expect.stringMatching(/^Data e hora agora: /) }, { text: SEM_AGENDA_REAL }, { text: expect.stringContaining("Nome: Maria (o nome do WhatsApp dela)") }]);
    expect(f.enviarTexto.mock.calls[0].slice(0, 3)).toEqual(["syn-bella", "5511999990000", "Abrimos sábado das 8h às 12h."]);
    const saida = await db.select().from(mensagens).where(eq(mensagens.direcao, "saida"));
    expect(saida).toMatchObject([{ origem: "ia", texto: "Abrimos sábado das 8h às 12h.", whatsappId: "WA-OUT-1" }]);
    expect(await status()).toEqual([["respondida", null]]);
    // custo exato: Haiku, 2000 lidos + 200 escritos = US$ 0,0003 = 300 milionésimos
    const [ia] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, clinica));
    expect(ia.gastoMesMicrodolares).toBe(300);
  });

  it("mostra “digitando…” para o contato ENQUANTO a IA pensa, e desliga antes de mandar (11/12/2026)", async () => {
    const f = deps();
    const linha: string[] = [];
    const digitando = vi.fn(async (_i: string, _n: string, _ms: number) => void linha.push("digitando"));
    f.d.evo = async () => ({ enviarTexto: f.enviarTexto, digitando }) as unknown as Evolution;
    f.create.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 0)); // a IA "pensando"
      linha.push("ia respondeu");
      return { model: "claude-haiku-5-5", stop_reason: "end_turn", content: [{ type: "text", text: "Oi, Maria!" }], usage: { input_tokens: 10, output_tokens: 5 } };
    });
    await chegou("Oi");
    expect((await rodarAtendente(db, f.d)).respondidas).toBe(1);
    expect(digitando.mock.calls[0]).toEqual(["syn-bella", "5511999990000", 4000]);
    expect(linha[0]).toBe("digitando");
    expect(linha).toContain("ia respondeu");
    expect(f.enviarTexto.mock.calls[0][2]).toBe("Oi, Maria!");
  });

  it("modo humanizado é o padrão de todo cliente novo (11/12/2026)", async () => {
    const nova = await criarClinica(db, null, { nome: "Nova", nicho: "estetica" });
    const [ia] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, nova));
    expect(ia.ritmoModo).toBe("realista");
  });

  it("não responde duas vezes a mesma mensagem", async () => {
    const f = deps();
    await chegou("Oi");
    await rodarAtendente(db, f.d);
    expect(await rodarAtendente(db, f.d)).toEqual({ respondidas: 0, puladas: 0, erros: 0 });
    expect(f.enviarTexto).toHaveBeenCalledTimes(1);
  });

  it("espera o contato parar de digitar e responde várias mensagens de uma vez", async () => {
    const f = deps();
    // tempo padrão de 10 s: espera os 30% (3 s) de silêncio do contato antes de começar
    await db.update(clinicaIa).set({ esperaSegundos: 10 }).where(eq(clinicaIa.clinicaId, clinica));
    await chegou("Oi", 12);
    await chegou("quanto custa a limpeza?", 2);
    expect(await rodarAtendente(db, f.d)).toEqual({ respondidas: 0, puladas: 0, erros: 0 });
    f.d.agora = () => new Date(AGORA.getTime() + 5_000);
    expect((await rodarAtendente(db, f.d)).respondidas).toBe(1);
    expect(f.create.mock.calls[0][0]).toMatchObject({ messages: [{ role: "user", content: "Oi\nquanto custa a limpeza?" }] });
    expect((await status()).map((s) => s[0]).sort()).toEqual(["agrupada", "respondida"]);
  });

  it("limite do plano: a IA não responde, manda o recado UMA vez e avisa (evento)", async () => {
    const { salvarLimitesDoCliente } = await import("./limites-plano");
    const { clinicas } = await import("@/db/schema");
    await db.update(clinicas).set({ plano: "SYN START" }).where(eq(clinicas.id, clinica));
    await salvarLimitesDoCliente(db, null, clinica, { respostasPorContato: 2, recado: "A equipe já te responde!" });
    for (const t of ["oi", "tudo bem?"]) {
      const [m] = await db.insert(mensagens).values({ clinicaId: clinica, conversaId: conversa, direcao: "entrada", origem: "paciente", texto: t, criadaEm: segAtras(3600) }).returning();
      await db.insert(respostasIa).values({ mensagemId: m.id, clinicaId: clinica, conversaId: conversa, status: "respondida", criadoEm: segAtras(3600) });
    }
    const f = deps();
    await chegou("e o preço?");
    expect(await rodarAtendente(db, f.d)).toMatchObject({ respondidas: 0, puladas: 1 });
    expect(f.create).not.toHaveBeenCalled();
    expect(f.enviarTexto.mock.calls.map((c) => c[2])).toEqual(["A equipe já te responde!"]);
    expect(await db.select().from(eventos)).toMatchObject([{ tipo: "limite_plano", dados: { motivo: "respostas", usados: 2, limite: 2 } }]);
    await chegou("alô?", 5);
    await rodarAtendente(db, f.d);
    expect(f.enviarTexto).toHaveBeenCalledTimes(1);
    expect((await status()).filter((s) => s[0] === "pulada").map((s) => s[1])).toEqual([expect.stringMatching(/Mandei o recado/), expect.stringMatching(/recado já foi/)]);
  });

  it("Google conectado: a IA marca pela ferramenta e só o texto final (depois de marcar) vai ao contato", async () => {
    const { googleContas } = await import("@/db/schema");
    await db.insert(googleContas).values({ dono: `clinica:${clinica}`, email: "bella@gmail.com", refreshTokenCifrado: "x" });
    const f = deps();
    const uso = { input_tokens: 1000, output_tokens: 100 };
    f.create
      .mockResolvedValueOnce({ model: "claude-haiku-5-5", stop_reason: "tool_use", usage: uso, content: [{ type: "tool_use", id: "t1", name: "marcar_horario", input: { inicio: "2026-11-24 10:00", servico: "Limpeza", nome: "Maria Lima", email: "maria@x.com" } }] } as never)
      .mockResolvedValueOnce({ model: "claude-haiku-5-5", stop_reason: "end_turn", usage: uso, content: [{ type: "text", text: "Marcado! Terça 24/11 às 10:00, Limpeza. O convite foi para o seu e-mail." }] } as never);
    const criarEvento = vi.fn(async () => "g-1");
    f.d.criarEvento = criarEvento;
    f.d.lerAgenda = async () => [];
    await chegou("Terça 10h, Maria Lima, maria@x.com");
    expect((await rodarAtendente(db, f.d)).respondidas).toBe(1);
    expect(criarEvento).toHaveBeenCalledTimes(1);
    expect(f.enviarTexto.mock.calls.map((c) => c[2])).toEqual(["Marcado! Terça 24/11 às 10:00, Limpeza. O convite foi para o seu e-mail."]);
    expect((await db.select().from(eventos)).filter((e) => e.tipo === "agendamento")).toHaveLength(1);
    // as duas idas à IA entram no gasto
    const [ia] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, clinica));
    expect(ia.gastoMesMicrodolares).toBe(300);
  });

  it("modo Desligado: nem olha", async () => {
    const f = deps();
    await db.update(clinicaIa).set({ modoResposta: "desligado" }).where(eq(clinicaIa.clinicaId, clinica));
    await chegou("Oi");
    expect(await rodarAtendente(db, f.d)).toEqual({ respondidas: 0, puladas: 0, erros: 0 });
    expect(f.create).not.toHaveBeenCalled();
  });

  it("respeita as regras: resposta desligada no contato, pausa humana, número ignorado", async () => {
    const f = deps();
    await db.update(contatos).set({ iaLigada: false }).where(eq(contatos.id, contato));
    await chegou("Oi");
    await rodarAtendente(db, f.d);
    expect(await status()).toEqual([["pulada", "resposta desligada para este contato"]]);

    await db.delete(respostasIa);
    await db.delete(mensagens);
    await db.update(contatos).set({ iaLigada: true }).where(eq(contatos.id, contato));
    await db.update(conversas).set({ iaPausadaAte: new Date(AGORA.getTime() + 3600_000) }).where(eq(conversas.id, conversa));
    await chegou("Oi Ana");
    await rodarAtendente(db, f.d);
    expect((await status())[0][1]).toMatch(/pausa humana/);

    await db.delete(respostasIa);
    await db.delete(mensagens);
    await db.update(conversas).set({ iaPausadaAte: null }).where(eq(conversas.id, conversa));
    await db.update(clinicaRegras).set({ numerosIgnorados: ["5511999990000"] }).where(eq(clinicaRegras.clinicaId, clinica));
    await chegou("Oi");
    await rodarAtendente(db, f.d);
    expect((await status())[0][1]).toMatch(/ignorados/);
    expect(f.enviarTexto).not.toHaveBeenCalled();
  });

  it("limite do mês atingido: não responde e desliga a IA do cliente", async () => {
    const f = deps();
    await db.update(clinicaIa).set({ limiteMensalCentavos: 100, gastoMesCentavos: 100 }).where(eq(clinicaIa.clinicaId, clinica));
    await chegou("Oi");
    await rodarAtendente(db, f.d);
    const [ia] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, clinica));
    expect(ia.modoResposta).toBe("desligado");
    expect((await status())[0][1]).toMatch(/limite/);
  });

  it("se o n8n gravou a resposta antes (veio pelo webhook), ela vira 'ia' e não liga a pausa humana", async () => {
    const f = deps();
    // a cópia chega pelo webhook do n8n ENQUANTO o painel ainda está mandando
    f.enviarTexto.mockImplementation(async () => {
      await db.insert(mensagens).values({ clinicaId: clinica, conversaId: conversa, direcao: "saida", origem: "humano", texto: "Abrimos sábado das 8h às 12h.", whatsappId: "WA-OUT-1" });
      return "WA-OUT-1";
    });
    await chegou("Abrem sábado?", 10);
    await rodarAtendente(db, f.d);
    const [m] = await db.select().from(mensagens).where(eq(mensagens.whatsappId, "WA-OUT-1"));
    expect(m.origem).toBe("ia");
  });

  it("o financeiro (em reais) não perde centavos: acumula até virar 1 centavo", async () => {
    const f = deps();
    for (let i = 0; i < 7; i++) {
      await chegou(`pergunta ${i}`, 10, `WA-IN-${i}`);
      await rodarAtendente(db, f.d);
    }
    // 7 × 300 milionésimos de dólar × 5,5 = 11.550 milionésimos de real → 1 centavo + 1.550 de sobra
    const linhas = await db.select().from(custosIa).where(eq(custosIa.clinicaId, clinica));
    expect(linhas.reduce((t, l) => t + l.centavos, 0)).toBe(1);
    const [ia] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, clinica));
    expect(ia.custoPendenteMicroreais).toBe(1550);
  });
});

describe("tempo para responder e histórico limpo", () => {
  it("tempo padrão (02/12/2026): 30% em silêncio, o resto digitando, e chega no fim do tempo escolhido", async () => {
    const f = deps();
    await db.update(clinicaIa).set({ esperaSegundos: 30 }).where(eq(clinicaIa.clinicaId, clinica));
    await chegou("Oi", 5);
    expect((await rodarAtendente(db, f.d)).respondidas).toBe(0); // 5 s < 9 s (30% de 30 s)
    f.d.agora = () => new Date(AGORA.getTime() + 5_000);
    expect((await rodarAtendente(db, f.d)).respondidas).toBe(1);
    // começou aos 10 s: digita os 20 s que faltam para fechar os 30 s
    expect((f.enviarTexto.mock.calls[0] as unknown[])[3]).toBe(20_000);
  });

  it("0 segundos: responde na hora", async () => {
    const f = deps();
    await db.update(clinicaIa).set({ esperaSegundos: 0 }).where(eq(clinicaIa.clinicaId, clinica));
    await chegou("Oi", 0);
    expect((await rodarAtendente(db, f.d)).respondidas).toBe(1);
  });

  it("a resposta fixa antiga do n8n NÃO vai para a IA (ela não imita); a resposta da própria IA vai", async () => {
    const f = deps();
    await db.insert(mensagens).values({ clinicaId: clinica, conversaId: conversa, direcao: "entrada", origem: "paciente", texto: "Oi", whatsappId: "A", criadaEm: segAtras(300) });
    await db.insert(mensagens).values({ clinicaId: clinica, conversaId: conversa, direcao: "saida", origem: "ia", texto: "🤖 Olá! SIIIIIUUUUUU", whatsappId: "B", criadaEm: segAtras(290) });
    await chegou("Quanto custa?", 10);
    await rodarAtendente(db, f.d);
    const pedido = f.create.mock.calls[0][0] as { messages: { role: string; content: string }[] };
    expect(JSON.stringify(pedido.messages)).not.toContain("SIIII");
    expect(pedido.messages).toEqual([{ role: "user", content: "Oi\nQuanto custa?" }]);

    // a resposta que a IA do painel deu entra no histórico da próxima vez
    await chegou("E sábado?", -5); // chega 5 s depois da resposta
    f.d.agora = () => new Date(AGORA.getTime() + 15_000);
    await rodarAtendente(db, f.d);
    const segundo = f.create.mock.calls[1][0] as { messages: { role: string; content: string }[] };
    expect(segundo.messages.some((m) => m.role === "assistant" && m.content === "Abrimos sábado das 8h às 12h.")).toBe(true);
  });
});

describe("testar a IA só nos grupos", () => {
  it("modo teste ligado: no privado ninguém recebe resposta", async () => {
    const f = deps();
    const { definirSoGrupos } = await import("./quem-responde");
    await definirSoGrupos(db, null, clinica, true);
    await chegou("Oi");
    await rodarAtendente(db, f.d);
    expect(await status()).toEqual([["pulada", "modo teste: a IA está respondendo só nos grupos liberados"]]);
    expect(f.create).not.toHaveBeenCalled();
  });

  it("botão do grupo (10/12/2026): IA do privado desligada + IA ligada num grupo = responde SÓ nesse grupo", async () => {
    const f = deps();
    const { ligarIaNoGrupo } = await import("./quem-responde");
    await db.update(clinicaIa).set({ modoResposta: "desligado" }).where(eq(clinicaIa.clinicaId, clinica));
    const grupo = async (jid: string) => {
      const [ct] = await db.insert(contatos).values({ clinicaId: clinica, telefone: jid, nome: jid, iaLigada: false }).returning();
      const [cv] = await db.insert(conversas).values({ clinicaId: clinica, contatoId: ct.id }).returning();
      await db.insert(mensagens).values({ clinicaId: clinica, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "Oi grupo", whatsappId: `WA-${jid}`, autorNumero: "5511977776666", autorNome: "Ana", criadaEm: segAtras(30) });
    };
    await grupo("120363001@g.us");
    await grupo("120363002@g.us");
    await chegou("Oi no privado", 30);
    await ligarIaNoGrupo(db, null, clinica, "120363001@g.us", true);
    expect(await rodarAtendente(db, f.d)).toEqual({ respondidas: 1, puladas: 0, erros: 0 });
    const respondida = async () =>
      (await db.select({ tel: contatos.telefone }).from(respostasIa).innerJoin(conversas, eq(conversas.id, respostasIa.conversaId)).innerJoin(contatos, eq(contatos.id, conversas.contatoId))).map((r) => r.tel);
    expect(await respondida()).toEqual(["120363001@g.us"]);
    // desligou o grupo: para nele também
    await ligarIaNoGrupo(db, null, clinica, "120363001@g.us", false);
    await db.insert(mensagens).values({ clinicaId: clinica, conversaId: (await db.select().from(conversas))[1].id, direcao: "entrada", origem: "paciente", texto: "De novo", whatsappId: "WA-2x", criadaEm: segAtras(20) });
    expect(await rodarAtendente(db, f.d)).toEqual({ respondidas: 0, puladas: 0, erros: 0 });
    expect(f.create).toHaveBeenCalledTimes(1);
    await expect(ligarIaNoGrupo(db, null, clinica, "5511999990000", true)).rejects.toThrow(/Grupo inválido/);
  });
});

describe("números que a IA responde", () => {
  it("com a lista preenchida, responde só esses números (o 9º dígito não importa)", async () => {
    const f = deps();
    await db.update(clinicaIa).set({ numerosIa: ["5511888887777"] }).where(eq(clinicaIa.clinicaId, clinica));
    await chegou("Oi");
    await rodarAtendente(db, f.d);
    expect(await status()).toEqual([["pulada", "fora da lista de números que a IA responde"]]);
    expect(f.enviarTexto).not.toHaveBeenCalled();

    await db.delete(respostasIa);
    await db.update(clinicaIa).set({ numerosIa: ["551199990000"] }).where(eq(clinicaIa.clinicaId, clinica)); // sem o 9
    await rodarAtendente(db, f.d);
    expect(f.enviarTexto).toHaveBeenCalledTimes(1);
  });
});

describe("horário de atendimento", () => {
  it("sem horário nenhum = sempre aberto; com horário, só dentro da faixa (horário de Brasília)", () => {
    expect(dentroDoHorario({}, AGORA)).toBe(true);
    expect(dentroDoHorario({ seg: [["08:00", "18:00"]] }, AGORA)).toBe(true); // 15:00 de segunda
    expect(dentroDoHorario({ seg: [["08:00", "12:00"]] }, AGORA)).toBe(false);
    expect(dentroDoHorario({ ter: [["08:00", "18:00"]] }, AGORA)).toBe(false); // segunda fechada
  });

  it("fora do horário não responde, a não ser com 'responder fora do horário' ligado", async () => {
    // segunda 15:00 em Brasília; a clínica só atende de manhã
    await db.insert(clinicaRegras).values({ clinicaId: clinica, horarios: { seg: [["08:00", "12:00"]] } }).onConflictDoUpdate({ target: clinicaRegras.clinicaId, set: { horarios: { seg: [["08:00", "12:00"]] } } });
    const f = deps();
    await chegou("Oi, tá aberto?");
    await rodarAtendente(db, f.d);
    expect(await status()).toEqual([["pulada", "fora do horário de atendimento"]]);

    await db.delete(respostasIa);
    await db.delete(mensagens);
    await db.update(clinicaRegras).set({ responderForaHorario: true }).where(eq(clinicaRegras.clinicaId, clinica));
    await chegou("Oi, tá aberto?");
    expect((await rodarAtendente(db, f.d)).respondidas).toBe(1);

    // 31/12/2026: o dia específico (23/11, segunda) vale mais que tudo
    await db.delete(respostasIa);
    await db.delete(mensagens);
    const { salvarDiasIa } = await import("./horario-ia-dias");
    await salvarDiasIa(db, null, clinica, [{ data: "2026-11-23", modo: "desligada" }], "cliente", AGORA);
    await chegou("Oi, tá aberto?");
    await rodarAtendente(db, f.d);
    expect(await status()).toEqual([["pulada", "fora do horário de atendimento"]]);
  });
});
