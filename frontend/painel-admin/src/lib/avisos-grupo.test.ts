import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import {
  auditoria,
  avisosGrupo,
  clinicaIa,
  clinicaWhatsapp,
  contatos,
  conversas,
  crmCliente,
  eventos,
  followupsIa,
  mensagens,
  recursosControle,
  respostasIa,
} from "@/db/schema";
import {
  avisoDeTeste,
  configAvisos,
  criarPassarPeloN8n,
  lerMarcados,
  montarN8nDoGrupo,
  rodarAvisos,
  salvarConfigAvisos,
  type DepsAvisos,
} from "./avisos-grupo";
import { criarClinica } from "./clinicas";
import { criarGrupoWhatsapp, editarGrupo } from "./controle-whatsapp";
import { lerPessoasDoGrupo, type Evolution } from "./integracoes/evolution";
import { criarN8n, modeloFluxoAvisos, type N8n } from "./integracoes/n8n";
import { extrairSinais } from "./sinais-ia";

// segunda, 30/11/2026, 10:00 em Brasília
const AGORA = new Date("2026-11-30T13:00:00Z");
const ha = (min: number) => new Date(AGORA.getTime() - min * 60_000);

let db: Db;
let alfa: string;
let beta: string;
let grupo: string;

function deps(p: Partial<DepsAvisos> = {}) {
  const enviar = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
  return {
    d: { enviar, n8n: null, agora: () => AGORA, ...p } as DepsAvisos,
    enviar,
    textos: () => enviar.mock.calls.map((c) => c[2]),
  };
}
async function conversa(clinicaId: string, nome: string) {
  const [ct] = await db
    .insert(contatos)
    .values({
      clinicaId,
      nome,
      telefone: `55119${Math.floor(1e7 + Math.random() * 8e7)}`,
    })
    .returning();
  const [cv] = await db
    .insert(conversas)
    .values({ clinicaId, contatoId: ct.id })
    .returning();
  const msg = async (
    origem: "paciente" | "ia" | "humano",
    texto: string,
    em: Date,
  ) =>
    (
      await db
        .insert(mensagens)
        .values({
          clinicaId,
          conversaId: cv.id,
          direcao: origem === "paciente" ? "entrada" : "saida",
          origem,
          texto,
          criadaEm: em,
        })
        .returning()
    )[0].id;
  const respondeu = async (
    mensagemId: string,
    em: Date,
    status: "respondida" | "erro" = "respondida",
  ) =>
    void (await db
      .insert(respostasIa)
      .values({
        mensagemId,
        clinicaId,
        conversaId: cv.id,
        status,
        criadoEm: em,
      }));
  return { contato: ct.id, conversa: cv.id, msg, respondeu };
}
/** O grupo foi ligado há 2 horas. */
async function ligadoHa(min: number) {
  const [g] = await db
    .select()
    .from(recursosControle)
    .where(eq(recursosControle.id, grupo));
  await db
    .update(recursosControle)
    .set({
      config: {
        ...g.config,
        avisos: {
          ...(g.config as { avisos?: object }).avisos,
          desde: ha(min).toISOString(),
        },
      },
    })
    .where(eq(recursosControle.id, grupo));
}

beforeEach(async () => {
  db = await criarDbTeste();
  alfa = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
  beta = await criarClinica(db, null, { nome: "Beta", nicho: "estetica" });
  await db
    .update(clinicaWhatsapp)
    .set({ instancia: "syn-alfa", status: "conectado" })
    .where(eq(clinicaWhatsapp.clinicaId, alfa));
  await db.update(clinicaIa).set({ modoResposta: "ia", ligada: true }).where(eq(clinicaIa.clinicaId, alfa));
  const evo = {
    criarGrupo: async () => "120363001@g.us",
  } as unknown as Evolution;
  grupo = await criarGrupoWhatsapp(db, evo, null, {
    nome: "Avisos Alfa",
    origem: alfa,
    funcao: "avisos",
    clinicaId: alfa,
    participantes: "11988887777",
  });
  await ligadoHa(120);
});

