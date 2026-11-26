"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { criarAcessoCliente, redefinirSenhaCliente, removerAcessoCliente } from "@/lib/cliente/auth";

export async function acaoCriarAcessoCliente(clinicaId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Acesso criado. Mande o endereço, o e-mail e a senha para a pessoa.", async () =>
    criarAcessoCliente(await db(), admin.id, clinicaId, {
      nome: String(form.get("nome") ?? ""),
      email: String(form.get("email") ?? ""),
      senha: String(form.get("senha") ?? ""),
    }),
  );
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  return r;
}

export async function acaoRedefinirSenhaCliente(clinicaId: string, usuarioId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Senha trocada. A pessoa saiu de todos os aparelhos e entra com a nova.", async () =>
    redefinirSenhaCliente(await db(), admin.id, clinicaId, usuarioId, String(form.get("senha") ?? "")),
  );
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  return r;
}

export async function acaoRemoverAcessoCliente(clinicaId: string, usuarioId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Acesso removido.", async () => removerAcessoCliente(await db(), admin.id, clinicaId, usuarioId));
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  return r;
}

export async function acaoEstiloDoCliente(clinicaId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarEstiloCliente } = await import("@/lib/estilo");
  const r = await tentar("Estilo do painel deste cliente salvo.", async () => salvarEstiloCliente(await db(), admin.id, clinicaId, String(form.get("estilo") ?? "")));
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  return r;
}

export async function acaoPlanoDoCliente(clinicaId: string, _: Resultado, form: FormData): Promise<Resultado> {
  await exigirEscrita();
  const { definirPlanoCliente } = await import("@/lib/cliente/painel");
  const r = await tentar("Plano salvo. Já aparece no painel do cliente.", async () => definirPlanoCliente(await db(), clinicaId, String(form.get("plano") ?? "")));
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  return r;
}
