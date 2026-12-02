"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirCliente } from "@/lib/cliente/sessao";

/** O cliente salva o jeito da IA dele (só a própria empresa, a da sessão). */
export async function acaoMinhaIa(_: Resultado, f: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  const { definirComportamentoCliente, ehPrioridade, lerComportamento, arvoreComportamento } = await import("@/lib/ia-contexto");
  const banco = await db();
  // só subnichos com prompt e fora da proteção: o resto que vier do formulário é ignorado
  const validos = new Set(
    arvoreComportamento(await lerComportamento(banco))
      .filter((n) => !ehPrioridade(n))
      .flatMap((n) => n.subs.filter((s) => s.texto.trim()).map((s) => s.id)),
  );
  const ids = [...f].flatMap(([campo, v]) => ((campo === "ids" || campo.startsWith("uma:")) && v && validos.has(String(v)) ? [String(v)] : []));
  const r = await tentar("Pronto! A sua IA já conversa desse jeito na próxima resposta.", async () => definirComportamentoCliente(banco, null, c.clinicaId, ids));
  revalidatePath("/portal", "layout");
  return r;
}
