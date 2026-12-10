"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import type { Resposta } from "@/lib/formulario-base";

/** O cliente salva (sozinho, enquanto responde) ou envia as respostas. A clínica vem SEMPRE da sessão. */
async function responderQual(qual: "geral" | "agenda", respostas: Record<string, Resposta>, finalizar: boolean): Promise<string | null> {
  const c = await exigirCliente();
  try {
    const { lerFormulario, progresso, responder } = await import("@/lib/formulario-cliente");
    const banco = await db();
    const quem = c.admin ? `${c.nome} (administrador)` : c.nome;
    await responder(banco, c.clinicaId, respostas, { finalizar, quem, qual });
    if (finalizar) {
      // 09/12/2026: avisa o grupo da SYN "Formulários respondidos" (por fora: nunca atrapalha o envio)
      void (async () => {
        const f = await lerFormulario(banco, c.clinicaId, qual);
        if (!f) return;
        const { avisarFormularioRespondido } = await import("@/lib/avisos-grupo");
        const { depsAvisos } = await import("@/lib/avisos-grupo-deps");
        await avisarFormularioRespondido(banco, await depsAvisos(banco), c.clinicaId, { quem, ...progresso(f), quando: f.respondidoEm ?? new Date().toISOString(), qual });
      })().catch((e) => console.error("[formulário] aviso no grupo", e instanceof Error ? e.message : e));
      // era o que faltava? então a implantação fica pronta (Em implantação → Ativa)
      const { concluirImplantacaoSePronta } = await import("@/lib/pendencias-cliente");
      await concluirImplantacaoSePronta(banco, c.clinicaId).catch(() => undefined);
      revalidatePath("/portal", "layout");
    }
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Não deu para salvar agora. Tente de novo.";
  }
}

export async function acaoResponderFormulario(respostas: Record<string, Resposta>, finalizar: boolean): Promise<string | null> {
  return responderQual("geral", respostas, finalizar);
}

/** Ficha da agenda (10/12/2026). */
export async function acaoResponderFichaAgenda(respostas: Record<string, Resposta>, finalizar: boolean): Promise<string | null> {
  return responderQual("agenda", respostas, finalizar);
}
