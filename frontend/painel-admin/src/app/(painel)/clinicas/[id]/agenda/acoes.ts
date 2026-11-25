"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";

export async function acaoDefinirAgenda(id: string, ligar: boolean, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { definirAgenda } = await import("@/lib/ia-contexto");
  const r = await tentar(ligar ? "Pronto: a IA pode falar de agendamento." : "Pronto: a IA nunca agenda.", async () =>
    definirAgenda(await db(), admin.id, id, ligar),
  );
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}
