"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { entrarComSenha, sair } from "@/lib/auth/servico";
import { COOKIE_SESSAO, opcoesCookie } from "@/lib/auth/sessao";
import { comLimiteDeLogin, ipDe, MSG_RECUSA_LOGIN } from "@/lib/seguranca/limite-login";

/** `ok` e `senhaErrada` só dizem à tela qual animação tocar (26/12/2026). */
export type EstadoEntrar = { erro?: string; senhaErrada?: boolean; ok?: boolean };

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
      senhaErrada: r.motivo !== "bloqueado",
      erro:
        r.motivo === "bloqueado"
          ? "Acesso bloqueado por 15 minutos depois de várias tentativas erradas. Tente de novo mais tarde."
          : "E-mail ou senha incorretos. Tente de novo.",
    };
  }
  const jar = await cookies();
  jar.set(COOKIE_SESSAO, r.token, opcoesCookie());
  // com a animação, quem abre o painel é a tela (por trás do ✓); sem JavaScript, o servidor manda direto
  if (form.get("animado") === "1") return { ok: true };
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
