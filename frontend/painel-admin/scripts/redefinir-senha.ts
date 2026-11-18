/**
 * Redefine a senha de um acesso (quando alguém esqueceu).
 * Uso:  npm run admin:senha -- email@exemplo.com
 * A nova senha é pedida no terminal. Encerra todas as sessões abertas dessa pessoa.
 */
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";

if (existsSync(".env")) process.loadEnvFile(".env");

async function lerLinhas(qtd: number): Promise<string[]> {
  const rl = createInterface({ input: process.stdin, terminal: false });
  const linhas: string[] = [];
  process.stdout.write("Nova senha (mín. 10 caracteres), duas vezes:\n");
  for await (const l of rl) {
    linhas.push(l);
    if (linhas.length === qtd) break;
  }
  rl.close();
  return linhas;
}

async function main() {
  const [email] = process.argv.slice(2);
  if (!email) {
    console.error("Uso: npm run admin:senha -- email@exemplo.com");
    process.exit(1);
  }
  const [senha, confirma] = await lerLinhas(2);
  if (!senha || senha !== confirma) {
    console.error("As senhas não conferem.");
    process.exit(1);
  }
  const { abrirDb } = await import("../src/db");
  const { env } = await import("../src/lib/env");
  const { redefinirSenha } = await import("../src/lib/auth/admins");
  const db = await abrirDb(env().DATABASE_URL);
  await redefinirSenha(db, email, senha);
  await (db as unknown as { $client?: { close?: () => Promise<void> } }).$client?.close?.();
  console.log(`Senha de ${email} redefinida. Sessões abertas foram encerradas.`);
  process.exit(0);
}

main().catch(async (e) => {
  // nunca imprimir o erro inteiro: a mensagem do Drizzle traz os valores (resumo da senha, segredos)
  const { explicarErroBanco } = await import("../src/lib/erro-banco");
  console.error(`
Erro:
${explicarErroBanco(e)}`);
  process.exit(1);
});
