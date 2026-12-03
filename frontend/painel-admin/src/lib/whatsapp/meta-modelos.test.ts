import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { eq } from "drizzle-orm";
import {
  clinicaIa,
  clinicaWhatsapp,
  contatos,
  conversas,
  enviosIa,
  mensagens,
} from "@/db/schema";
import { rodarCarteiro } from "../carteiro-ia";
import { criarClinica } from "../clinicas";
import { salvarChave } from "../integracoes/chaves";
import {
  barradasPelaJanela,
  criarModelo,
  criarModelosProntos,
  dentroDaJanela,
  escolherModelo,
  listarModelos,
  modeloAprovado,
  modelosDoCliente,
} from "./meta-modelos";

type Pedido = {
  url: string;
  metodo: string;
  corpo: Record<string, unknown> | null;
};
let pedidos: Pedido[] = [];
let naMeta: {
  id: string;
  name: string;
  status: string;
  language: string;
  category: string;
}[] = [];

let db: Db;
let id: string;
beforeEach(async () => {
  db = await criarDbTeste();
  id = await criarClinica(db, null, { nome: "Sorriso", nicho: "odonto" });
  await salvarChave(db, null, "META_TOKEN", "EAAtoken123");
  pedidos = [];
  naMeta = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL, init?: RequestInit) => {
      const p = {
        url: String(url),
        metodo: init?.method ?? "GET",
        corpo: init?.body ? JSON.parse(String(init.body)) : null,
      };
      pedidos.push(p);
      if (p.metodo === "GET" && p.url.includes("message_templates"))
        return new Response(JSON.stringify({ data: naMeta }), { status: 200 });
      if (p.url.includes("/messages"))
        return new Response(JSON.stringify({ messages: [{ id: "wamid.X" }] }), {
          status: 200,
        });
      return new Response(JSON.stringify({ id: "T1", success: true }), {
        status: 200,
      });
    }),
  );
  await listarModelos(db, true); // zera o cache entre os testes
});
afterEach(() => vi.unstubAllGlobals());

async function conversa() {
  const [ct] = await db
    .insert(contatos)
    .values({ clinicaId: id, telefone: "5511999990000", nome: "Maria" })
    .returning();
  const [cv] = await db
    .insert(conversas)
    .values({ clinicaId: id, contatoId: ct.id })
    .returning();
  return cv.id;
}

