"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { COOKIE_SESSAO, exigirAdmin } from "@/lib/auth/sessao";
import { atualizarPerfil, trocarSenha } from "@/lib/auth/servico";

export async function acaoSalvarPerfil(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  const foto = String(form.get("foto") ?? "");
  const r = await tentar("Perfil salvo.", async () =>
    atualizarPerfil(await db(), admin.id, {
      nome: String(form.get("nome") ?? ""),
      // "manter" = não mexeu na foto; "" = tirou a foto
      fotoUrl: foto === "manter" ? admin.fotoUrl : foto || null,
    }),
  );
  revalidatePath("/", "layout");
  return r;
}

export async function acaoTrocarSenha(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  const nova = String(form.get("nova") ?? "");
  if (nova !== String(form.get("repetir") ?? "")) return { erro: "A nova senha e a repetição não conferem." };
  const token = (await cookies()).get(COOKIE_SESSAO)?.value ?? "";
  return tentar("Senha trocada. Outras sessões abertas foram encerradas.", async () =>
    trocarSenha(await db(), admin.id, token, String(form.get("atual") ?? ""), nova),
  );
}
