import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { clinicaDoAdminPainel } from "./admin-painel";
import { COOKIE_CLIENTE, sessaoCliente, type ClienteLogado } from "./auth";

/** Opções do cookie do cliente: só do endereço app., o JavaScript não lê, volta junto de links. */
export function opcoesCookieCliente() {
  return { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 86_400 };
}

export const clienteAtual = cache(async (): Promise<ClienteLogado | null> => {
  const token = (await cookies()).get(COOKIE_CLIENTE)?.value;
  if (!token) return null;
  return sessaoCliente(await db(), token);
});

/** Use no começo de toda tela e ação do painel do cliente: sem login, vai para /entrar. */
export async function exigirCliente(): Promise<ClienteLogado> {
  const c = await clienteAtual();
  if (c) return c;
  if (await adminPainelAtual()) redirect("/escolher");
  redirect("/entrar");
}

/** Administrador do painel do cliente desta sessão (com ou sem cliente escolhido), ou null. */
export const adminPainelAtual = cache(async () => {
  const token = (await cookies()).get(COOKIE_CLIENTE)?.value;
  if (!token) return null;
  return clinicaDoAdminPainel(await db(), token);
});
