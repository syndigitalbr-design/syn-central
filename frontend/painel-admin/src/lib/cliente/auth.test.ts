import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { contatos, conversas, mensagens } from "@/db/schema";
import { criarClinica } from "@/lib/clinicas";
import { historicoDoContato } from "@/lib/conversas";
import { criarAcessoCliente, entrarCliente, listarAcessosCliente, redefinirSenhaCliente, removerAcessoCliente, sairCliente, sessaoCliente } from "./auth";
import { contatosCliente, relatorioMes, resumoCliente } from "./dados";

let db: Db;
let alfa: string;
let beta: string;

beforeEach(async () => {
  db = await criarDbTeste();
  alfa = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
  beta = await criarClinica(db, null, { nome: "Beta", nicho: "estetica" });
});

async function contatoCom(clinicaId: string, nome: string) {
  const [c] = await db.insert(contatos).values({ clinicaId, telefone: `55119${Math.floor(Math.random() * 1e8)}`, nome }).returning();
  const [cv] = await db.insert(conversas).values({ clinicaId, contatoId: c.id }).returning();
  await db.insert(mensagens).values({ clinicaId, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: `Oi, aqui é ${nome}`, whatsappId: `W-${Math.random()}` });
  return c.id;
}

describe("painel do cliente: login", () => {
  it("cria, entra, a sessão diz qual clínica, e sai", async () => {
    await criarAcessoCliente(db, null, alfa, { nome: "Dra. Ana", email: " Ana@Alfa.com ", senha: "senha-boa-1" });
    await expect(criarAcessoCliente(db, null, beta, { nome: "X", email: "ana@alfa.com", senha: "senha-boa-1" })).rejects.toThrow(/já tem acesso/);
    await expect(criarAcessoCliente(db, null, alfa, { nome: "X", email: "x@alfa.com", senha: "curta" })).rejects.toThrow(/8/);
    const r = await entrarCliente(db, "ana@alfa.com", "senha-boa-1");
    expect(r.ok).toBe(true);
    const token = (r as { token: string }).token;
    expect(await sessaoCliente(db, token)).toMatchObject({ nome: "Dra. Ana", clinicaId: alfa, clinicaNome: "Alfa" });
    await sairCliente(db, token);
    expect(await sessaoCliente(db, token)).toBeNull();
  });

  it("senha errada 5 vezes bloqueia; trocar a senha derruba as sessões; remover tira o acesso", async () => {
    const id = await criarAcessoCliente(db, null, alfa, { nome: "Ana", email: "ana@alfa.com", senha: "senha-boa-1" });
    for (let i = 0; i < 4; i++) expect(await entrarCliente(db, "ana@alfa.com", "errada")).toEqual({ ok: false, motivo: "invalido" });
    expect(await entrarCliente(db, "ana@alfa.com", "errada")).toEqual({ ok: false, motivo: "bloqueado" });
    expect(await entrarCliente(db, "ana@alfa.com", "senha-boa-1")).toEqual({ ok: false, motivo: "bloqueado" });
    expect(await entrarCliente(db, "ninguem@x.com", "qualquer")).toEqual({ ok: false, motivo: "invalido" });

    await redefinirSenhaCliente(db, null, alfa, id, "senha-nova-2");
    const r = (await entrarCliente(db, "ana@alfa.com", "senha-nova-2")) as { ok: true; token: string };
    expect(r.ok).toBe(true);
    // o admin de outro cliente não mexe neste login
    await expect(removerAcessoCliente(db, null, beta, id)).rejects.toThrow(/não existe/);
    await removerAcessoCliente(db, null, alfa, id);
    expect(await sessaoCliente(db, r.token)).toBeNull();
    expect(await listarAcessosCliente(db, alfa)).toHaveLength(0);
  });
});

describe("painel do cliente: cada clínica só vê o que é dela", () => {
  it("contatos, histórico e números são só da clínica da sessão", async () => {
    const daAlfa = await contatoCom(alfa, "Maria");
    const daBeta = await contatoCom(beta, "João");
    expect((await contatosCliente(db, alfa)).map((c) => c.nome)).toEqual(["Maria"]);
    expect((await contatosCliente(db, beta)).map((c) => c.nome)).toEqual(["João"]);
    // mesmo pedindo o contato da Beta, quem é da Alfa não recebe nada
    expect(await historicoDoContato(db, { tipo: "clinica", id: alfa }, daBeta)).toEqual([]);
    expect((await historicoDoContato(db, { tipo: "clinica", id: alfa }, daAlfa)).map((m) => m.texto)).toEqual(["Oi, aqui é Maria"]);
    expect((await resumoCliente(db, alfa)).hoje.recebidas).toBe(1);
    const mes = new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 7);
    const rel = await relatorioMes(db, alfa, mes);
    expect(rel.metricas.recebidas).toBe(1);
    expect(rel.dias.reduce((t, d) => t + d.recebidas, 0)).toBe(1);
  });
});
