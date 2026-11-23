import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicas, clinicaTelegram, clinicaWhatsapp, contatos, conversas, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";

/**
 * Testa o arquivo do contrato (docs/specs/contrato-n8n.sql) do jeito que o n8n vai usar:
 * conectado como n8n_app, só com as permissões do bloco @permissoes.
 */
const ARQUIVO = join(process.cwd(), "..", "..", "docs", "specs", "contrato-n8n.sql");
const blocos = Object.fromEntries(
  readFileSync(ARQUIVO, "utf8")
    .split(/^-- @/m)
    .slice(1)
    .map((b) => {
      const [nome, ...resto] = b.split("\n");
      return [nome.trim(), resto.join("\n").trim()];
    }),
) as Record<"permissoes" | "identificar" | "gravar_mensagem" | "marcar_resposta_da_ia" | "ia_pode_responder", string>;

const GRUPO_TESTE = "120363413697043116@g.us"; // grupo "SYN | Teste IA" (criado pela migration 0007)
const RECURSO_GRUPO = "00000000-0000-4000-8000-00000000c002";

type Cliente = {
  query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>;
  exec: (sql: string) => Promise<unknown>;
};

let db: Db;
let pg: Cliente;
let clinica: string;

/** Roda como n8n_app (e volta a ser o dono do banco no fim). */
async function comoN8n<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  await pg.exec("SET ROLE n8n_app");
  try {
    return (await pg.query<T>(sql, params)).rows;
  } finally {
    await pg.exec("RESET ROLE");
  }
}

type Gravada = { mensagem_id: string | null; contato_id: string; conversa_id: string; ia_contato: boolean };
const gravar = (p: {
  dono: ["clinica" | "recurso", string];
  telefone: string;
  nome?: string;
  id: string;
  direcao?: "entrada" | "saida";
  origem?: "paciente" | "ia" | "humano";
  texto: string;
  autorNome?: string;
  autorNumero?: string;
  quando?: string;
}) =>
  comoN8n<Gravada>(blocos.gravar_mensagem, [
    p.dono[0], p.dono[1], p.telefone, p.nome ?? "", p.id, p.direcao ?? "entrada", p.origem ?? "paciente",
    p.texto, p.autorNome ?? "", p.autorNumero ?? "", p.quando ?? "",
  ]).then((r) => r[0]);

beforeEach(async () => {
  db = await criarDbTeste();
  pg = (db as unknown as { $client: Cliente }).$client;
  await pg.exec("CREATE ROLE n8n_app LOGIN");
  await pg.exec(blocos.permissoes);
  clinica = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
  await db.update(clinicaWhatsapp).set({ instancia: "syn-bella" }).where(eq(clinicaWhatsapp.clinicaId, clinica));
});

describe("contrato n8n: identificar", () => {
  it("grupo SYN | Teste IA → recurso do Controle (mesmo vindo da syn-teste)", async () => {
    const [d] = await comoN8n<{ dono_tipo: string; dono_id: string; ia_geral: boolean }>(blocos.identificar, ["syn-teste", GRUPO_TESTE, "false"]);
    expect(d).toMatchObject({ dono_tipo: "recurso", dono_id: RECURSO_GRUPO, ia_geral: false });
  });

  it("instância de cliente → cliente, com as regras", async () => {
    const [d] = await comoN8n<{ dono_tipo: string; dono_id: string; pausa_humana_minutos: number }>(blocos.identificar, ["syn-bella", "5511999990000@s.whatsapp.net", "false"]);
    expect(d).toMatchObject({ dono_tipo: "clinica", dono_id: clinica, pausa_humana_minutos: 120 });
  });

  it("cliente na lixeira ou instância desconhecida → ninguém (não grava)", async () => {
    await db.update(clinicas).set({ excluidaEm: new Date() }).where(eq(clinicas.id, clinica));
    expect(await comoN8n(blocos.identificar, ["syn-bella", "5511999990000@s.whatsapp.net", "false"])).toEqual([]);
    expect(await comoN8n(blocos.identificar, ["nao-existe", "x@s.whatsapp.net", "false"])).toEqual([]);
  });
});

type Identificado = { dono_tipo: string; modo_resposta: string; ia_geral: boolean; ignorar: boolean; mensagem_teste: string | null; numeros_teste: string[] };
const identificar = (jid: string, doCelular = false) =>
  comoN8n<Identificado>(blocos.identificar, ["syn-bella", jid, String(doCelular)]).then((r) => r[0]);

