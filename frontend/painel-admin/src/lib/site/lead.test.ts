import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { crmContatos, crmInteracoes, crmTarefas } from "@/db/schema";
import { criarDbTeste } from "@/db/teste";
import { filaDeHoje } from "../crm-hoje";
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
