import { createServer } from "node:net";
import { afterEach, expect, test, vi } from "vitest";

const global_ = globalThis as unknown as { __synDb?: Promise<unknown> };

afterEach(async () => {
  const { fecharDb } = await import("./index");
  await fecharDb().catch(() => {});
  global_.__synDb = undefined;
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** Uma porta do próprio PC onde ninguém atende: igual ao Postgres ainda desligado. */
async function portaFechada() {
  const s = createServer();
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  const { port } = s.address() as { port: number };
  await new Promise((r) => s.close(r));
  return port;
}

// 29/12/2026: o servidor reiniciou, o painel subiu antes do Postgres e ninguém mais conseguia entrar
test("o painel que subiu antes do banco volta sozinho quando o banco fica pronto", async () => {
  let url = `postgres://syn:x@127.0.0.1:${await portaFechada()}/syn`;
  vi.doMock("@/lib/env", () => ({ env: () => ({ DATABASE_URL: url }) }));
  const { db } = await import("./index");

  await expect(db()).rejects.toThrow();
  url = "pglite://memoria"; // o banco ficou pronto
  const banco = await db();
  expect(banco).toBeTruthy();
  expect(await db()).toBe(banco); // e continua sendo uma conexão só
}, 60_000);
