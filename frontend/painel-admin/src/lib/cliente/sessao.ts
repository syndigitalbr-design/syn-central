import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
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
  if (!c) redirect("/entrar");
  return c;
}