describe("contrato n8n: modo de resposta", () => {
  it("começa desligado: grava tudo, não responde", async () => {
    expect(await identificar("5511999990000@s.whatsapp.net")).toMatchObject({ modo_resposta: "desligado", ia_geral: false, ignorar: false });
  });

  it("modo teste devolve a mensagem fixa; sem lista de números, processa todo mundo", async () => {
    await db.update(clinicaIa).set({ modoResposta: "teste" }).where(eq(clinicaIa.clinicaId, clinica));
    const d = await identificar("5521988887777@s.whatsapp.net");
    expect(d).toMatchObject({ modo_resposta: "teste", ia_geral: true, ignorar: false });
    expect(d.mensagem_teste).toBe("Olá! Esta é uma resposta de teste da SYN. Recebemos sua mensagem.");
  });

  it("teste com “Responder só estes números”: o resto é ignorado por completo", async () => {
    await db.update(clinicaIa).set({ modoResposta: "teste", numerosTeste: ["5511999990000"] }).where(eq(clinicaIa.clinicaId, clinica));
    expect((await identificar("5511999990000@s.whatsapp.net")).ignorar).toBe(false); // o número liberado
    expect((await identificar("551199990000@s.whatsapp.net")).ignorar).toBe(false); // o mesmo, sem o 9
    expect((await identificar("5521988887777@s.whatsapp.net")).ignorar).toBe(true); // outro número
    expect((await identificar("5511999990000@s.whatsapp.net", true)).ignorar).toBe(true); // enviada pelo celular conectado
    expect((await identificar("120363000000000000@g.us")).ignorar).toBe(true); // grupo
  });

  it("lista vale só no modo teste (desligado e IA não ignoram)", async () => {
    await db.update(clinicaIa).set({ modoResposta: "desligado", numerosTeste: ["5511999990000"] }).where(eq(clinicaIa.clinicaId, clinica));
    expect((await identificar("5521988887777@s.whatsapp.net")).ignorar).toBe(false);
  });

  it("cliente sem Telegram continua sendo encontrado (LEFT JOIN)", async () => {
    await db.delete(clinicaTelegram).where(eq(clinicaTelegram.clinicaId, clinica));
    expect(await identificar("5511999990000@s.whatsapp.net")).toMatchObject({ dono_tipo: "clinica" });
  });

  it("n8n pode desligar o atendimento quando o gasto estoura o limite", async () => {
    await comoN8n("UPDATE clinica_ia SET modo_resposta = 'desligado', ligada = false WHERE clinica_id = $1", [clinica]);
  });
});

describe("contrato n8n: gravar mensagem", () => {
  it("cria contato e conversa; a mesma mensagem duas vezes não duplica", async () => {
    const m = { dono: ["clinica", clinica] as ["clinica", string], telefone: "5511999990000", nome: "Maria", id: "WA-1", texto: "Oi!" };
    const a = await gravar(m);
    const b = await gravar(m);
    expect(a.mensagem_id).toBeTruthy();
    expect(b.mensagem_id).toBeNull(); // já existia
    expect(b.contato_id).toBe(a.contato_id);
    expect(a.ia_contato).toBe(true);
    expect(await db.select().from(mensagens)).toHaveLength(1);
    expect(await db.select().from(contatos)).toHaveLength(1);
  });

  it("mensagens seguintes entram na mesma conversa aberta; o nome do contato atualiza", async () => {
    const dono = ["clinica", clinica] as ["clinica", string];
    const a = await gravar({ dono, telefone: "5511999990000", id: "WA-1", texto: "Oi" });
    const b = await gravar({ dono, telefone: "5511999990000", nome: "Maria Souza", id: "WA-2", direcao: "saida", origem: "ia", texto: "🤖 Olá!" });
    expect(b.conversa_id).toBe(a.conversa_id);
    expect(await db.select().from(conversas)).toHaveLength(1);
    const [c] = await db.select().from(contatos);
    expect(c.nome).toBe("Maria Souza");
  });

  it("grupo do Controle: guarda quem escreveu", async () => {
    const r = await gravar({
      dono: ["recurso", RECURSO_GRUPO], telefone: GRUPO_TESTE, nome: "SYN | Teste IA", id: "WA-G1",
      texto: "Testando", autorNome: "Breno - Socio", autorNumero: "5511988887777", quando: "2026-11-19T12:00:00-03:00",
    });
    const [m] = await db.select().from(mensagens).where(eq(mensagens.id, r.mensagem_id!));
    expect(m).toMatchObject({ recursoId: RECURSO_GRUPO, clinicaId: null, autorNome: "Breno - Socio", autorNumero: "5511988887777" });
    expect(m.criadaEm.toISOString()).toBe("2026-11-19T15:00:00.000Z");
  });

  it("resposta da IA que chegou antes como 'humano' é corrigida", async () => {
    await gravar({ dono: ["clinica", clinica], telefone: "5511999990000", id: "WA-9", direcao: "saida", origem: "humano", texto: "🤖 Oi" });
    await comoN8n(blocos.marcar_resposta_da_ia, ["WA-9"]);
    const [m] = await db.select().from(mensagens);
    expect(m.origem).toBe("ia");
  });

  it("IA desligada no contato aparece para o n8n", async () => {
    const a = await gravar({ dono: ["clinica", clinica], telefone: "5511999990000", id: "WA-1", texto: "Oi" });
    await db.update(contatos).set({ iaLigada: false }).where(eq(contatos.id, a.contato_id));
    const [r] = await comoN8n<{ ia_contato: boolean }>(blocos.ia_pode_responder, [a.contato_id]);
    expect(r.ia_contato).toBe(false);
    expect((await gravar({ dono: ["clinica", clinica], telefone: "5511999990000", id: "WA-2", texto: "?" })).ia_contato).toBe(false);
  });
});

describe("contrato n8n: só as permissões necessárias", () => {
  it("não lê acessos, sessões nem chaves de API", async () => {
    for (const tabela of ["admins", "sessoes", "integracoes", "auditoria", "lancamentos"]) {
      await expect(comoN8n(`SELECT 1 FROM ${tabela} LIMIT 1`)).rejects.toThrow(/permission denied/);
    }
  });

  it("não liga/desliga a IA de um contato (isso é do painel) nem apaga mensagens", async () => {
    await expect(comoN8n("UPDATE contatos SET ia_ligada = true")).rejects.toThrow(/permission denied/);
    await expect(comoN8n("DELETE FROM mensagens")).rejects.toThrow(/permission denied/);
    await expect(comoN8n("UPDATE recursos_controle SET ia_ligada = true")).rejects.toThrow(/permission denied/);
  });

  it("contato sem dono (nem cliente nem Controle) é recusado pelo banco", async () => {
    await expect(db.insert(contatos).values({ telefone: "1" })).rejects.toThrow();
  });
});
