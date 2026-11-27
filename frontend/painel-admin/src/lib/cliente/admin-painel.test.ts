import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { criarClinica } from "@/lib/clinicas";
import { criarAcessoCliente, entrarCliente, sessaoCliente } from "./auth";
import {
  adminDoPainel,
  alterarLoginAdminPainel,
  clinicaDoAdminPainel,
  criarAdminPainel,
  escolherClinicaAdminPainel,
  listarAdminsPainel,
  listarTodosAcessosCliente,
  redefinirSenhaAdminPainel,
  removerAdminPainel,
} from "./admin-painel";

let db: Db;
let alfa: string;
let beta: string;

beforeEach(async () => {
  db = await criarDbTeste();
  alfa = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
  beta = await criarClinica(db, null, { nome: "Beta", nicho: "estetica" });
});

describe("administrador do painel do cliente", () => {
  it("senha de no mínimo 12 caracteres: ele vê todos os clientes (auditoria 27/11/2026)", async () => {
    await expect(criarAdminPainel(db, null, { nome: "M", login: "m", senha: "curta12345" })).rejects.toThrow(/12 caracteres/);
    const id = await criarAdminPainel(db, null, { nome: "M", login: "m", senha: "segredo-forte-123" });
    await expect(redefinirSenhaAdminPainel(db, null, id, "curta12345")).rejects.toThrow(/12 caracteres/);
  });

  it("login livre (até '.'), entra, escolhe o cliente, vê como ele e troca de cliente", async () => {
    await criarAdminPainel(db, null, { nome: "Matheus", login: " . ", senha: "segredo-forte-123" });
    expect((await listarAdminsPainel(db)).map((a) => a.login)).toEqual(["."]);

    const r = await entrarCliente(db, ".", "segredo-forte-123");
    expect(r.ok).toBe(true);
    const token = r.ok ? r.token : "";
    // ainda não escolheu: não é um cliente logado, mas é um administrador
    expect(await sessaoCliente(db, token)).toBeNull();
    expect(await clinicaDoAdminPainel(db, token)).toMatchObject({ nome: "Matheus", clinicaId: null });

    await escolherClinicaAdminPainel(db, token, alfa);
    expect(await sessaoCliente(db, token)).toMatchObject({ clinicaId: alfa, clinicaNome: "Alfa", nome: "Matheus", admin: true });
    await escolherClinicaAdminPainel(db, token, beta);
    expect((await sessaoCliente(db, token))?.clinicaId).toBe(beta);
    await expect(escolherClinicaAdminPainel(db, token, "00000000-0000-0000-0000-000000000000")).rejects.toThrow(/não encontrado/);
  });

  it("senha errada não entra; login repetido ou igual a e-mail de cliente é recusado; trocar a senha e remover derrubam a sessão", async () => {
    await criarAcessoCliente(db, null, alfa, { nome: "Ana", email: "ana@alfa.test", senha: "senhaAna123" });
    const id = await criarAdminPainel(db, null, { nome: "Breno", login: "breno", senha: "segredo-forte-123" });
    // só pode haver UM administrador
    await expect(criarAdminPainel(db, null, { nome: "X", login: "outro", senha: "segredo-forte-123" })).rejects.toThrow(/Só pode haver um/);
    // trocar o login: não pode repetir o e-mail de um cliente, nem ficar vazio
    await expect(alterarLoginAdminPainel(db, null, id, { login: "ana@alfa.test" })).rejects.toThrow(/já existe/);
    await expect(alterarLoginAdminPainel(db, null, id, { login: "  " })).rejects.toThrow(/login/);
    // o cliente continua entrando normalmente pelo e-mail
    const cli = await entrarCliente(db, "ana@alfa.test", "senhaAna123");
    expect(cli.ok && (await sessaoCliente(db, cli.token))?.admin).toBeFalsy();

    expect((await entrarCliente(db, "breno", "errada!!")).ok).toBe(false);
    // os dois sócios entram com o MESMO login, ao mesmo tempo
    const r = await entrarCliente(db, "breno", "segredo-forte-123");
    const outro = await entrarCliente(db, "breno", "segredo-forte-123");
    expect(r.ok && outro.ok).toBe(true);
    const token = r.ok ? r.token : "";
    await alterarLoginAdminPainel(db, null, id, { login: "Syn" });
    expect((await adminDoPainel(db))?.login).toBe("syn");
    await alterarLoginAdminPainel(db, null, id, { login: "breno" });
    await escolherClinicaAdminPainel(db, token, alfa);
    await redefinirSenhaAdminPainel(db, null, id, "novaSenha-forte-123");
    expect(await sessaoCliente(db, token)).toBeNull();
    const r2 = await entrarCliente(db, "breno", "novaSenha-forte-123");
    expect(r2.ok).toBe(true);
    await removerAdminPainel(db, null, id);
    expect(await clinicaDoAdminPainel(db, r2.ok ? r2.token : "")).toBeNull();
    expect((await entrarCliente(db, "breno", "novaSenha-forte-123")).ok).toBe(false);
  });

  it("e-mail de cliente não pode ser igual a um login de administrador", async () => {
    await criarAdminPainel(db, null, { nome: "M", login: "dono@syn.test", senha: "segredo-forte-123" });
    await expect(criarAcessoCliente(db, null, alfa, { nome: "Ana", email: "dono@syn.test", senha: "senhaAna123" })).rejects.toThrow(/já/);
  });

  it("lista central dos logins de clientes, com o nome do cliente", async () => {
    await criarAcessoCliente(db, null, alfa, { nome: "Ana", email: "ana@alfa.test", senha: "senhaAna123" });
    await criarAcessoCliente(db, null, beta, { nome: "Bia", email: "bia@beta.test", senha: "senhaBia123" });
    const l = await listarTodosAcessosCliente(db);
    expect(l.map((x) => [x.email, x.clinicaNome])).toEqual([
      ["ana@alfa.test", "Alfa"],
      ["bia@beta.test", "Beta"],
    ]);
  });
});
