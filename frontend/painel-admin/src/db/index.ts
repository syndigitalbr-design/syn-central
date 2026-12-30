import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export const PASTA_MIGRACOES = "migracoes";

const CONFERIR_A_CADA_MS = 3_000;
const INTERVALO_MINIMO_MS = 10_000;

/**
 * Banco de teste do PC: roda na memória e salva uma cópia completa num arquivo (<nome>.tar)
 * quando algo mudou (conferido a cada 3 s, no máximo uma cópia a cada 10 s) e ao fechar.
 * A cópia é gravada num arquivo provisório e só depois troca de nome: se o painel cair no
 * meio, o arquivo anterior continua inteiro. Cópia sem compactar: ~0,1 s, não trava o site.
 * (Gravar direto numa pasta estragava o banco quando o painel era desligado à força.)
 */
async function abrirPgliteComCopia(destino: string) {
  const { PGlite } = await import("@electric-sql/pglite");
  const { existsSync } = await import("node:fs");
  const { readFile, rename, writeFile } = await import("node:fs/promises");
  const arquivo = `${destino.replace(/[\\/]+$/, "")}.tar`;
  // aceita a cópia compactada antiga, se for a única que existe
  const antigo = `${arquivo}.gz`;
  const origem = existsSync(arquivo) ? arquivo : existsSync(antigo) ? antigo : null;

  const cliente = origem
    ? await PGlite.create({ loadDataDir: new Blob([new Uint8Array(await readFile(origem))]) })
    : await PGlite.create();

  // "posição" do registro de alterações do Postgres: muda só quando algo é gravado
  const posicao = async () =>
    (await cliente.query<{ l: string }>("select pg_current_wal_lsn()::text as l")).rows[0].l;
  let salva = origem ? await posicao() : "";
  let ultimaCopia = 0;

  let salvando: Promise<void> | null = null;
  const salvar = (forcar = false) => {
    salvando ??= (async () => {
      try {
        const agora = await posicao();
        if (!forcar && agora === salva) return;
        const copia = await cliente.dumpDataDir("none");
        await writeFile(`${arquivo}.tmp`, Buffer.from(await copia.arrayBuffer()));
        await rename(`${arquivo}.tmp`, arquivo);
        salva = agora;
        ultimaCopia = Date.now();
      } finally {
        salvando = null;
      }
    })();
    return salvando;
  };
  const timer = setInterval(() => {
    if (Date.now() - ultimaCopia < INTERVALO_MINIMO_MS) return;
    void salvar().catch((e) => console.error("[banco] não salvou a cópia", e));
  }, CONFERIR_A_CADA_MS);
  timer.unref();

  const fecharOriginal = cliente.close.bind(cliente);
  cliente.close = async () => {
    clearInterval(timer);
    await salvando;
    await salvar(true);
    await fecharOriginal();
  };
  return cliente;
}

/**
 * Abre o banco conforme a URL:
 * - postgres://...      → Postgres de verdade (produção)
 * - pglite://<nome>     → Postgres embutido com cópia em <nome>.tar.gz (teste no PC)
 * - pglite://memoria    → Postgres embutido só em memória (testes automáticos)
 * Aplica as migrações pendentes ao abrir.
 */
export async function abrirDb(url: string): Promise<Db> {
  if (url.startsWith("pglite://")) {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const destino = url.slice("pglite://".length);
    const cliente = destino === "memoria" ? new PGlite() : await abrirPgliteComCopia(destino);
    const db = drizzle(cliente, { schema });
    await migrate(db, { migrationsFolder: PASTA_MIGRACOES });
    return db as unknown as Db;
  }
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const pool = new Pool({ connectionString: url, max: 5 });
  const db = drizzle(pool, { schema });
  try {
    await migrate(db, { migrationsFolder: PASTA_MIGRACOES });
  } catch (e) {
    await pool.end().catch(() => {}); // não deixa conexão sobrando a cada tentativa
    throw e;
  }
  return db as unknown as Db;
}

/**
 * O Next divide o site em vários pedaços, e cada pedaço tem a própria cópia deste arquivo.
 * Guardar a conexão no `globalThis` garante UM banco só para o processo inteiro
 * (antes, páginas e endereços /api abriam bancos separados e um não via o outro).
 */
const global_ = globalThis as unknown as { __synDb?: Promise<Db> };

/**
 * Conexão única do app (servidor). Se abrir falhar, esquece a falha e a próxima chamada tenta de novo
 * (29/12/2026: o painel subiu antes do Postgres, guardou o erro e ninguém entrava até reiniciar).
 */
export function db(): Promise<Db> {
  if (!global_.__synDb) {
    const abrindo = import("@/lib/env").then(({ env }) => abrirDb(env().DATABASE_URL));
    global_.__synDb = abrindo;
    abrindo.catch(() => {
      if (global_.__synDb === abrindo) global_.__synDb = undefined;
    });
  }
  return global_.__synDb;
}

/** Fecha o banco com calma (no banco de teste do PC, grava a última cópia antes). */
export async function fecharDb(): Promise<void> {
  if (!global_.__synDb) return;
  const banco = (await global_.__synDb) as unknown as { $client?: { close?: () => Promise<void> } };
  await banco.$client?.close?.();
  global_.__synDb = undefined;
}
