"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirCliente } from "@/lib/cliente/sessao";
import { CAMPOS_CLIENTE, clientePreencher } from "@/lib/contratos/contratos";
import { avisoReal } from "@/lib/contratos/avisar";

/** O cliente envia os dados dele para o contrato (só da empresa da sessão). */
export async function acaoPreencherContrato(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  if (c.admin) return { erro: "No modo administrador não dá para preencher o contrato pelo cliente." };
  const dados = Object.fromEntries(CAMPOS_CLIENTE.map(([k]) => [k, String(f.get(k) ?? "")]));
  const banco = await db();
  const r = await tentar("Dados enviados! Agora baixe o contrato, assine no gov.br e envie o PDF assinado aqui embaixo.", async () =>
    clientePreencher(banco, c.clinicaId, id, dados, avisoReal(banco)),
  );
  revalidatePath("/portal", "layout");
  return r;
}
