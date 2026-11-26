"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { COOKIE_CLIENTE, entrarCliente, sairCliente } from "@/lib/cliente/auth";
import { adminPainelAtual, opcoesCookieCliente } from "@/lib/cliente/sessao";
import { escolherClinicaAdminPainel } from "@/lib/cliente/admin-painel";

export type EstadoEntrarCliente = { erro?: string } | null;

export async function entrarNoPainelCliente(_: EstadoEntrarCliente, form: FormData): Promise<EstadoEntrarCliente> {
  const r = await entrarCliente(await db(), String(form.get("email") ?? ""), String(form.get("senha") ?? ""));
  if (!r.ok) {
    return { erro: r.motivo === "bloqueado" ? "Acesso bloqueado por 15 minutos depois de várias tentativas erradas. Tente de novo mais tarde." : "Login ou senha incorretos." };
  }
  (await cookies()).set(COOKIE_CLIENTE, r.token, opcoesCookieCliente());
  redirect("/");
}

export async function sairDoPainelCliente(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_CLIENTE)?.value;
  if (token) await sairCliente(await db(), token);
  jar.delete(COOKIE_CLIENTE);
  redirect("/entrar");
}

/** Administrador do painel do cliente: passa a ver este cliente. */
export async function verClienteComoAdmin(clinicaId: string): Promise<void> {
  const token = (await cookies()).get(COOKIE_CLIENTE)?.value ?? "";
  if (!(await adminPainelAtual())) redirect("/entrar");
  await escolherClinicaAdminPainel(await db(), token, clinicaId);
  redirect("/");
}
