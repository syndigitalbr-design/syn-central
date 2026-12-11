import { arrayOverlaps, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, preferencias } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import type { Categoria } from "./ia-contexto";

/**
 * O NICHO "MENSAGENS PICOTADAS" SAIU (11/12/2026, pedido do Matheus: "tire toda a lógica do
 * comportamento da IA em mensagens picotadas"). Ele existiu de 10/12 a 11/12/2026: escolhia tudo junto
 * ou em partes, mandava uma ordem de formato no fim do que a IA lê e quebrava a resposta pelas frases.
 * Agora quebrar ou não volta a ser só o Ritmo das respostas (Realista = em partes, cada uma com o
 * "digitando"; o máximo de partes e a pausa ficam no quadro do Ritmo).
 *
 * Esta limpeza roda quando o painel sobe: tira o nicho e as 3 opções do catálogo do Comportamento e
 * as marcações delas de cada cliente. Rodar de novo não muda nada.
 */
export const NICHO_FORMATO = "syn:mensagens-picotadas";
const IDS = [NICHO_FORMATO, `${NICHO_FORMATO}:tudo-junto`, `${NICHO_FORMATO}:pouco-picotada`, `${NICHO_FORMATO}:picotada`];
const doNicho = (id: string) => id === NICHO_FORMATO || id.startsWith(`${NICHO_FORMATO}:`);

export async function removerFormatoMensagens(db: Db): Promise<boolean> {
  const mudou = await db.transaction(async (tx) => {
    let algo = false;
    const [p] = await tx.select().from(preferencias).where(eq(preferencias.chave, "ia.comportamento")).for("update");
    if (Array.isArray(p?.valor)) {
      const antes = p.valor as Categoria[];
      const valor = antes.filter((c) => !doNicho(c.id) && !(c.nichoId && doNicho(c.nichoId)));
      if (valor.length !== antes.length) {
        await tx.update(preferencias).set({ valor, atualizadoEm: new Date(), atualizadoPor: null }).where(eq(preferencias.chave, "ia.comportamento"));
        algo = true;
      }
    }
    const clientes = await tx
      .select({ id: clinicaIa.clinicaId, ids: clinicaIa.comportamentoIds })
      .from(clinicaIa)
      .where(arrayOverlaps(clinicaIa.comportamentoIds, IDS));
    for (const c of clientes) {
      await tx
        .update(clinicaIa)
        .set({ comportamentoIds: (c.ids ?? []).filter((i) => !doNicho(i)) })
        .where(eq(clinicaIa.clinicaId, c.id));
      algo = true;
    }
    return algo;
  });
  if (mudou) avisarTelaMudou();
  return mudou;
}
