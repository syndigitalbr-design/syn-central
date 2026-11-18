import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { preferencias } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { HEX, type CoresPainel } from "./cores";

export * from "./cores";

const CHAVE = "cores_painel";

/** Lê as cores salvas (ou null = padrão SYN). Nunca quebra a página se algo estiver errado. */
export async function lerCores(db: Db): Promise<CoresPainel | null> {
  try {
    const [l] = await db.select().from(preferencias).where(eq(preferencias.chave, CHAVE));
    const v = l?.valor as Partial<CoresPainel> | undefined;
    if (!v) return null;
    const cores = { fundo: v.fundo, principal: v.principal, destaque: v.destaque, secundaria: v.secundaria };
    return Object.values(cores).every((c) => typeof c === "string" && HEX.test(c)) ? (cores as CoresPainel) : null;
  } catch {
    return null;
  }
}

/** Salva as cores (null volta ao padrão SYN). */
export async function salvarCores(db: Db, adminId: string | null, cores: CoresPainel | null): Promise<void> {
  if (cores === null) {
    await db.delete(preferencias).where(eq(preferencias.chave, CHAVE));
  } else {
    for (const [nome, valor] of Object.entries(cores)) {
      if (!HEX.test(valor)) throw new Error(`Cor inválida em "${nome}": use o formato #RRGGBB.`);
    }
    const limpas = Object.fromEntries(Object.entries(cores).map(([k, v]) => [k, v.toLowerCase()]));
    await db
      .insert(preferencias)
      .values({ chave: CHAVE, valor: limpas, atualizadoPor: adminId })
      .onConflictDoUpdate({ target: preferencias.chave, set: { valor: limpas, atualizadoPor: adminId, atualizadoEm: new Date() } });
  }
  await registrarAuditoria(db, { adminId, acao: "aparencia.cores", depois: cores, sucesso: true });
}

