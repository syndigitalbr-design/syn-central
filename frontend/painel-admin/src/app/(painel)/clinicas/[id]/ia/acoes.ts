"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirAdmin } from "@/lib/auth/sessao";
import { alternarIa, salvarIa } from "@/lib/ia";

export async function acaoSalvarIa(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  const r = await tentar("Configuração da IA salva. Vale a partir da próxima mensagem.", async () =>
    salvarIa(await db(), admin.id, id, {
      prompt: String(form.get("prompt") ?? ""),
      modelo: String(form.get("modelo") ?? ""),
      limiteReais: String(form.get("limiteReais") ?? "0"),
    }),
  );
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

export async function acaoAlternarIa(id: string, ligar: boolean, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  const r = await tentar(ligar ? "IA ligada." : "IA desligada.", async () =>
    alternarIa(await db(), admin.id, id, ligar),
  );
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}
