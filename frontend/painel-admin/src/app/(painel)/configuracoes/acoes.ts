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

export async function acaoSairOutros(_: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  const token = (await cookies()).get(COOKIE_SESSAO)?.value ?? "";
  const { encerrarOutrasSessoes } = await import("@/lib/auth/servico");
  const n = await encerrarOutrasSessoes(await db(), admin.id, token);
  return { ok: n ? `Pronto: ${n} ${n === 1 ? "aparelho saiu" : "aparelhos saíram"}.` : "Não havia outros aparelhos." };
}

export async function acaoSalvarApi(nome: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  const { salvarChave } = await import("@/lib/integracoes/chaves");
  const remover = form.get("remover") === "1";
  const r = await tentar(remover ? "Removida." : "Salva.", async () =>
    salvarChave(await db(), admin.id, nome, remover ? "" : String(form.get("valor") ?? "")),
  );
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoTestarApi(qual: "evolution" | "telegram", _: Resultado, _f: FormData): Promise<Resultado> {
  await exigirAdmin();
  try {
    if (qual === "evolution") {
      const { evolution } = await import("@/lib/integracoes/evolution");
      const n = await (await evolution()).testar();
      return { ok: `Evolution respondeu. ${n} ${n === 1 ? "conexão de WhatsApp" : "conexões de WhatsApp"} cadastradas.` };
    }
    const { telegram } = await import("@/lib/integracoes/telegram");
    return { ok: `Telegram respondeu: bot @${await (await telegram()).quemSouEu()}.` };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não respondeu." };
  }
}
