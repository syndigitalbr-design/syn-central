"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { exigirEscrita } from "@/lib/auth/sessao";
import { guardarPrecos, guardarPrecosCardapio } from "@/lib/precos-acoes";

/** A SYN muda os preços do cliente (a mesma lista que ele edita na tela Preços do painel dele). */
async function salvar(guardar: typeof guardarPrecos, id: string, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await guardar(await db(), { adminId: admin.id, nome: admin.nome, lado: "admin" }, id, f);
  revalidatePath(`/clinicas/${id}/base`);
  return r;
}

export async function acaoPrecosAdmin(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  return salvar(guardarPrecos, id, f);
}
export async function acaoPrecosCardapioAdmin(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  return salvar(guardarPrecosCardapio, id, f);
}
