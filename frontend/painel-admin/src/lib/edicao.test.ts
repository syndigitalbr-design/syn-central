import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { auditoria } from "@/db/schema";
import { criarAdmin } from "./auth/admins";
import { conferirEdicao, EdicaoSimultanea } from "./edicao";

process.env.APP_SECRET_KEY ??= Buffer.alloc(32, 7).toString("base64");

const form = (abertoEm?: number) => {
  const f = new FormData();
  if (abertoEm !== undefined) f.set("_aberto_em", String(abertoEm));
  return f;
};

describe("aviso de edição simultânea", () => {
  it("recusa se OUTRA pessoa salvou o mesmo item depois que a tela abriu", async () => {
    const db = await criarDbTeste();
    const breno = (await criarAdmin(db, { nome: "Breno", email: "b@x.com", senha: "senhaforte123" })).id;
    const matheus = (await criarAdmin(db, { nome: "Matheus", email: "m@x.com", senha: "senhaforte123" })).id;
    const alvo = "11111111-1111-4111-8111-111111111111";
    const abriu = Date.now() - 60_000;

    // nada mudou: passa
    await conferirEdicao(db, matheus, alvo, ["regras.salvar"], form(abriu));

    // o próprio Matheus salvou em outra aba: passa
    await db.insert(auditoria).values({ adminId: matheus, acao: "regras.salvar", alvo, sucesso: true });
    await conferirEdicao(db, matheus, alvo, ["regras.salvar"], form(abriu));

    // outra coisa da clínica, ou antes de abrir: passa
    await db.insert(auditoria).values({ adminId: breno, acao: "telegram.salvar", alvo, sucesso: true });
    await db.insert(auditoria).values({ adminId: breno, acao: "regras.salvar", alvo, sucesso: true, criadoEm: new Date(abriu - 1000) });
    await conferirEdicao(db, matheus, alvo, ["regras.salvar"], form(abriu));

    // Breno salvou as regras depois: recusa com o nome dele
    await db.insert(auditoria).values({ adminId: breno, acao: "regras.salvar", alvo, sucesso: true });
    const erro = await conferirEdicao(db, matheus, alvo, ["regras.salvar"], form(abriu)).catch((e) => e);
    expect(erro).toBeInstanceOf(EdicaoSimultanea);
    expect(erro.message).toMatch(/^Breno mudou isso às \d{2}:\d{2}/);

    // formulário sem a hora de abertura: não confere
    await conferirEdicao(db, matheus, alvo, ["regras.salvar"], form());
  });
});
