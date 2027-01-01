"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";

/** A SYN salva as datas especiais do cliente (a mesma lista que o cliente edita no painel dele). */
export async function acaoDatasEspeciaisAdmin(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { hojeDoCliente, reservasEmDiaFechado, salvarDatasEspeciais } = await import("@/lib/datas-especiais");
  let marcados = "";
  const r = await tentar("Datas salvas. A IA já usa na próxima resposta.", async () => {
    let dados: unknown;
    try {
      dados = JSON.parse(String(f.get("dados") ?? "[]"));
    } catch {
      throw new Error("Não consegui ler a tela. Recarregue a página e tente de novo.");
    }
    const banco = await db();
    const hoje = await hojeDoCliente(banco, id);
    const datas = await salvarDatasEspeciais(banco, admin.id, id, dados, hoje, "admin");
    marcados = await reservasEmDiaFechado(banco, id, datas);
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r?.ok ? { ...r, ok: r.ok + marcados } : r;
}