describe("janela de 24 h e modelos (etapa 5)", () => {
  it("dentro da janela só se o CONTATO escreveu há menos de 24 h", async () => {
    const cv = await conversa();
    const agora = new Date("2026-12-03T12:00:00Z");
    expect(await dentroDaJanela(db, cv, agora)).toBe(false);
    await db
      .insert(mensagens)
      .values({
        clinicaId: id,
        conversaId: cv,
        direcao: "saida",
        origem: "ia",
        texto: "oi",
        criadaEm: new Date("2026-12-03T11:00:00Z"),
      });
    expect(await dentroDaJanela(db, cv, agora)).toBe(false); // mensagem nossa não abre a janela
    await db
      .insert(mensagens)
      .values({
        clinicaId: id,
        conversaId: cv,
        direcao: "entrada",
        origem: "paciente",
        texto: "oi",
        criadaEm: new Date("2026-12-02T13:00:00Z"),
      });
    expect(await dentroDaJanela(db, cv, agora)).toBe(true);
    expect(await dentroDaJanela(db, cv, new Date("2026-12-03T13:30:00Z"))).toBe(
      false,
    );
  });

  it("criar modelo: valida o nome e pede um exemplo para cada campo", async () => {
    await expect(
      criarModelo(db, null, {
        nome: "Lembrete X",
        categoria: "UTILITY",
        texto: "Olá {{1}}, tudo bem?",
      }),
    ).rejects.toThrow(/minúsculas/);
    await expect(
      criarModelo(db, null, {
        nome: "lembrete_x",
        categoria: "UTILITY",
        texto: "Olá {{1}}, horário {{2}}.",
        exemplo: ["Maria"],
      }),
    ).rejects.toThrow(/2 campos/);
    await criarModelo(db, null, {
      nome: "lembrete_x",
      categoria: "UTILITY",
      texto: "Olá {{1}}, horário {{2}}.",
      exemplo: ["Maria", "09:00"],
    });
    const post = pedidos.find((p) => p.metodo === "POST")!;
    expect(post.corpo).toMatchObject({
      name: "lembrete_x",
      category: "UTILITY",
      language: "pt_BR",
    });
    expect(JSON.stringify(post.corpo)).toContain(
      '"body_text":[["Maria","09:00"]]',
    );
  });

  it("modelos prontos: cria só os que faltam", async () => {
    naMeta = [
      {
        id: "1",
        name: "syn_lembrete_horario",
        status: "APPROVED",
        language: "pt_BR",
        category: "UTILITY",
      },
    ];
    expect(await criarModelosProntos(db, null)).toEqual([
      "syn_retomar_conversa",
    ]);
  });

  it("cada cliente usa o pronto da SYN até escolher outro; só vale se estiver aprovado", async () => {
    expect((await modelosDoCliente(db, id)).lembrete).toBe(
      "syn_lembrete_horario",
    );
    naMeta = [
      {
        id: "1",
        name: "syn_lembrete_horario",
        status: "PENDING",
        language: "pt_BR",
        category: "UTILITY",
      },
      {
        id: "2",
        name: "meu_lembrete",
        status: "APPROVED",
        language: "pt_BR",
        category: "UTILITY",
      },
    ];
    await listarModelos(db, true);
    expect(await modeloAprovado(db, id, "lembrete")).toBeNull();
    await escolherModelo(db, null, id, "lembrete", "meu_lembrete");
    expect(await modeloAprovado(db, id, "lembrete")).toEqual({
      nome: "meu_lembrete",
      idioma: "pt_BR",
    });
    expect((await modelosDoCliente(db, id)).followup).toBe(
      "syn_retomar_conversa",
    );
  });

  it("conta as mensagens barradas pela janela nas últimas 24 h (aviso no Início)", async () => {
    const cv = await conversa();
    const agora = new Date();
    await db.insert(enviosIa).values([
      {
        clinicaId: id,
        conversaId: cv,
        ordem: 0,
        texto: "a",
        iniciarEm: agora,
        digitarMs: 0,
        status: "cancelada" as const,
        motivo:
          "fora das 24 h da Meta e sem modelo aprovado para esta mensagem",
      },
      {
        clinicaId: id,
        conversaId: cv,
        ordem: 0,
        texto: "b",
        iniciarEm: agora,
        digitarMs: 0,
        status: "cancelada" as const,
        motivo: "horário cancelado",
      },
    ]);
    expect(await barradasPelaJanela(db, agora)).toBe(1);
  });

  it("carteiro: lembrete fora das 24 h na Meta sai como modelo aprovado; sem modelo, não sai", async () => {
    await db
      .update(clinicaIa)
      .set({ modoResposta: "ia" })
      .where(eq(clinicaIa.clinicaId, id));
    await db
      .update(clinicaWhatsapp)
      .set({ conexao: "meta", status: "conectado", metaPhoneNumberId: "PN1" })
      .where(eq(clinicaWhatsapp.clinicaId, id));
    const cv = await conversa();
    const agora = new Date();
    const deps = {
      evo: async () => {
        throw new Error("não usa Evolution");
      },
      agora: () => agora,
    };
    const lembrete = (texto: string) => ({
      clinicaId: id,
      conversaId: cv,
      ordem: 0,
      texto,
      iniciarEm: new Date(agora.getTime() - 1000),
      digitarMs: 0,
      modelo: {
        tipo: "lembrete" as const,
        variaveis: ["Maria", "Limpeza", "sáb 05/12 às 09:00", "Sorriso"],
      },
    });
    const [a] = await db
      .insert(enviosIa)
      .values(lembrete("lembrete 1"))
      .returning();
    await rodarCarteiro(db, deps, true);
    const [x] = await db.select().from(enviosIa).where(eq(enviosIa.id, a.id));
    expect(x.status).toBe("cancelada");
    expect(x.motivo).toMatch(/sem modelo aprovado/);
    expect(pedidos.some((p) => p.url.includes("/messages"))).toBe(false);

    naMeta = [
      {
        id: "1",
        name: "syn_lembrete_horario",
        status: "APPROVED",
        language: "pt_BR",
        category: "UTILITY",
      },
    ];
    await listarModelos(db, true);
    const [b] = await db
      .insert(enviosIa)
      .values(lembrete("lembrete 2"))
      .returning();
    await rodarCarteiro(db, deps, true);
    const [y] = await db.select().from(enviosIa).where(eq(enviosIa.id, b.id));
    expect(y.status).toBe("enviada");
    const envio = pedidos.find((p) => p.url.includes("/messages"))!;
    expect(envio.corpo).toMatchObject({
      type: "template",
      template: { name: "syn_lembrete_horario" },
    });
  });
});
