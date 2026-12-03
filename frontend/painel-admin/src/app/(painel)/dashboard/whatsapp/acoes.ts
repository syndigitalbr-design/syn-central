"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";

/** Copia os gastos da Meta agora (sem esperar a hora cheia). */
export async function acaoAtualizarGastosMeta(
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  await exigirEscrita();
  const r = await tentar("Gastos atualizados.", async () => {
    const { sincronizarGastosMeta } =
      await import("@/lib/whatsapp/meta-gastos");
    const s = await sincronizarGastosMeta(await db(), { forcar: true });
    if ("erro" in s && s.erro) throw new Error(s.erro);
  });
  revalidatePath("/dashboard/whatsapp");
  revalidatePath("/clinicas", "layout");
  return r;
}
