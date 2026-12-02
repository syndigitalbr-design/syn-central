import type { Db } from "@/db";
import { criarAvisoGrupos } from "./contratos";

/** Aviso de verdade nos grupos do cliente (Evolution). Nunca derruba o que chamou. */
export function avisoReal(db: Db) {
  return criarAvisoGrupos(db, async (instancia, para, texto) => {
    const { evolution } = await import("../integracoes/evolution");
    return (await evolution()).enviarTexto(instancia, para, texto, 0);
  });
}
