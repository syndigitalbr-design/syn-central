import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { contatos, conversas, mensagens } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { exportarConversas } from "./exportar-conversas";

let db: Db;
let cli: string;
let outra: string;

async function contato(clinicaId: string, telefone: string, nome: string | null, falas: [string, "paciente" | "ia" | "humano", string, string?][]) {
  const [ct] = await db.insert(contatos).values({ clinicaId, telefone, nome }).returning();
  const [cv] = await db.insert(conversas).values({ clinicaId, contatoId: ct.id }).returning();
  for (const [em, origem, texto, autorNome] of falas)
    await db.insert(mensagens).values({ clinicaId, conversaId: cv.id, direcao: origem === "paciente" ? "entrada" : "saida", origem, texto, autorNome, criadaEm: new Date(em) });
  return ct.id;
}

beforeEach(async () => {
  db = await criarDbTeste();
  cli = await criarClinica(db, null, { nome: "Bella Estética", nicho: "estetica" });
  outra = await criarClinica(db, null, { nome: "Outra", nicho: "estetica" });
});

describe("exportar conversas", () => {
  it("texto: dia, hora (Brasília), nome de quem escreveu; só contatos do próprio cliente", async () => {
    const maria = await contato(cli, "5511999990000", "Maria", [
      ["2026-12-01T13:00:00Z", "paciente", "Oi, quanto custa a limpeza?"],
      ["2026-12-01T13:01:00Z", "ia", "R$ 150, quer agendar?"],
      ["2026-12-02T12:30:00Z", "humano", "Bom dia, Maria!"],
    ]);
    const grupo = await contato(cli, "120363001@g.us", "Equipe", [["2026-12-01T15:00:00Z", "paciente", "Chegou paciente", "Ana"]]);
    const deOutra = await contato(outra, "5511888880000", "Segredo", [["2026-12-01T13:00:00Z", "paciente", "não pode sair"]]);
    const r = await exportarConversas(db, { tipo: "clinica", id: cli }, "Bella Estética", [maria, grupo, deOutra], "txt", new Date("2026-12-10T18:00:00Z"));
    expect(r.contatos).toBe(2);
    expect(r.mensagens).toBe(4);
    expect(r.nomeArquivo).toBe("conversas-bella-estetica-2026-12-10.txt");
    expect(r.conteudo).toContain("CONTATO 1 de 2: Maria · (11) 99999-0000");
    expect(r.conteudo).toContain("--- terça-feira, 01/12/2026 ---");
    expect(r.conteudo).toContain("[10:00] Maria: Oi, quanto custa a limpeza?");
    expect(r.conteudo).toContain("[10:01] IA: R$ 150, quer agendar?");
    expect(r.conteudo).toContain("[09:30] Atendente (humano): Bom dia, Maria!");
    expect(r.conteudo).toContain("GRUPO 2 de 2: Equipe");
    expect(r.conteudo).toContain("[12:00] Ana: Chegou paciente");
    expect(r.conteudo).not.toContain("Segredo");
    expect(r.conteudo).not.toContain("não pode sair");
  });

  it("json: dados estruturados por contato", async () => {
    const maria = await contato(cli, "5511999990000", "Maria", [["2026-12-01T13:00:00Z", "paciente", "Oi"]]);
    const r = await exportarConversas(db, { tipo: "clinica", id: cli }, "Bella", [maria], "json");
    const j = JSON.parse(r.conteudo);
    expect(j.contatos[0]).toMatchObject({ nome: "Maria", grupo: false, totalMensagens: 1, mensagens: [{ quem: "Maria", papel: "cliente", texto: "Oi", dataHora: "2026-12-01T13:00:00.000Z" }] });
  });
});
