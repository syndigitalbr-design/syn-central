"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { ehDono } from "@/lib/auth/acessos";
import { exigirEscrita } from "@/lib/auth/sessao";

/**
 * Configurações (26/11/2026):
 *  - Acessos → o administrador do painel do cliente (SÓ UM, os sócios usam o mesmo login). Só o dono mexe.
 *  - Painel do cliente → o WhatsApp de suporte da SYN.
 * Os logins de cada cliente se criam só dentro do cliente (Clientes → cliente → Acesso do cliente).
 */
const voltar = () => revalidatePath("/configuracoes");
const SO_DONO = "Só o dono (syndigital.br@gmail.com) mexe no administrador do painel do cliente.";

export async function acaoCriarAdminPainel(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  if (!ehDono(admin.email)) return { erro: SO_DONO };
  const { criarAdminPainel } = await import("@/lib/cliente/admin-painel");
  const r = await tentar("Administrador criado. Vocês dois entram em clientes.syngroup.online com esse login e senha.", async () => {
    await criarAdminPainel(await db(), admin.id, { nome: String(form.get("nome") ?? ""), login: String(form.get("login") ?? ""), senha: String(form.get("senha") ?? "") });
  });
  voltar();
  return r;
}

export async function acaoLoginAdminPainel(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  if (!ehDono(admin.email)) return { erro: SO_DONO };
  const { alterarLoginAdminPainel } = await import("@/lib/cliente/admin-painel");
  const r = await tentar("Login trocado. Quem já estava dentro continua dentro.", async () =>
    alterarLoginAdminPainel(await db(), admin.id, id, { login: String(form.get("login") ?? ""), nome: String(form.get("nome") ?? "") }),
  );
  voltar();
  return r;
}

export async function acaoSenhaAdminPainel(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  if (!ehDono(admin.email)) return { erro: SO_DONO };
  const { redefinirSenhaAdminPainel } = await import("@/lib/cliente/admin-painel");
  const r = await tentar("Senha trocada. Todos os aparelhos saíram e entram com a nova.", async () => redefinirSenhaAdminPainel(await db(), admin.id, id, String(form.get("senha") ?? "")));
  voltar();
  return r;
}

export async function acaoRemoverAdminPainel(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  if (!ehDono(admin.email)) return { erro: SO_DONO };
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
