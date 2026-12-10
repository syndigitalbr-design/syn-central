"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { lerConfigIaGrupo, PROMPT_PADRAO_IA_GRUPO, salvarConfigIaGrupo } from "@/lib/ia-grupo-dono";

export async function acaoConfigIaGrupo(_: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const padrao = f.get("restaurar") === "on";
  const r = await tentar(padrao ? "Prompt voltou ao padrão." : "Salvo. Vale para a próxima mensagem nos grupos Fale com a IA.", async () => {
    const banco = await db();
    // "ligada" não sai mais daqui (cada grupo tem o seu botão): fica o que já estava, para os grupos antigos
    const antes = await lerConfigIaGrupo(banco);
    await salvarConfigIaGrupo(banco, admin.id, {
      recursoInstanciaId: String(f.get("numero") ?? "") || null,
      prompt: padrao ? PROMPT_PADRAO_IA_GRUPO : String(f.get("prompt") ?? ""),
      ligada: antes.ligada,
    });
  });
  revalidatePath("/configuracoes");
  return r;
}
