import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export const PASTA_MIGRACOES = "migracoes";

/**
 * Abre o banco conforme a URL:
 * - postgres://...      → Postgres de verdade (produção)
 * - pglite://<pasta>    → Postgres embutido gravando na pasta (teste no PC)
 * - pglite://memoria    → Postgres embutido em memória (testes)
 * Aplica as migrações pendentes ao abrir.
 */
export async function abrirDb(url: string): Promise<Db> {
  if (url.startsWith("pglite://")) {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const destino = url.slice("pglite://".length);
    const cliente = destino === "memoria" ? new PGlite() : new PGlite(destino);
    const db = drizzle(cliente, { schema });
    await migrate(db, { migrationsFolder: PASTA_MIGRACOES });
    return db as unknown as Db;
  }
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const db = drizzle(new Pool({ connectionString: url, max: 5 }), { schema });
  await migrate(db, { migrationsFolder: PASTA_MIGRACOES });
  return db as unknown as Db;
}

let aberto: Promise<Db> | undefined;

/** Conexão única do app (servidor). */
export function db(): Promise<Db> {
  if (!aberto) {
    aberto = import("@/lib/env").then(({ env }) => abrirDb(env().DATABASE_URL));
  }
  return aberto;
}

/**
 * Fecha o banco com calma (grava tudo no disco). Importante no banco embutido
 * do PC: desligar sem fechar pode estragar a pasta .dados-locais.
 */
export async function fecharDb(): Promise<void> {
  if (!aberto) return;
  const banco = (await aberto) as unknown as { $client?: { close?: () => Promise<void> } };
  await banco.$client?.close?.();
  aberto = undefined;
}