describe("avisos do atendimento no grupo", () => {
  it("contato novo, horário combinado, pediu pessoa, venda e erro: avisa uma vez só e nada de outro cliente", async () => {
    const m = await conversa(alfa, "Maria");
    await m.respondeu(
      await m.msg("paciente", "Oi, *quero* preço", ha(50)),
      ha(49),
    );
    await db.insert(eventos).values([
      {
        clinicaId: alfa,
        conversaId: m.conversa,
        tipo: "agendamento",
        dados: { quando: "terça 9h", servico: "Limpeza", origem: "ia" },
        criadoEm: ha(40),
      },
      {
        clinicaId: alfa,
        conversaId: m.conversa,
        tipo: "transferencia",
        dados: { motivo: "reclamação", origem: "ia" },
        criadoEm: ha(39),
      },
      // transferência que não veio da IA não vira "pediu uma pessoa"
      {
        clinicaId: alfa,
        conversaId: m.conversa,
        tipo: "transferencia",
        dados: {},
        criadoEm: ha(38),
      },
    ]);
    await db
      .insert(crmCliente)
      .values({
        clinicaId: alfa,
        contatoId: m.contato,
        etapa: "cliente",
        valorCentavos: 18000,
        etapaDesde: ha(30),
      });
    await m.respondeu(await m.msg("paciente", "e aí?", ha(20)), ha(19), "erro");
    await m.msg("ia", "Olá!", ha(18));
    const x = await conversa(beta, "Segredo");
    await x.respondeu(await x.msg("paciente", "oi", ha(50)), ha(49));

    const f = deps();
    expect(await rodarAvisos(db, f.d)).toEqual({ enviados: 5, erros: 0 });
    const t = f.textos().join("\n---\n");
    expect(t).toContain("Novo contato atendido pela IA");
    expect(t).toContain('Mensagem: "Oi, quero preço"');
    expect(t).toContain("Quando: *terça 9h*");
    expect(t).toContain("Situação: reclamação");
    expect(t).toContain("Valor: *R$");
    expect(t).toContain("não conseguiu responder");
    expect(t).not.toContain("Segredo");
    expect(
      f.enviar.mock.calls.every(
        (c) => c[0] === "syn-alfa" && c[1] === "120363001@g.us",
      ),
    ).toBe(true);
    expect(await rodarAvisos(db, f.d)).toEqual({ enviados: 0, erros: 0 });
  });

  it("não avisa o que aconteceu antes de ligar o grupo, nem contato que a IA já conhecia", async () => {
    const m = await conversa(alfa, "Maria");
    await m.respondeu(await m.msg("paciente", "oi", ha(200)), ha(199));
    await m.msg("ia", "olá", ha(198));
    await m.respondeu(await m.msg("paciente", "voltei", ha(30)), ha(29));
    await m.msg("ia", "oi de novo", ha(28));
    const f = deps();
    expect((await rodarAvisos(db, f.d)).enviados).toBe(0);
  });

  it("esperando resposta, volta do follow-up e resumo no horário escolhido", async () => {
    const m = await conversa(alfa, "Maria");
    await db
      .insert(followupsIa)
      .values({
        conversaId: m.conversa,
        clinicaId: alfa,
        status: "enviado",
        criadoEm: ha(90),
      });
    await m.msg("paciente", "quero sim", ha(45));
    await salvarConfigAvisos(db, null, grupo, {
      tipos: ["sem_resposta", "followup_voltou", "resumo_dia"],
      minutosEspera: 30,
      horaResumo: 10,
      mostrarMensagem: false,
    });
    const f = deps();
    expect((await rodarAvisos(db, f.d)).enviados).toBe(3);
    const t = f.textos().join("\n");
    expect(t).toContain("Esperando resposta há 30 min");
    expect(t).toContain("Voltou depois do follow-up");
    expect(t).toContain("Pessoas que falaram: *1*");
    expect(t).not.toContain("quero sim"); // mostrar a mensagem está desligado
  });

  it("IA desligada: ninguém vira 'esperando resposta'; religada, só conta o que chegou depois (29/12/2026)", async () => {
    await salvarConfigAvisos(db, null, grupo, { tipos: ["sem_resposta"], minutosEspera: 30, horaResumo: 19, mostrarMensagem: true });
    const modo = (m: "ia" | "desligado" | "teste") => db.update(clinicaIa).set({ modoResposta: m, ligada: m === "ia" }).where(eq(clinicaIa.clinicaId, alfa));
    await (await conversa(alfa, "Antes")).msg("paciente", "oi", ha(100));
    const f = deps();
    for (const m of ["desligado", "teste"] as const) {
      await modo(m);
      expect((await rodarAvisos(db, f.d)).enviados).toBe(0);
    }

    // religou há 60 min: quem escreveu com ela desligada não vira um monte de aviso atrasado
    await modo("ia");
    await db.insert(auditoria).values({ acao: "ia.modo", alvo: alfa, depois: { modo: "ia" }, sucesso: true, criadoEm: ha(60) });
    await (await conversa(alfa, "Depois")).msg("paciente", "oi", ha(40));
    expect((await rodarAvisos(db, f.d)).enviados).toBe(1);
    expect(f.textos()[0]).toContain("Depois");
  });

  it("religada pelo 'Ligar de novo' da emergência: também só conta o que chegou depois", async () => {
    await salvarConfigAvisos(db, null, grupo, { tipos: ["sem_resposta"], minutosEspera: 30, horaResumo: 19, mostrarMensagem: true });
    await (await conversa(alfa, "Antes")).msg("paciente", "oi", ha(100));
    // a de outro cliente não vale para este
    await db.insert(auditoria).values({ acao: "ia.religar_todas", depois: { clientes: [beta] }, sucesso: true, criadoEm: ha(50) });
    await db.insert(auditoria).values({ acao: "ia.religar_todas", depois: { clientes: [alfa] }, sucesso: true, criadoEm: ha(60) });
    await (await conversa(alfa, "Depois")).msg("paciente", "oi", ha(55));
    const f = deps();
    expect((await rodarAvisos(db, f.d)).enviados).toBe(1);
    expect(f.textos()[0]).toContain("Depois");
  });

  it("marcar com @: lê a lista, só marca quem está no grupo e nunca segura o aviso (23/12/2026)", async () => {
    expect(lerMarcados("Davi Teste Neto, +55 15 99999-0001\n\nLuan (11) 98888-0002\nLuan de novo, 11988880002")).toEqual([
      { nome: "Davi Teste Neto", numero: "5515999990001" },
      { nome: "Luan", numero: "5511988880002" },
    ]);
    for (const ruim of ["Caio", "Caio, 123", "15 99999-0001"]) expect(() => lerMarcados(ruim)).toThrow(/Não entendi/);

    const base = { tipos: ["pediu_humano"], minutosEspera: 30, horaResumo: 19, mostrarMensagem: true };
    await salvarConfigAvisos(db, null, grupo, { ...base, marcar: "Davi, 15 99999-0001\nLuan, 11 98888-0002" });
    await salvarConfigAvisos(db, null, grupo, base); // salvar sem o campo não apaga a lista
    const m = await conversa(alfa, "Maria");
    const passar = (min: number) => db.insert(eventos).values({ clinicaId: alfa, conversaId: m.conversa, tipo: "transferencia", dados: { motivo: "show", origem: "ia" }, criadoEm: ha(min) });
    await passar(20);
    const f = deps({ pessoas: async () => [{ id: "5515999990001@s.whatsapp.net", telefone: "5515999990001" }] });
    await rodarAvisos(db, f.d);
    expect(f.textos()[0]).toMatch(/Situação: show[\s\S]*👀 Davi @5515999990001$/);
    expect((f.enviar.mock.calls[0] as unknown[])[3]).toEqual(["5515999990001@s.whatsapp.net"]);
    const [a] = await db.select().from(avisosGrupo);
    expect(a).toMatchObject({ status: "enviado", detalhe: "Não marquei Luan: não achei no grupo." });
    // o WhatsApp não disse quem está no grupo: o aviso sai igual, marcando pelo número
    await passar(10);
    const g = deps({ pessoas: async () => Promise.reject(new Error("fora")) });
    await rodarAvisos(db, g.d);
    expect(g.textos()[0]).toContain("👀 Davi @5515999990001 · Luan @5511988880002");
    expect(lerPessoasDoGrupo([{ id: "1@lid", phoneNumber: "5515999990001@s.whatsapp.net" }, { id: "2@lid" }, { id: "5511988880002@s.whatsapp.net" }, {}])).toEqual([
      { id: "1@lid", telefone: "5515999990001" },
      { id: "2@lid", telefone: null },
      { id: "5511988880002@s.whatsapp.net", telefone: "5511988880002" },
    ]);
  });

  it("aviso desligado não sai; grupo antigo, nunca ligado aos avisos, fica calado", async () => {
    const m = await conversa(alfa, "Maria");
    await m.respondeu(await m.msg("paciente", "oi", ha(50)), ha(49));
    await m.msg("ia", "olá", ha(48));
    await salvarConfigAvisos(db, null, grupo, {
      tipos: [],
      minutosEspera: 30,
      horaResumo: 19,
      mostrarMensagem: true,
    });
    expect((await rodarAvisos(db, deps().d)).enviados).toBe(0);
    await db
      .update(recursosControle)
      .set({
        config: { funcao: "avisos", clinicaId: alfa, instancia: "syn-alfa" },
      })
      .where(eq(recursosControle.id, grupo));
    expect((await rodarAvisos(db, deps().d)).enviados).toBe(0);
    // salvar de novo liga os avisos, daqui para a frente
    await editarGrupo(db, null, grupo, { funcao: "avisos", clinicaId: alfa });
    const [g] = await db
      .select()
      .from(recursosControle)
      .where(eq(recursosControle.id, grupo));
    expect(configAvisos(g).desde).not.toBeNull();
  });

  it("n8n: muda o texto, barra, e se cair o painel manda direto", async () => {
    const [g] = await db
      .select()
      .from(recursosControle)
      .where(eq(recursosControle.id, grupo));
    await db
      .update(recursosControle)
      .set({
        config: {
          ...g.config,
          avisos: {
            ...(g.config as { avisos: object }).avisos,
            webhook: "syn-avisos-x",
          },
        },
      })
      .where(eq(recursosControle.id, grupo));
    const a = deps({ n8n: async (_c, b) => `n8n: ${b.texto.slice(0, 5)}` });
    expect(await avisoDeTeste(db, a.d, grupo)).toMatchObject({ via: "n8n" });
    expect(a.textos()[0]).toMatch(/^n8n: /);
    const b = deps({
      n8n: async () => null,
      agora: () => new Date(AGORA.getTime() + 1),
    });
    expect(await avisoDeTeste(db, b.d, grupo)).toMatchObject({
      silenciado: true,
    });
    expect(b.enviar).not.toHaveBeenCalled();
    const c = deps({
      n8n: async () => Promise.reject(new Error("fora do ar")),
      agora: () => new Date(AGORA.getTime() + 2),
    });
    expect(await avisoDeTeste(db, c.d, grupo)).toMatchObject({ via: "painel" });
    expect(c.enviar).toHaveBeenCalledOnce();
  });

  it("WhatsApp fora: fica registrado como erro, com o motivo", async () => {
    const f = deps({
      enviar: async () => Promise.reject(new Error("número desconectado")),
    });
    await expect(avisoDeTeste(db, f.d, grupo)).rejects.toThrow(
      "número desconectado",
    );
    expect((await db.select().from(avisosGrupo))[0]).toMatchObject({
      status: "erro",
      detalhe: "número desconectado",
    });
  });

  it("monta pasta e fluxo uma vez só, mesmo falhando no meio", async () => {
    const pastas: { id: string; nome: string }[] = [];
    const fluxos = new Map<string, string>();
    let falhar = true;
    const n8n = {
      projetoId: async () => "p",
      pastas: async () => pastas,
      criarPasta: async (_: string, nome: string) => (
        pastas.push({ id: "pasta1", nome }),
        "pasta1"
      ),
      fluxo: async (id: string) =>
        fluxos.has(id)
          ? { id, nome: fluxos.get(id)!, arquivado: false, bruto: {} }
          : null,
      criarFluxoAvisos: async (nome: string) => (fluxos.set("f1", nome), "f1"),
      ativarFluxo: async () => {
        if (falhar) throw new Error("não ligou");
      },
    } as unknown as N8n;
    await expect(montarN8nDoGrupo(db, n8n, null, grupo)).rejects.toThrow(
      "não ligou",
    );
    falhar = false;
    expect(await montarN8nDoGrupo(db, n8n, null, grupo)).toEqual({
      pasta: "pasta1",
      fluxo: "f1",
    });
    expect(pastas.map((p) => p.nome)).toEqual(["Grupo — Avisos Alfa"]);
    const [g] = await db
      .select()
      .from(recursosControle)
      .where(eq(recursosControle.id, grupo));
    expect(configAvisos(g).webhook).toMatch(/^syn-avisos-[0-9a-f]{32}$/);
  });
});

