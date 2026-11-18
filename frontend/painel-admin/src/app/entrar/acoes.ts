"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { confirmar2fa, entrarComSenha, sair } from "@/lib/auth/servico";
import { COOKIE_2FA, COOKIE_SESSAO, opcoesCookie } from "@/lib/auth/sessao";

export type EstadoEntrar = { etapa: "senha" | "codigo"; erro?: string };

/** Uma ação só para as duas etapas (o formulário diz em qual está). */
export async function entrar(_anterior: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
  return form.get("etapa") === "codigo" ? enviarCodigo(form) : enviarSenha(form);
}

async function enviarSenha(form: FormData): Promise<EstadoEntrar> {
  const email = String(form.get("email") ?? "");
  const senha = String(form.get("senha") ?? "");
  if (!email || !senha) return { etapa: "senha", erro: "Preencha e-mail e senha." };

  const r = await entrarComSenha(await db(), email, senha, new Date());
  if (!r.ok) {
    return {
      etapa: "senha",
      erro:
        r.motivo === "bloqueado"
          ? "Acesso bloqueado por 15 minutos depois de várias tentativas erradas. Tente de novo mais tarde."
          : "E-mail ou senha incorretos.",
    };
  }
  (await cookies()).set(COOKIE_2FA, r.pendente2fa, opcoesCookie(5 * 60));
  return { etapa: "codigo" };
}

async function enviarCodigo(form: FormData): Promise<EstadoEntrar> {
  const jar = await cookies();
  const pendente = jar.get(COOKIE_2FA)?.value;
  if (!pendente) return { etapa: "senha", erro: "O tempo para digitar o código acabou. Entre de novo." };

  const codigo = String(form.get("codigo") ?? "").replace(/\s/g, "");
  const r = await confirmar2fa(await db(), pendente, codigo, new Date());
  if (!r.ok) {
    return {
      etapa: "codigo",
      erro: "Código incorreto ou expirado. Confira o app autenticador e digite o código atual.",
    };
  }
  jar.delete(COOKIE_2FA);
  jar.set(COOKIE_SESSAO, r.token, opcoesCookie());
  redirect("/dashboard");
}

export async function sairDoPainel(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (token) await sair(await db(), token);
  jar.delete(COOKIE_SESSAO);
  redirect("/entrar");
}
