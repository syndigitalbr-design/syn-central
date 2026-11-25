"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { apagarLancamento, criarLancamento } from "@/lib/financeiro";

export async function acaoNovoLancamento(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const categoria = String(form.get("categoria") ?? "");
  const { tipoDaCategoria } = await import("@/lib/opcoes");
  const tipo = (await tipoDaCategoria(await db(), categoria)) ?? "despesa";
  const r = await tentar("Lançamento salvo.", async () =>
    criarLancamento(await db(), admin.id, {
      tipo,
      categoria: categoria as never,
      descricao: String(form.get("descricao") ?? ""),
      valorReais: String(form.get("valor") ?? ""),
      data: String(form.get("data") ?? ""),
      clinicaId: String(form.get("clinicaId") ?? ""),
      recorrente: form.get("recorrente") === "on",
      inicioEm: String(form.get("inicioEm") ?? ""),
      expiraEm: String(form.get("expiraEm") ?? ""),
      diaVencimento: String(form.get("diaVencimento") ?? ""),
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

export async function acaoEditarLancamento(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { editarLancamento } = await import("@/lib/financeiro");
  const r = await tentar("Lançamento salvo.", async () =>
    editarLancamento(await db(), admin.id, id, {
      tipo: "despesa",
      categoria: String(form.get("categoria") ?? ""),
      descricao: String(form.get("descricao") ?? ""),
      valorReais: String(form.get("valor") ?? ""),
      data: String(form.get("data") ?? ""),
      clinicaId: String(form.get("clinicaId") ?? ""),
      recorrente: form.get("recorrente") === "on",
      inicioEm: String(form.get("inicioEm") ?? ""),
      expiraEm: String(form.get("expiraEm") ?? ""),
      diaVencimento: String(form.get("diaVencimento") ?? ""),
    }),
  );
  revalidatePath("/dashboard", "layout");
  return r;
}
