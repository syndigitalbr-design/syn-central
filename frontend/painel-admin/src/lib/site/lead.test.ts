import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { crmContatos, crmInteracoes, crmTarefas } from "@/db/schema";
import { criarDbTeste } from "@/db/teste";
import { filaDeHoje } from "../crm-hoje";
import { registrarInteracao } from "../crm-interacoes";
import { marcarPedidoChamado, pedidosDoSiteEsperando, textoLeadNovo, textoLembreteLead } from "./pedidos";
import { dentroDoLimite, esquemaLeadSite, MAX_GERAL_HORA, MAX_POR_IP_HORA, normalizarWhatsapp, registrarLeadSite, resumoDoPedido, whatsappLegivel, zerarLimiteSite } from "./lead";

describe("site: pedido de contato (formulário)", () => {
  beforeEach(() => zerarLimiteSite());

  it("WhatsApp: aceita com ou sem 55, com máscara; recusa curto, longo ou sem DDD", () => {
    expect(normalizarWhatsapp("(15) 99100-0380")).toBe("5515991000380");
    expect(normalizarWhatsapp("+55 15 99100-0380")).toBe("5515991000380");
    expect(normalizarWhatsapp("1532221111")).toBe("551532221111");
    expect(normalizarWhatsapp("99100-0380")).toBeNull();
    expect(normalizarWhatsapp("015991000380")).toBeNull();
    expect(normalizarWhatsapp("123")).toBeNull();
    expect(whatsappLegivel("5515991000380")).toBe("(15) 99100-0380");
    expect(whatsappLegivel("551532221111")).toBe("(15) 3222-1111");
  });

  it("pede nome completo, negócio e WhatsApp válidos", () => {
    const ok = esquemaLeadSite.safeParse({ nome: "  Ana   Souza ", negocio: "Barbearia do Zé", whatsapp: "(15) 99100-0380", interesse: "teste" });
    expect(ok.success && ok.data).toEqual({ nome: "Ana Souza", negocio: "Barbearia do Zé", whatsapp: "5515991000380", interesse: "teste", plano: null });
    expect(esquemaLeadSite.safeParse({ nome: "Ana", negocio: "X Ltda", whatsapp: "15991000380" }).success).toBe(false);
    expect(esquemaLeadSite.safeParse({ nome: "Ana Souza", negocio: "", whatsapp: "15991000380" }).success).toBe(false);
    expect(esquemaLeadSite.safeParse({ nome: "Ana Souza", negocio: "Loja", whatsapp: "123" }).success).toBe(false);
  });

  it("plano só aceita nome de plano; interesse estranho vira teste", () => {
    const r = esquemaLeadSite.parse({ nome: "Ana Souza", negocio: "Loja", whatsapp: "15991000380", interesse: "hack", plano: "SYN ELITE" });
    expect(r.interesse).toBe("teste");
    expect(r.plano).toBe("SYN ELITE");
    expect(esquemaLeadSite.parse({ nome: "Ana Souza", negocio: "Loja", whatsapp: "15991000380", plano: "<script>" }).plano).toBeNull();
  });

  it("resumo para o time traz interesse, plano e contato", () => {
    const r = esquemaLeadSite.parse({ nome: "Ana Souza", negocio: "Loja Ponto", whatsapp: "15991000380", interesse: "teste", plano: "SYN PRO" });
    const t = resumoDoPedido(r);
    expect(t).toContain("teste grátis de 3 dias");
    expect(t).toContain("SYN PRO");
    expect(t).toContain("(15) 99100-0380");
  });

  it("limite: 5 pedidos por IP por hora e 60 no total", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < MAX_POR_IP_HORA; i++) expect(dentroDoLimite("1.1.1.1", t0 + i)).toBe(true);
    expect(dentroDoLimite("1.1.1.1", t0 + 10)).toBe(false);
    expect(dentroDoLimite("1.1.1.1", t0 + 3600_001 + 10)).toBe(true);
    zerarLimiteSite();
    for (let i = 0; i < MAX_GERAL_HORA; i++) expect(dentroDoLimite(`ip${i}`, t0)).toBe(true);
    expect(dentroDoLimite("outro", t0)).toBe(false);
  });
});