describe("n8n dos avisos", () => {
  it("o modelo não leva senha, e o passador entende a resposta do fluxo", async () => {
    expect(
      JSON.stringify(modeloFluxoAvisos("Avisos — X", "caminho")),
    ).not.toMatch(/apikey|senha secreta|token/i);
    const passar = (resposta: unknown, status = 200) => {
      const buscar = vi.fn(
        async (_u: string | URL | Request, _o?: RequestInit) =>
          new Response(JSON.stringify(resposta), { status }),
      );
      return {
        f: criarPassarPeloN8n(
          "https://webhook.teste/webhook/outro",
          buscar as typeof fetch,
        ),
        buscar,
      };
    };
    const corpo = {
      tipo: "venda",
      cliente: "A",
      grupo: "G",
      texto: "oi",
      dados: {},
    };
    const a = passar([{ enviar: true, texto: "novo" }]);
    expect(await a.f("abc", corpo)).toBe("novo");
    expect(String(a.buscar.mock.calls[0][0])).toBe(
      "https://webhook.teste/webhook/abc",
    );
    expect(await passar({ enviar: false }).f("abc", corpo)).toBeNull();
    await expect(passar({}).f("abc", corpo)).rejects.toThrow(/texto/);
    await expect(passar({}, 404).f("abc", corpo)).rejects.toThrow(/404/);
  });

  it("cria o fluxo dentro da pasta e liga", async () => {
    const chamadas: string[] = [];
    const buscar = vi.fn(async (u: string | URL | Request, o?: RequestInit) => {
      chamadas.push(`${o?.method ?? "GET"} ${new URL(String(u)).pathname}`);
      return new Response(JSON.stringify({ id: "w1", active: false }), {
        status: 200,
      });
    });
    const n = criarN8n({
      url: "https://n8n.teste",
      chave: "k",
      fetch: buscar as typeof fetch,
    });
    expect(await n.criarFluxoAvisos("Avisos — X", "pasta1", "abc")).toBe("w1");
    await n.ativarFluxo("w1");
    expect(chamadas).toEqual([
      "POST /api/v1/workflows",
      "GET /api/v1/workflows/w1",
      "POST /api/v1/workflows/w1/activate",
    ]);
  });
});

