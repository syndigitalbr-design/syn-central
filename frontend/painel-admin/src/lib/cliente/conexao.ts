import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaWhatsapp } from "@/db/schema";

/**
 * "SÓ O WHATSAPP ATUAL" (04/12/2026, pedido do Matheus): o painel do cliente mostra conversas, números,
 * CRM, relatórios e BI só a partir de quando o WhatsApp atual foi conectado. Trocar de número ou ler um
 * QR/código novo marca a hora; o que veio antes fica no banco, só não aparece.
 */

/** Desde quando o painel do cliente mostra os dados (null = mostra tudo). */
export async function desdeConexao(db: Db, clinicaId: string): Promise<Date | null> {
  const [w] = await db.select({ em: clinicaWhatsapp.conectadoEm }).from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  return w?.em ?? null;
}

/** Marca que um WhatsApp novo foi conectado agora (QR/código lido ou número trocado). */
export async function marcarNovaConexao(db: Db, clinicaId: string, agora = new Date()) {
  await db.update(clinicaWhatsapp).set({ conectadoEm: agora }).where(eq(clinicaWhatsapp.clinicaId, clinicaId));
}

/** O mais recente entre o começo do período e a conexão atual. */
export const comecoVisivel = (de: Date, desde: Date | null) => (desde && desde > de ? desde : de);
