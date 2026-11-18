import { auditoria } from "@/db/schema";
import type { Db } from "@/db";

export type EntradaAuditoria = {
  adminId: string | null;
  acao: string;
  alvo?: string | null;
  antes?: unknown;
  depois?: unknown;
  sucesso: boolean;
};

/** Registra quem fez o quê. Nunca guarde senha, token ou chave em antes/depois. */
export async function registrarAuditoria(db: Db, e: EntradaAuditoria): Promise<void> {
  await db.insert(auditoria).values({
    adminId: e.adminId,
    acao: e.acao,
    alvo: e.alvo ?? null,
    antes: e.antes ?? null,
    depois: e.depois ?? null,
    sucesso: e.sucesso,
  });
}
