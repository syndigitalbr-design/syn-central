"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";

/**
 * Configurações → Painel do cliente (26/11/2026): logins dos clientes (todos num lugar só) e os
 * administradores do painel do cliente (login livre, veem todos os clientes).
 */
const voltar = () => revalidatePath("/configuracoes");

export async function acaoCriarLoginCliente(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { criarAcessoCliente } = await import("@/lib/cliente/auth");
  const clinicaId = String(form.get("clinica") ?? "");
  if (!clinicaId) return { erro: "Escolha o cliente." };
  const r = await tentar("Login criado. Mande o endereço, o e-mail e a senha para a pessoa.", async () => {
    await criarAcessoCliente(await db(), admin.id, clinicaId, {
      nome: String(form.get("nome") ?? ""),
      email: String(form.get("email") ?? ""),
      senha: String(form.get("senha") ?? ""),
    });
  });
  voltar();
  return r;
}

export async function acaoSenhaLoginCliente(clinicaId: string, usuarioId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { redefinirSenhaCliente } = await import("@/lib/cliente/auth");
  const r = await tentar("Senha trocada. A pessoa saiu de todos os aparelhos.", async () =>
    redefinirSenhaCliente(await db(), admin.id, clinicaId, usuarioId, String(form.get("senha") ?? "")),
  );
  voltar();
  return r;
}

export async function acaoRemoverLoginCliente(clinicaId: string, usuarioId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { removerAcessoCliente } = await import("@/lib/cliente/auth");
  const r = await tentar("Login removido.", async () => removerAcessoCliente(await db(), admin.id, clinicaId, usuarioId));
  voltar();
  return r;
}

export async function acaoCriarAdminPainel(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { criarAdminPainel } = await import("@/lib/cliente/admin-painel");
  const r = await tentar("Administrador criado. Ele entra em clientes.syngroup.online com esse login e senha.", async () => {
    await criarAdminPainel(await db(), admin.id, { nome: String(form.get("nome") ?? ""), login: String(form.get("login") ?? ""), senha: String(form.get("senha") ?? "") });
  });
  voltar();
  return r;
}

export async function acaoSenhaAdminPainel(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { redefinirSenhaAdminPainel } = await import("@/lib/cliente/admin-painel");
  const r = await tentar("Senha trocada. Ele saiu de todos os aparelhos.", async () => redefinirSenhaAdminPainel(await db(), admin.id, id, String(form.get("senha") ?? "")));
  voltar();
  return r;
}

export async function acaoRemoverAdminPainel(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { removerAdminPainel } = await import("@/lib/cliente/admin-painel");
  const r = await tentar("Administrador removido.", async () => removerAdminPainel(await db(), admin.id, id));
  voltar();
  return r;
}

/** WhatsApp de suporte da SYN (botões "Falar com a SYN" e "Esqueci minha senha" do painel do cliente). */
export async function acaoSuporteSyn(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarSuporteSyn } = await import("@/lib/cliente/recursos");
  const r = await tentar("Número salvo. Os botões do painel do cliente já abrem esse WhatsApp.", async () => salvarSuporteSyn(await db(), admin.id, String(form.get("numero") ?? "")));
  voltar();
  return r;
}
