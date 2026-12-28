"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import type { ListaContatosIa, MudancaContatosIa } from "@/lib/quem-responde";

/** O cliente põe ou tira um número das listas DELE (sempre a empresa da sessão; o navegador não escolhe). */
export async function acaoContatosIa(lista: ListaContatosIa, numero: string, por: boolean, confirmado: boolean): Promise<MudancaContatosIa | { erro: string }> {
  const c = await exigirCliente();
  try {
    const { mudarListaContatosIa } = await import("@/lib/quem-responde");
    const r = await mudarListaContatosIa(await db(), c.clinicaId, { lista, numero: String(numero), por: por === true, confirmado: confirmado === true, quem: c.admin ? "admin" : "cliente" });
    revalidatePath("/portal/contatos-ia");
    return r;
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para salvar. Tente de novo." };
  }
}
