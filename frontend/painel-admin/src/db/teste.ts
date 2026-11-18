import { abrirDb, type Db } from "./index";

/** Banco novo, vazio, em memória, com todas as migrações aplicadas. */
export function criarDbTeste(): Promise<Db> {
  return abrirDb("pglite://memoria");
}
