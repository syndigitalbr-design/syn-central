import { auditoria } from "@/db/schema";
import type { Db } from "@/db";
import { anunciar } from "./ao-vivo";

export type EntradaAuditoria = {
  adminId: string | null;
  acao: string;
  alvo?: string | null;
  antes?: unknown;
  depois?: unknown;
  sucesso: boolean;
};

/**
 * Registra quem fez o quê e avisa na hora todas as telas abertas (aviso no canto + tela
 * atualizada). Nunca guarde senha, token ou chave em antes/depois.
 */
export async function registrarAuditoria(db: Db, e: EntradaAuditoria): Promise<void> {
  const [linha] = await db.insert(auditoria).values({
    adminId: e.adminId,
    acao: e.acao,
    alvo: e.alvo ?? null,
    antes: e.antes ?? null,
    depois: e.depois ?? null,
    sucesso: e.sucesso,
  }).returning({ id: auditoria.id, criadoEm: auditoria.criadoEm });
  await anunciar(db, { ...e, ...linha });
}
