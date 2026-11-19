"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { conferirEdicao } from "@/lib/edicao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { horariosDoFormulario, salvarRegras } from "@/lib/regras";

export async function acaoSalvarRegras(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Regras salvas.", async () => {
    await conferirEdicao(await db(), admin.id, id, ["regras.salvar"], form);
    return salvarRegras(await db(), admin.id, id, {
      horarios: horariosDoFormulario(form),
      numerosIgnorados: String(form.get("numerosIgnorados") ?? ""),
      pausaHumanaMinutos: String(form.get("pausaHumanaMinutos") ?? ""),
    });
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}
