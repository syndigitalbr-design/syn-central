import { createHash } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, sessoes } from "@/db/schema";

/** Quanto tempo sem sinal para deixar de contar como "online". */
export const JANELA_ONLINE_MS = 45_000;

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

/** A tela aberta avisa "estou aqui" (não renova o prazo do login). */
export async function marcarPresenca(db: Db, token: string, agora: Date): Promise<void> {
  await db
    .update(sessoes)
    .set({ vistoEm: agora })
    .where(and(eq(sessoes.tokenHash, hashToken(token)), eq(sessoes.etapa, "ativa")));
}

export type PessoaOnline = { id: string; nome: string; email: string; fotoUrl: string | null; aparelhos: number };

/** Quem está com o site aberto agora (uma linha por pessoa, com quantos aparelhos). */
export async function quemEstaOnline(db: Db, agora: Date): Promise<PessoaOnline[]> {
  const linhas = await db
    .select({ id: admins.id, nome: admins.nome, email: admins.email, fotoUrl: admins.fotoUrl })
    .from(sessoes)
    .innerJoin(admins, eq(admins.id, sessoes.adminId))
    .where(and(eq(sessoes.etapa, "ativa"), gt(sessoes.vistoEm, new Date(agora.getTime() - JANELA_ONLINE_MS))));
  const mapa = new Map<string, PessoaOnline>();
  for (const l of linhas) {
    const p = mapa.get(l.id);
    if (p) p.aparelhos++;
    else mapa.set(l.id, { ...l, aparelhos: 1 });
  }
  return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome));
}
