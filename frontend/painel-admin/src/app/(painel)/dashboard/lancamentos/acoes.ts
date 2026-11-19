"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { CATEGORIAS_RECEITA } from "@/db/schema";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { apagarLancamento, criarLancamento } from "@/lib/financeiro";

export async function acaoNovoLancamento(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const categoria = String(form.get("categoria") ?? "");
  const tipo = (CATEGORIAS_RECEITA as readonly string[]).includes(categoria) ? "receita" : "despesa";
  const r = await tentar("Lançamento salvo.", async () =>
    criarLancamento(await db(), admin.id, {
      tipo,
      categoria: categoria as never,
      descricao: String(form.get("descricao") ?? ""),
      valorReais: String(form.get("valor") ?? ""),
      data: String(form.get("data") ?? ""),
      clinicaId: String(form.get("clinicaId") ?? ""),
    }),
  );
  revalidatePath("/dashboard", "layout");
  return r;
}

export async function acaoApagarLancamento(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Lançamento apagado.", async () => apagarLancamento(await db(), admin.id, id));
  revalidatePath("/dashboard", "layout");
  return r;
}
