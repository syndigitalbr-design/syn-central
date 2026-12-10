"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { PROMPT_PADRAO_IA_GRUPO, salvarConfigIaGrupo } from "@/lib/ia-grupo-dono";

export async function acaoConfigIaGrupo(_: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const padrao = f.get("restaurar") === "on";
  const r = await tentar(padrao ? "Prompt voltou ao padrão." : "Salvo. Vale para a próxima mensagem nos grupos Fale com a IA.", async () =>
    salvarConfigIaGrupo(await db(), admin.id, {
      recursoInstanciaId: String(f.get("numero") ?? "") || null,
      prompt: padrao ? PROMPT_PADRAO_IA_GRUPO : String(f.get("prompt") ?? ""),
      ligada: f.get("ligada") === "on",
    }),
  );
  revalidatePath("/configuracoes");
  return r;
}
