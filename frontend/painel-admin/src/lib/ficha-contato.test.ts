import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { contatos, conversas, eventos, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { blocoDoContato, fichaDoContato, pareceNome } from "./ficha-contato";

let db: Db;
let cli: string;
const AGORA = new Date("2026-12-10T15:00:00Z");

beforeEach(async () => {
  db = await criarDbTeste();
  cli = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
});

async function pessoa(nome: string | null) {
  const [ct] = await db.insert(contatos).values({ clinicaId: cli, telefone: `55119${Math.floor(Math.random() * 1e8)}`, nome }).returning();
  const nova = async (em: string) => {
    await db.update(conversas).set({ status: "encerrada" }).where(eq(conversas.contatoId, ct.id));
    const [cv] = await db.insert(conversas).values({ clinicaId: cli, contatoId: ct.id }).returning();
    await db.insert(mensagens).values({ clinicaId: cli, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "oi", criadaEm: new Date(em) });
    return cv.id;
  };
  return { id: ct.id, nova };
}

describe("quem é a pessoa (a IA não pergunta o nome de quem já conhece)", () => {
  it("parece nome de gente?", () => {
    expect(["Maria", "João Pedro Silva", "Ana Luíza"].map(pareceNome)).toEqual([true, true, true]);
    expect(["🌸", "Loja da Ana", "11 9999-0000", "~", ".", "Studio Bella", null].map(pareceNome)).toEqual([false, false, false, false, false, false, false]);
  });

  it("cliente que já veio: usa o nome que ela deu ao marcar, conta os atendimentos e manda NÃO perguntar o nome", async () => {
    const p = await pessoa("Lu 🌸");
    const antiga = await p.nova("2026-10-01T12:00:00Z");
    await db.insert(eventos).values({ clinicaId: cli, conversaId: antiga, tipo: "agendamento", dados: { nome: "Luciana Prado", inicio: "2026-10-05T13:00:00Z", servico: "Limpeza de pele" } });
    await db.insert(eventos).values({ clinicaId: cli, conversaId: antiga, tipo: "agendamento", dados: { nome: "Luciana Prado", inicio: "2026-11-05T13:00:00Z", servico: "Peeling", cancelado: true } });
    const atual = await p.nova("2026-12-10T14:00:00Z");
    const f = await fichaDoContato(db, cli, p.id, atual, AGORA);
    expect(f).toMatchObject({ nomeConfirmado: "Luciana Prado", atendimentos: 1, conversasAntes: 1 });
    const b = blocoDoContato(f);
    expect(b).toContain("Nome: Luciana Prado (ela mesma informou antes). Chame de Luciana. NÃO pergunte o nome.");
    expect(b).toContain("JÁ É CLIENTE: 1 atendimento, o último em 05/10/2026 (Limpeza de pele)");
  });

  it("primeira conversa com nome de WhatsApp que parece nome: chama pelo nome sem perguntar", async () => {
    const p = await pessoa("Maria Souza");
    const atual = await p.nova("2026-12-10T14:00:00Z");
    const b = blocoDoContato(await fichaDoContato(db, cli, p.id, atual, AGORA));
    expect(b).toContain('Chame de Maria com naturalidade. NÃO pergunte "qual é o seu nome?"');
    expect(b).toContain("Primeira conversa com a empresa.");
  });

  it("apelido no WhatsApp: não chama assim; pergunta de leve só se precisar", async () => {
    const p = await pessoa("Loja da Ana");
    const atual = await p.nova("2026-12-10T14:00:00Z");
    expect(blocoDoContato(await fichaDoContato(db, cli, p.id, atual, AGORA))).toContain('No WhatsApp aparece "Loja da Ana" (parece apelido ou nome de empresa: não chame assim)');
  });
});
