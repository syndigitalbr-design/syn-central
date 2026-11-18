import "server-only";
import { z } from "zod";
import type { Resultado } from "@/components/formulario";

/**
 * Roda o trabalho de uma ação de formulário e transforma erro em mensagem na tela
 * (em vez de quebrar a página). Erros de redirecionamento do Next passam direto.
 */
export async function tentar(ok: string, trabalho: () => Promise<unknown>): Promise<Resultado> {
  try {
    await trabalho();
    return { ok };
  } catch (e) {
    if (e instanceof z.ZodError) return { erro: e.issues[0]?.message ?? "Dados inválidos." };
    if (e instanceof Error && !("digest" in e)) {
      console.error("[acao]", e);
      return { erro: e.message };
    }
    throw e;
  }
}
