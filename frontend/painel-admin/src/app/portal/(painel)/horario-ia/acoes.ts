"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirCliente } from "@/lib/cliente/sessao";

/** O cliente salva os dias específicos da IA DELE (sempre a empresa da sessão; o navegador não escolhe). */
export async function acaoDiasIaCliente(_: Resultado, f: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  const { salvarDiasIa } = await import("@/lib/horario-ia-dias");
  const r = await tentar("Dias salvos. A IA já segue.", async () => salvarDiasIa(await db(), null, c.clinicaId, JSON.parse(String(f.get("dados") ?? "[]")), c.admin ? "admin" : "cliente"));
  revalidatePath("/portal", "layout");
  return r;
}