describe("site: pedido vira lead na Operação", () => {
  let db: Db;
  beforeEach(async () => {
    db = await criarDbTeste();
  });
  const pedido = (extra: Partial<Record<string, string>> = {}) =>
    esquemaLeadSite.parse({ nome: "Ana Souza", negocio: "Barbearia do Zé", whatsapp: "(15) 99100-0380", interesse: "teste", ...extra });

  it("cria o lead quente, com tag do site e tarefa para agora (aba Hoje)", async () => {
    const r = await registrarLeadSite(db, pedido({ plano: "SYN ELITE" }));
    expect(r.novo).toBe(true);
    const [l] = await db.select().from(crmContatos).where(eq(crmContatos.id, r.id));
    expect(l).toMatchObject({ empresa: "Barbearia do Zé", responsavel: "Ana Souza", whatsapp: "5515991000380", temperatura: "quente", etapa: "lead_frio", origem: "Site (syngroup.online)" });
    expect(l.tags).toEqual(["site", "teste-gratis"]);
    expect(l.observacoes).toContain("SYN ELITE");
    expect(l.proximoFollowupEm).not.toBeNull();
    const tarefas = await db.select().from(crmTarefas).where(eq(crmTarefas.contatoId, r.id));
    expect(tarefas).toHaveLength(1);
    expect(tarefas[0].titulo).toContain("teste grátis");
    const fila = await filaDeHoje(db);
    expect([...fila.atrasadas, ...fila.hoje].some((t) => t.contatoId === r.id)).toBe(true);
  });

  it("mesmo WhatsApp de novo: não duplica, anota e cria outra tarefa", async () => {
    const a = await registrarLeadSite(db, pedido());
    const b = await registrarLeadSite(db, pedido({ whatsapp: "+55 15 99100-0380", interesse: "conversar" }));
    expect(b).toEqual({ id: a.id, novo: false });
    expect(await db.select().from(crmContatos)).toHaveLength(1);
    const [l] = await db.select().from(crmContatos);
    expect(l.tags).toEqual(["site", "teste-gratis", "quer-conversar"]);
    const notas = await db.select().from(crmInteracoes).where(eq(crmInteracoes.contatoId, a.id));
    expect(notas.some((n) => n.conteudo?.startsWith("Pediu contato de novo"))).toBe(true);
    expect(await db.select().from(crmTarefas)).toHaveLength(2);
  });
});

describe("site: lead esperando contato fica urgente", () => {
  let db: Db;
  beforeEach(async () => {
    db = await criarDbTeste();
  });
  const pedido = (extra: Partial<Record<string, string>> = {}) =>
    esquemaLeadSite.parse({ nome: "Ana Souza", negocio: "Barbearia do Zé", whatsapp: "(15) 99100-0380", interesse: "teste", ...extra });

  it("entra na lista de urgentes (um por lead, mesmo pedindo duas vezes) com o que ele quer", async () => {
    const a = await registrarLeadSite(db, pedido({ plano: "SYN PRO" }), new Date("2026-12-05T13:00:00Z"));
    await registrarLeadSite(db, pedido({ interesse: "conversar" }), new Date("2026-12-05T13:10:00Z"));
    const b = await registrarLeadSite(db, pedido({ nome: "Bia Lima", negocio: "Clínica Bem", whatsapp: "11988887777" }), new Date("2026-12-05T13:05:00Z"));
    const l = await pedidosDoSiteEsperando(db);
    expect(l.map((p) => p.contatoId)).toEqual([a.id, b.id]);
    expect(l[0]).toMatchObject({ nome: "Ana Souza", negocio: "Barbearia do Zé", whatsapp: "5515991000380", interesse: "quer o teste grátis · SYN PRO", repetido: false });
  });

  it("registrar um contato (não anotação) tira da lista; anotação não tira", async () => {
    const a = await registrarLeadSite(db, pedido());
    await registrarInteracao(db, null, a.id, { tipo: "nota", conteudo: "só uma nota" });
    expect(await pedidosDoSiteEsperando(db)).toHaveLength(1);
    await registrarInteracao(db, null, a.id, { tipo: "whatsapp", resultado: "respondeu", proximoPasso: "2026-12-10T10:00" });
    expect(await pedidosDoSiteEsperando(db)).toEqual([]);
  });

  it("“Já chamei” tira da lista, anota na linha do tempo e conta como contato", async () => {
    const a = await registrarLeadSite(db, pedido());
    await marcarPedidoChamado(db, null, a.id);
    expect(await pedidosDoSiteEsperando(db)).toEqual([]);
    const [l] = await db.select().from(crmContatos).where(eq(crmContatos.id, a.id));
    expect(l.ultimoContatoEm).not.toBeNull();
    expect(l.etapa).toBe("primeiro_contato");
    const notas = await db.select().from(crmInteracoes).where(eq(crmInteracoes.contatoId, a.id));
    expect(notas.some((n) => n.conteudo?.includes("Chamou no WhatsApp"))).toBe(true);
    await expect(marcarPedidoChamado(db, null, a.id)).rejects.toThrow("já tinha sido atendido");
  });

  it("textos do grupo: aviso com link do WhatsApp e da ficha; lembrete diz há quanto tempo", async () => {
    const a = await registrarLeadSite(db, pedido({ plano: "SYN ELITE" }), new Date("2026-12-05T13:00:00Z"));
    const [p] = await pedidosDoSiteEsperando(db);
    const t = textoLeadNovo(p);
    expect(t).toContain("LEAD DO SITE");
    expect(t).toContain("*Ana Souza*");
    expect(t).toContain("Barbearia do Zé");
    expect(t).toContain("https://wa.me/5515991000380");
    expect(t).toContain("Quer o teste grátis · SYN ELITE");
    expect(t).toContain("Pediu às 10:00");
    expect(t).toContain(`/operacao?lead=${a.id}`);
    expect(textoLembreteLead(p, new Date("2026-12-05T13:35:00Z"))).toContain("pediu contato pelo site há 35 min");
  });
});
