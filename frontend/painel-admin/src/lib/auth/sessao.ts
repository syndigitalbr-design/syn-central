import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { sessaoAtual, type AdminLogado } from "./servico";

export const COOKIE_SESSAO = "syn_sessao";
export const COOKIE_2FA = "syn_2fa";

/** Cookie que o JavaScript do navegador não lê e que não vai para outros sites. */
export function opcoesCookie(maxAgeSegundos?: number) {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(maxAgeSegundos ? { maxAge: maxAgeSegundos } : {}),
  };
}

/** Admin logado nesta requisição (ou null). Lido uma vez por requisição. */
export const adminAtual = cache(async (): Promise<AdminLogado | null> => {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  if (!token) return null;
  return sessaoAtual(await db(), token, new Date());
});

/** Use no começo de toda página e ação do painel: sem login, vai para /entrar. */
export async function exigirAdmin(): Promise<AdminLogado> {
  const a = await adminAtual();
  if (!a) redirect("/entrar");
  return a;
}

/** Confere o login sem renovar o prazo (para telas que se atualizam sozinhas). */
export async function adminAtualSemRenovar(): Promise<AdminLogado | null> {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  if (!token) return null;
  const { env } = await import("@/lib/env");
  return sessaoAtual(await db(), token, new Date(), env().SESSION_IDLE_MINUTES, false);
}