describe("marcas escondidas da IA", () => {
  it("tira sempre do texto e lê o que aconteceu", () => {
    expect(
      extrairSinais(
        "Marcado! Te espero.\n[[SYN:AGENDADO|terça 02/12 às 9h|Limpeza]]",
      ),
    ).toEqual({
      texto: "Marcado! Te espero.",
      agendamento: { quando: "terça 02/12 às 9h", servico: "Limpeza" },
      equipe: null,
      remarcado: null,
      cancelado: null,
      arquivos: [],
    });
    expect(
      extrairSinais("Vou chamar a equipe.\n[[ syn:equipe|reclamação ]]"),
    ).toMatchObject({
      texto: "Vou chamar a equipe.",
      equipe: "reclamação",
      remarcado: null,
      cancelado: null,
    });
    expect(extrairSinais("Oi\n[[SYN:AGENDADO|ter")).toEqual({
      texto: "Oi",
      agendamento: null,
      equipe: null,
      remarcado: null,
      cancelado: null,
      arquivos: [],
    });
    expect(extrairSinais("Oi [[SYN:AGENDADO||]] tudo bem?")).toMatchObject({
      agendamento: null,
    });
    expect(extrairSinais("Preço [promoção] R$ 10")).toMatchObject({
      texto: "Preço [promoção] R$ 10",
    });
  });
});

