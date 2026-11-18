"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { exigirAdmin } from "@/lib/auth/sessao";
import { atualizarClinica, criarClinica } from "@/lib/clinicas";

const primeiroErro = (e: z.ZodError) => e.issues[0]?.message ?? "Dados inválidos";

export async function novaClinica(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  let id: string;
  try {
    id = await criarClinica(await db(), admin.id, Object.fromEntries(form) as never);
  } catch (e) {
    if (e instanceof z.ZodError) return { erro: primeiroErro(e) };
    throw e;
  }
  revalidatePath("/clinicas");
  redirect(`/clinicas/${id}`);
}

export async function salvarDadosClinica(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  try {
    await atualizarClinica(await db(), admin.id, id, Object.fromEntries(form) as never);
  } catch (e) {
    if (e instanceof z.ZodError) return { erro: primeiroErro(e) };
    throw e;
  }
  revalidatePath(`/clinicas/${id}`, "layout");
  return { ok: "Dados salvos." };
}

export async function apagarClinicaAcao(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  const { apagarClinica } = await import("@/lib/clinicas");
  try {
    await apagarClinica(await db(), admin.id, id, String(form.get("confirmacao") ?? ""));
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para apagar." };
  }
  revalidatePath("/", "layout");
  redirect("/clinicas");
}

export async function criarFichaCrm(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  const { criarFichaDaClinica } = await import("@/lib/crm");
  const fichaId = await criarFichaDaClinica(await db(), admin.id, id);
  revalidatePath("/", "layout");
  redirect(`/operacao/${fichaId}`);
}
