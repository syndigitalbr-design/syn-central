"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { entrarComSenha, sair } from "@/lib/auth/servico";
import { COOKIE_SESSAO, opcoesCookie } from "@/lib/auth/sessao";
import { comLimiteDeLogin, ipDe, MSG_RECUSA_LOGIN } from "@/lib/seguranca/limite-login";

export type EstadoEntrar = { erro?: string };

export async function entrar(_anterior: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
  const email = String(form.get("email") ?? "");
  const senha = String(form.get("senha") ?? "");
  if (!email || !senha) return { erro: "Preencha e-mail e senha." };

  // limite por IP e de logins ao mesmo tempo (auditoria 27/11/2026)
  const lim = await comLimiteDeLogin(ipDe(await headers()), async () => entrarComSenha(await db(), email, senha, new Date()));
  if (!lim.ok) return { erro: MSG_RECUSA_LOGIN[lim.motivo] };
  const r = lim.valor;
  if (!r.ok) {
    return {
      erro:
        r.motivo === "bloqueado"
          ? "Acesso bloqueado por 15 minutos depois de várias tentativas erradas. Tente de novo mais tarde."
          : "E-mail ou senha incorretos.",
    };
  }
  const jar = await cookies();
  jar.set(COOKIE_SESSAO, r.token, opcoesCookie());
  redirect("/inicio");
}

export async function sairDoPainel(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (token) {
    await sair(await db(), token);
    const { createHash } = await import("node:crypto");
    const { removerPresenca } = await import("@/lib/auth/presenca");
    removerPresenca(createHash("sha256").update(token).digest("hex"));
  }
  jar.delete(COOKIE_SESSAO);
  redirect("/entrar");
}