describe("avisos do limite do plano", () => {
  it("quase no fim (uma vez no dia) e atingido, no grupo do cliente e no grupo da SYN", async () => {
    const { clinicas } = await import("@/db/schema");
    await db.update(clinicas).set({ plano: "SYN START" }).where(eq(clinicas.id, alfa));
    await db.update(clinicas).set({ plano: "SYN START" }).where(eq(clinicas.id, beta));
    // 8 de 10 pessoas atendidas hoje → passou dos 80%
    let ultima = "";
    for (let i = 0; i < 8; i++) {
      const p = await conversa(alfa, `P${i}`);
      await p.respondeu(await p.msg("paciente", "oi", ha(30)), ha(29));
      ultima = p.conversa;
    }
    await db.insert(eventos).values({ clinicaId: alfa, conversaId: ultima, tipo: "limite_plano", dados: { motivo: "respostas", usados: 20, limite: 20, plano: "SYN START" }, criadoEm: ha(10) });
    const evo = { criarGrupo: async () => "120363999@g.us" } as unknown as Evolution;
    const syn = await criarGrupoWhatsapp(db, evo, null, { nome: "SYN limites", origem: alfa, funcao: "limites_syn", participantes: "11977776666" });
    await db.update(recursosControle).set({ criadoEm: ha(60) }).where(eq(recursosControle.id, syn));
    const f = deps();
    await rodarAvisos(db, f.d);
    const doCliente = f.enviar.mock.calls.filter((c) => c[1] === "120363001@g.us").map((c) => c[2]);
    const daSyn = f.enviar.mock.calls.filter((c) => c[1] === "120363999@g.us").map((c) => c[2]);
    for (const l of [doCliente, daSyn]) {
      expect(l.filter((t) => t.includes("quase no fim"))).toEqual([expect.stringContaining("*8 de 10* pessoas do plano SYN START")]);
      expect(l.filter((t) => t.includes("Limite do plano atingido"))).toEqual([expect.stringContaining("Esta pessoa já recebeu 20 de 20 respostas da IA hoje.")]);
    }
    // beta não chegou perto: nada dela
    expect(daSyn.every((t) => t.includes("Alfa"))).toBe(true);
    const f2 = deps();
    await rodarAvisos(db, f2.d);
    expect(f2.textos().filter((t) => t.includes("Limite"))).toEqual([]);
  });
});

