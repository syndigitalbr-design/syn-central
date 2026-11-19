"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { marcarPago, salvarVencimento } from "@/lib/financeiro-clinica";

export async function acaoMarcarPago(lancamentoId: string, pago: boolean, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(pago ? "Marcada como paga." : "Pagamento desfeito.", async () => marcarPago(await db(), admin.id, lancamentoId, pago));
  revalidatePath("/dashboard", "layout");
  return r;
}

export async function acaoVencimento(clinicaId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Dia do vencimento salvo.", async () =>
    salvarVencimento(await db(), admin.id, clinicaId, Number(form.get("dia"))),
  );
  revalidatePath("/dashboard", "layout");
  return r;
}
