"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { temExclusiva } from "@/lib/exclusivos";
import { guardarPrecos, guardarPrecosCardapio } from "@/lib/precos-acoes";

/** O cliente muda os preços DELE (sempre a empresa da sessão; o navegador não escolhe). */
async function salvar(guardar: typeof guardarPrecos, f: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  if (!temExclusiva(c.clinicaNome, "cardapio")) return { erro: "A tela Preços não está ligada para a sua empresa." };
  const r = await guardar(await db(), { adminId: null, nome: c.nome, lado: c.admin ? "admin" : "cliente" }, c.clinicaId, f);
  revalidatePath("/portal/precos");
  return r;
}

export async function acaoPrecosCliente(_: Resultado, f: FormData): Promise<Resultado> {
  return salvar(guardarPrecos, f);
}
export async function acaoPrecosCardapioCliente(_: Resultado, f: FormData): Promise<Resultado> {
  return salvar(guardarPrecosCardapio, f);
}
