"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { devolverParaIa, pausarIaCliente, resolverConversa } from "@/lib/cliente/recursos";
import { exigirCliente } from "@/lib/cliente/sessao";
import { alternarIaContato } from "@/lib/conversas";

/** Botões da conversa no painel do cliente. A clínica vem SEMPRE da sessão. */
const quem = (c: { nome: string; admin?: boolean }) => (c.admin ? `${c.nome} (administrador)` : c.nome);

export async function acaoPausarIa(contatoId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  const r = await tentar("Pronto: a IA parou nesta conversa. Responda o cliente pelo seu WhatsApp.", async () => pausarIaCliente(await db(), c.clinicaId, contatoId, quem(c)));
  revalidatePath("/portal", "layout");
  return r;
}

export async function acaoDevolverIa(contatoId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  const r = await tentar("A IA voltou a atender esta conversa.", async () => devolverParaIa(await db(), c.clinicaId, contatoId, quem(c)));
  revalidatePath("/portal", "layout");
  return r;
}

/** Liga/desliga a IA só para este contato (09/12/2026, igual ao admin): vale para sempre, até ligar de novo. */
export async function acaoIaDoContato(contatoId: string, ligar: boolean): Promise<string | null> {
  const c = await exigirCliente();
  try {
    await alternarIaContato(await db(), null, { tipo: "clinica", id: c.clinicaId }, contatoId, ligar);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Não deu para salvar agora. Tente de novo.";
  } finally {
    revalidatePath("/portal", "layout");
  }
}

export async function acaoResolver(contatoId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  const r = await tentar("Conversa marcada como resolvida.", async () => resolverConversa(await db(), c.clinicaId, contatoId, quem(c)));
  revalidatePath("/portal", "layout");
  return r;
}