describe("grupo de leads do site (SYN)", () => {
  it("avisa cada pedido uma vez e lembra só de quem ninguém chamou depois de 30 min", async () => {
    const { esquemaLeadSite, registrarLeadSite } = await import("./site/lead");
    const { marcarPedidoChamado } = await import("./site/pedidos");
    const { avisarLeadsDoSiteAgora } = await import("./avisos-grupo");
    const evo = { criarGrupo: async () => "120363777@g.us" } as unknown as Evolution;
    const g = await criarGrupoWhatsapp(db, evo, null, { nome: "SYN leads", origem: alfa, funcao: "leads_site", participantes: "11977776666" });
    await db.update(recursosControle).set({ criadoEm: ha(120) }).where(eq(recursosControle.id, g));
    const lead = (nome: string, whatsapp: string) => esquemaLeadSite.parse({ nome, negocio: `Negócio de ${nome}`, whatsapp, interesse: "teste" });
    // pedido de antes de o grupo existir: não avisa
    await registrarLeadSite(db, lead("Velho Antigo", "11911112222"), ha(180));
    const ana = await registrarLeadSite(db, lead("Ana Souza", "15991000380"), ha(40));
    const bia = await registrarLeadSite(db, lead("Bia Lima", "11988887777"), ha(45));
    await registrarLeadSite(db, lead("Caio Dias", "11977778888"), ha(5));
    await marcarPedidoChamado(db, null, bia.id);

    const f = deps();
    await avisarLeadsDoSiteAgora(db, f.d);
    const textos = f.enviar.mock.calls.filter((c) => c[1] === "120363777@g.us").map((c) => c[2]);
    expect(textos.filter((t) => t.includes("LEAD DO SITE")).map((t) => t.match(/\*(\w+ \w+)\*/)?.[1])).toEqual(["Bia Lima", "Ana Souza", "Caio Dias"]);
    const lembretes = textos.filter((t) => t.includes("Ninguém chamou"));
    expect(lembretes).toHaveLength(1);
    expect(lembretes[0]).toContain("Ana Souza");
    expect(lembretes[0]).toContain(`lead=${ana.id}`);
    // histórico do grupo guarda os avisos
    expect((await db.select().from(avisosGrupo).where(eq(avisosGrupo.recursoId, g))).every((a) => a.status === "enviado")).toBe(true);

    // a rodada de 30 s não repete nada
    const f2 = deps();
    await rodarAvisos(db, f2.d);
    expect(f2.enviar).not.toHaveBeenCalled();
  });
});
