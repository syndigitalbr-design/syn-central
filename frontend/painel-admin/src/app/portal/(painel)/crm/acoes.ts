"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { moverNoCrm, salvarNoCrm } from "@/lib/cliente/crm";
import { exigirCliente } from "@/lib/cliente/sessao";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { exigirAcesso } from "@/lib/cliente/planos";

/** O CRM é do plano ELITE (28/11/2026): recusa também pelo servidor, não só na tela. */
async function exigirCrm(clinicaId: string) {
  exigirAcesso((await configuracaoCliente(await db(), clinicaId))?.plano, "crm");
}

/** Arrastar o cartão (ou escolher a etapa): a clínica vem SEMPRE da sessão. */
export async function acaoMoverCrm(contatoId: string, etapa: string): Promise<string | null> {
  const c = await exigirCliente();
  try {
    await exigirCrm(c.clinicaId);
    await moverNoCrm(await db(), c.clinicaId, contatoId, etapa);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Não deu para mover agora.";
  } finally {
    revalidatePath("/portal/crm");
  }
}

export async function acaoSalvarCrm(contatoId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  const r = await tentar("Salvo.", async () => {
    await exigirCrm(c.clinicaId);
    return salvarNoCrm(await db(), c.clinicaId, contatoId, {
      etapa: String(form.get("etapa") ?? ""),
      valor: String(form.get("valor") ?? ""),
      proximoContato: String(form.get("proximo") ?? ""),
      notas: String(form.get("notas") ?? ""),
    });
  });
  revalidatePath("/portal/crm");
  return r;
}
