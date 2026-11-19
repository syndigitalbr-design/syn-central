import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { criarAdmin } from "./admins";
import { criarAcesso, EMAIL_DONO, listarAcessos, mudarPapel, redefinirSenhaDeOutro, removerAcesso } from "./acessos";
import { entrarComSenha, sessaoAtual, trocarSenha } from "./servico";

const T0 = new Date("2026-11-18T12:00:00Z");
let db: Db;
let dono: string;

const novo = {
  nome: "Breno",
  email: "Breno.Socio@gmail.com",
  emailConfirmacao: "breno.socio@gmail.com ",
  senha: "Senha-Do-Breno-1",
  senhaConfirmacao: "Senha-Do-Breno-1",
};

beforeEach(async () => {
  db = await criarDbTeste();
  ({ id: dono } = await criarAdmin(db, { nome: "Matheus", email: EMAIL_DONO, senha: "Senha-Do-Dono-1" }));
});

describe("acessos", () => {
  it("o dono cria um acesso com e-mail confirmado por extenso, e a pessoa já entra", async () => {
    await criarAcesso(db, dono, novo);
    expect((await entrarComSenha(db, "breno.socio@gmail.com", "Senha-Do-Breno-1", T0)).ok).toBe(true);
    const lista = await listarAcessos(db);
    expect(lista.map((a) => [a.email, a.dono])).toEqual([
      [EMAIL_DONO, true],
      ["breno.socio@gmail.com", false],
    ]);
  });

  it("e-mail de confirmação diferente, incompleto ou repetido é recusado", async () => {
    await expect(criarAcesso(db, dono, { ...novo, emailConfirmacao: "breno@gmail.com" })).rejects.toThrow(/confirmação/);
    await expect(criarAcesso(db, dono, { ...novo, email: "breno", emailConfirmacao: "breno" })).rejects.toThrow(/completo/);
    await criarAcesso(db, dono, novo);
    await expect(criarAcesso(db, dono, novo)).rejects.toThrow(/já tem acesso/);
  });

  it("quem não é o dono não cria, não remove e não troca senha de ninguém", async () => {
    const breno = await criarAcesso(db, dono, novo);
    await expect(criarAcesso(db, breno, { ...novo, email: "x@gmail.com", emailConfirmacao: "x@gmail.com" })).rejects.toThrow(/Só o dono/);
    await expect(removerAcesso(db, breno, dono, EMAIL_DONO)).rejects.toThrow(/Só o dono/);
    await expect(redefinirSenhaDeOutro(db, breno, dono, "Outra-Senha-12", "Outra-Senha-12")).rejects.toThrow(/Só o dono/);
  });

  it("o acesso do dono não pode ser removido nem ter a senha trocada pelo site", async () => {
    await expect(removerAcesso(db, dono, dono, EMAIL_DONO)).rejects.toThrow(/dono não pode/);
    await expect(redefinirSenhaDeOutro(db, dono, dono, "Nova-Senha-1234", "Nova-Senha-1234")).rejects.toThrow(/dono não pode/);
    await expect(trocarSenha(db, dono, "token", "Senha-Do-Dono-1", "Nova-Senha-1234")).rejects.toThrow(/servidor/);
    expect((await entrarComSenha(db, EMAIL_DONO, "Senha-Do-Dono-1", T0)).ok).toBe(true);
  });

  it("o dono redefine a senha de outra pessoa e remove o acesso (confirmando o e-mail)", async () => {
    const breno = await criarAcesso(db, dono, novo);
    await redefinirSenhaDeOutro(db, dono, breno, "Senha-Nova-Do-Breno", "Senha-Nova-Do-Breno");
    expect((await entrarComSenha(db, "breno.socio@gmail.com", "Senha-Nova-Do-Breno", T0)).ok).toBe(true);
    await expect(removerAcesso(db, dono, breno, "breno")).rejects.toThrow(/por extenso/);
    await removerAcesso(db, dono, breno, "BRENO.SOCIO@gmail.com");
    expect((await entrarComSenha(db, "breno.socio@gmail.com", "Senha-Nova-Do-Breno", T0)).ok).toBe(false);
  });
});

describe("só leitura (item K)", () => {
  it("o dono cria só leitura e troca depois; a sessão já sabe o tipo; o dono nunca fica só leitura", async () => {
    const id = await criarAcesso(db, dono, { ...novo, papel: "leitura" });
    const login = await entrarComSenha(db, "breno.socio@gmail.com", "Senha-Do-Breno-1", T0);
    if (!login.ok) throw new Error("não entrou");
    expect((await sessaoAtual(db, login.token, T0, 30))?.papel).toBe("leitura");

    await mudarPapel(db, dono, id, "total");
    expect((await sessaoAtual(db, login.token, T0, 30))?.papel).toBe("total");

    await expect(mudarPapel(db, id, dono, "leitura")).rejects.toThrow(/Só o dono/);
    await expect(mudarPapel(db, dono, dono, "leitura")).rejects.toThrow(/dono não pode/);
    expect((await listarAcessos(db)).find((a) => a.id === id)?.papel).toBe("total");
  });
});
