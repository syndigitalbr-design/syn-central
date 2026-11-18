/**
 * Confere o banco do painel e roda as migrations que faltarem.
 * Uso no servidor (Easypanel → syn-central → Console):  node conferir-banco.mjs
 * Uso no PC:  npm run banco:conferir
 * Não mostra senhas nem segredos: só nomes de tabelas, migrations e e-mails dos acessos.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sql, type SQL } from "drizzle-orm";

if (existsSync(".env")) process.loadEnvFile(".env");

async function main() {
  const { abrirDb, PASTA_MIGRACOES } = await import("../src/db");
  const { env } = await import("../src/lib/env");

  const diario = join(PASTA_MIGRACOES, "meta", "_journal.json");
  if (!existsSync(diario)) {
    console.error(`Não achei a pasta "${PASTA_MIGRACOES}" aqui. Rode o comando dentro de /app (cd /app).`);
    process.exit(1);
  }
  const esperadas = (JSON.parse(readFileSync(diario, "utf8")) as { entries: { tag: string }[] }).entries;

  console.log("Conectando e aplicando migrations pendentes...");
  const db = await abrirDb(env().DATABASE_URL); // já roda as migrations que faltam
  // Postgres de verdade e o de teste devolvem { rows }
  const linhas = async <T>(consulta: SQL) => ((await db.execute(consulta)) as unknown as { rows: T[] }).rows;

  const aplicadas = await linhas<{ total: number }>(
    sql`select count(*)::int as total from drizzle.__drizzle_migrations`,
  );
  const total = aplicadas[0]?.total ?? 0;
  console.log(`\nMigrations: ${total} de ${esperadas.length} aplicadas.`);
  esperadas.forEach((m, i) => console.log(`  ${i < total ? "✅" : "❌"} ${m.tag}`));

  const tabelas = await linhas<{ nome: string }>(
    sql`select table_name as nome from information_schema.tables where table_schema = 'public' order by 1`,
  );
  console.log(`\nTabelas (${tabelas.length}): ${tabelas.map((t) => t.nome).join(", ")}`);

  const acessos = await linhas<{ email: string }>(sql`select email from admins order by criado_em`);
  console.log(
    acessos.length
      ? `\nAcessos já criados (${acessos.length}): ${acessos.map((a) => a.email).join(", ")}`
      : "\nNenhum acesso criado ainda. Próximo passo: node criar-admin.mjs \"Nome\" email@exemplo.com",
  );

  const cliente = (db as unknown as { $client?: { end?: () => Promise<void>; close?: () => Promise<void> } }).$client;
  await (cliente?.end ?? cliente?.close)?.call(cliente);
  console.log(total === esperadas.length ? "\nBanco em dia." : "\nATENÇÃO: faltam migrations.");
  process.exit(total === esperadas.length ? 0 : 1);
}

main().catch(async (e) => {
  const { explicarErroBanco } = await import("../src/lib/erro-banco");
  console.error(`\nErro:\n${explicarErroBanco(e)}`);
  process.exit(1);
});
