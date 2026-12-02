import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { sessaoAtual, type AdminLogado } from "./servico";

export const COOKIE_SESSAO = "syn_sessao";

/**
 * Cookie que o JavaScript do navegador não lê. SameSite "lax" (25/11/2026; antes "strict"): vai
 * junto quando a pessoa VOLTA de outro site para o painel por um link/redirecionamento (ex.: a volta
 * do Google em /api/google/retorno), mas nunca em envios (POST) vindos de outros sites. Tudo que
 * muda dados no painel é POST (as ações do Next conferem a origem), então continua protegido.
 */
export function opcoesCookie(maxAgeSegundos?: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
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
  // área bloqueada para esta pessoa (Configurações → Acessos): volta para uma liberada (02/12/2026)
  if (a.areasBloqueadas.length) {
    const { areaDoCaminho, primeiraLiberada } = await import("./areas");
    const area = areaDoCaminho((await headers()).get("x-syn-caminho") ?? "");
    if (area && a.areasBloqueadas.includes(area)) redirect(primeiraLiberada(a.areasBloqueadas));
  }
  return a;
}

export const MSG_SO_LEITURA = "Seu acesso é só leitura: você pode ver tudo, mas não pode mudar nada. Peça ao dono para liberar.";

/** Erro de quem é só leitura tentando mudar algo (as ações transformam em aviso na tela). */
export class SoLeitura extends Error {
  constructor() {
    super(MSG_SO_LEITURA);
    this.name = "SoLeitura";
  }
}

/**
 * Use no começo de toda AÇÃO que muda alguma coisa (item K da lista A–L): exige login e
 * recusa quem tem acesso "só leitura". Páginas e ações que só leem usam exigirAdmin.
 */
export async function exigirEscrita(): Promise<AdminLogado> {
  const a = await exigirAdmin();
  if (a.papel === "leitura") throw new SoLeitura();
  return a;
}

/** Confere o login sem renovar o prazo (para telas que se atualizam sozinhas). */
export async function adminAtualSemRenovar(): Promise<AdminLogado | null> {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  if (!token) return null;
  const { env } = await import("@/lib/env");
  return sessaoAtual(await db(), token, new Date(), env().SESSION_IDLE_MINUTES, false);
}
