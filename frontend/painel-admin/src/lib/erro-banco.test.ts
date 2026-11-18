import { describe, expect, it } from "vitest";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { abrirDb } from "@/db";
import { admins } from "@/db/schema";
import { explicarErroBanco } from "./erro-banco";

const SEGREDO = "scrypt$SEGREDO-QUE-NAO-PODE-APARECER";

describe("explicarErroBanco", () => {
  it("mostra o erro real do Postgres e esconde os params", () => {
    const pg = Object.assign(new Error('duplicate key value violates unique constraint "admins_email_unique"'), {
      code: "23505",
      detail: "Key (email)=(a@b.com) already exists.",
      constraint: "admins_email_unique",
    });
    const e = new DrizzleQueryError('insert into "admins" values ($1)', [SEGREDO], pg);
    const texto = explicarErroBanco(e);
    expect(texto).toContain("duplicate key");
    expect(texto).toContain("23505");
    expect(texto).toContain("already exists");
    expect(texto).toContain("redefinir-senha.mjs");
    expect(texto).not.toContain(SEGREDO);
    expect(texto).not.toContain("params");
    expect(texto).not.toContain("Failed query");
  });

  it("erro de consulta sem cause não vaza a mensagem com params", () => {
    const e = new DrizzleQueryError("insert ...", [SEGREDO], undefined as unknown as Error);
    const texto = explicarErroBanco(e);
    expect(texto).not.toContain(SEGREDO);
    expect(texto).toContain("Banco recusou");
  });

  it("erro comum continua com a própria mensagem", () => {
    expect(explicarErroBanco(new Error("A senha precisa ter pelo menos 10 caracteres"))).toBe(
      "A senha precisa ter pelo menos 10 caracteres",
    );
  });

  it("e-mail repetido num banco de verdade vira mensagem clara, sem segredos", async () => {
    const db = await abrirDb("pglite://memoria");
    const linha = { nome: "A", email: "a@b.com", senhaHash: SEGREDO, totpSegredoCifrado: SEGREDO };
    await db.insert(admins).values(linha);
    const erro = await db.insert(admins).values(linha).then(
      () => null,
      (e: unknown) => e,
    );
    const texto = explicarErroBanco(erro);
    expect(texto).toContain("23505");
    expect(texto).not.toContain(SEGREDO);
  });
});
