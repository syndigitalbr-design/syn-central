import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import {
  clinicaWhatsapp,
  contatos,
  conversas,
  mensagens,
  metaGastos,
} from "@/db/schema";
import { criarClinica } from "../clinicas";
import { salvarChave } from "../integracoes/chaves";
import {
  diaDoPonto,
  limiteDoNivel,
  numerosDoCliente,
  resumirGastos,
  resumoMetaSyn,
  sincronizarGastosMeta,
} from "./meta-gastos";

let db: Db;
let id: string;
let pedidos: string[] = [];
let pontos: unknown[] = [];
beforeEach(async () => {
  db = await criarDbTeste();
  id = await criarClinica(db, null, { nome: "Sorriso", nicho: "odonto" });
  await salvarChave(db, null, "META_TOKEN", "EAAtoken123");
  pedidos = [];
  pontos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL) => {
      const u = String(url);
      pedidos.push(u);
      if (u.includes("fields=currency"))
        return new Response(JSON.stringify({ currency: "USD" }));
      return new Response(
        JSON.stringify({
          pricing_analytics: { data: [{ data_points: pontos }] },
        }),
      );
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const unix = (iso: string) => Date.parse(iso) / 1000;

describe("números e gastos do WhatsApp (etapa 6)", () => {
  it("limite da Meta a partir do nível", () => {
    expect(limiteDoNivel("TIER_250")).toBe(250);
    expect(limiteDoNivel("TIER_1K")).toBe(1000);
    expect(limiteDoNivel("TIER_100K")).toBe(100_000);
    expect(limiteDoNivel("TIER_UNLIMITED")).toBeNull();
    expect(limiteDoNivel(null)).toBeUndefined();
  });

  it("dia do ponto = meio do intervalo (a Meta fecha o dia no fuso dela)", () => {
    expect(
      diaDoPonto(unix("2026-12-02T08:00:00Z"), unix("2026-12-03T08:00:00Z")),
    ).toBe("2026-12-02");
  });

  it("resumo: mês, hoje, média, previsão, maior dia, pagas × grátis, por categoria, média dos meses fechados", () => {
    const agora = new Date("2026-12-10T15:00:00Z");
    const l = (
      dia: string,
      categoria: string,
      tipo: string,
      volume: number,
      custo: number,
    ) => ({ dia, telefone: "1", categoria, tipo, volume, custo });
    const r = resumirGastos(
      [
        l("2026-12-10", "UTILITY", "REGULAR", 10, 0.1),
        l("2026-12-03", "MARKETING", "REGULAR", 4, 0.4),
        l("2026-12-03", "SERVICE", "FREE_CUSTOMER_SERVICE", 50, 0),
        l("2026-11-20", "MARKETING", "REGULAR", 30, 3),
      ],
      agora,
    );
    expect(r.gastoMes).toBeCloseTo(0.5);
    expect(r.gastoHoje).toBeCloseTo(0.1);
    expect(r.mediaDiaMes).toBeCloseTo(0.05);
    expect(r.previsaoMes).toBeCloseTo(0.05 * 31);
    expect(r.diaMaiorGasto).toEqual({ dia: "2026-12-03", custo: 0.4 });
    expect(r.pagasMes).toBe(14);
    expect(r.gratisMes).toBe(50);
    expect(r.porCategoria[0].categoria).toBe("MARKETING");
    expect(r.mediaMensal).toBeCloseTo(3);
    expect(r.porDia).toHaveLength(30);
    expect(r.porDia.at(-1)?.dia).toBe("2026-12-10");
  });

  it("copia da Meta, soma pedaços do mesmo dia e o cliente vê os gastos do número dele", async () => {
    await db
      .update(clinicaWhatsapp)
      .set({
        conexao: "meta",
        metaNumero: "+1 555-159-4932",
        metaLimite: "TIER_250",
        metaPhoneNumberId: "PN1",
      })
      .where(eq(clinicaWhatsapp.clinicaId, id));
    // meio-dia de Brasília: na noite do último dia do mês, a Meta (UTC) já está no mês seguinte e o teste falhava
    const agora = new Date(`${new Date().toISOString().slice(0, 10)}T15:00:00Z`);
    const fim = Math.floor(agora.getTime() / 1000);
    const ini = fim - 3600;
    pontos = [
      {
        start: ini,
        end: fim,
        phone_number: "15551594932",
        pricing_category: "MARKETING",
        pricing_type: "REGULAR",
        volume: 2,
        cost: 0.125,
      },
      {
        start: ini,
        end: fim,
        phone_number: "15551594932",
        pricing_category: "MARKETING",
        pricing_type: "REGULAR",
        volume: 1,
        cost: 0.0625,
      },
      {
        start: ini,
        end: fim,
        phone_number: "15550000000",
        pricing_category: "UTILITY",
        pricing_type: "REGULAR",
        volume: 1,
        cost: 0.01,
      },
    ];
    const s = await sincronizarGastosMeta(db, { agora, forcar: true });
    expect(s).toMatchObject({ moeda: "USD" });
    expect(pedidos.some((u) => u.includes("pricing_analytics.start("))).toBe(
      true,
    );
    expect((await db.select().from(metaGastos)).length).toBe(2);
    // um contato recebeu modelo nas últimas 24 h: conta no limite
    const [ct] = await db
      .insert(contatos)
      .values({ clinicaId: id, telefone: "5511999990000" })
      .returning();
    const [cv] = await db
      .insert(conversas)
      .values({ clinicaId: id, contatoId: ct.id })
      .returning();
    await db
      .insert(mensagens)
      .values({
        clinicaId: id,
        conversaId: cv.id,
        direcao: "saida",
        origem: "ia",
        texto: "lembrete",
        modelo: "syn_lembrete_horario",
        criadaEm: agora,
      });
    const n = await numerosDoCliente(db, id, agora);
    expect(n.conversas).toBe(1);
    expect(n.meta?.pagasMes).toBe(3);
    expect(n.meta?.restantes).toBe(249);
    const syn = await resumoMetaSyn(db, agora);
    expect(syn.clientes[0]).toMatchObject({ nome: "Sorriso", pagasMes: 3 });
    expect(syn.clientes[0].marketing).toBeCloseTo(0.1875);
    expect(syn.semCliente).toBeCloseTo(0.01);
  });

  it("cliente na Evolution: só as conversas, sem gastos", async () => {
    const n = await numerosDoCliente(db, id);
    expect(n.meta).toBeNull();
    expect(n.porDia).toHaveLength(30);
  });
});
