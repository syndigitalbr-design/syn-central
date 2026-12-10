"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import type { Resposta } from "@/lib/formulario-base";

/** O cliente salva (sozinho, enquanto responde) ou envia as respostas. A clínica vem SEMPRE da sessão. */
export async function acaoResponderFormulario(respostas: Record<string, Resposta>, finalizar: boolean): Promise<string | null> {
  const c = await exigirCliente();
  try {
    const { responder } = await import("@/lib/formulario-cliente");
    await responder(await db(), c.clinicaId, respostas, { finalizar, quem: c.admin ? `${c.nome} (administrador)` : c.nome });
    if (finalizar) revalidatePath("/portal", "layout");
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Não deu para salvar agora. Tente de novo.";
  }
}
