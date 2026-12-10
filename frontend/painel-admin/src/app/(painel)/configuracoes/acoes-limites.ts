"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import type { NivelPlano } from "@/lib/cliente/planos";

const inteiro = (v: FormDataEntryValue | null) => {
  const t = String(v ?? "").trim();
  return t === "" ? 0 : Number(t);
};

/** Configurações → Planos e limites: os números de cada plano, o recado e os textos dos avisos. */
export async function acaoSalvarLimites(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarConfigLimites } = await import("@/lib/limites-plano");
  const plano = (n: NivelPlano) => ({ contatosDia: inteiro(form.get(`${n}_contatos`)), respostasPorContato: inteiro(form.get(`${n}_respostas`)) });
  const r = await tentar("Limites salvos. Já valem para as próximas mensagens.", async () => {
    const { salvarDiasTestePadrao } = await import("@/lib/teste-gratis");
    await salvarDiasTestePadrao(await db(), admin.id, inteiro(form.get("teste_dias")));
    await salvarConfigLimites(await db(), admin.id, {
      planos: { start: plano("start"), pro: plano("pro"), elite: plano("elite") },
      teste: { contatosDia: inteiro(form.get("teste_contatos")), respostasPorContato: inteiro(form.get("teste_respostas")) },
      avisarEm: inteiro(form.get("avisarEm")),
      recado: String(form.get("recado") ?? ""),
      textoPerto: String(form.get("textoPerto") ?? ""),
      textoAtingido: String(form.get("textoAtingido") ?? ""),
    });
  });
  revalidatePath("/configuracoes");
  return r;
}
