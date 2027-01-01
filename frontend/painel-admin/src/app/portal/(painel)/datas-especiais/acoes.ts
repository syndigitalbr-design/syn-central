"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirCliente } from "@/lib/cliente/sessao";

/** O cliente salva as datas especiais DELE (sempre a empresa da sessão; o navegador não escolhe). */
export async function acaoDatasEspeciaisCliente(_: Resultado, f: FormData): Promise<Resultado> {
  const c = await exigirCliente();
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
    const hoje = await hojeDoCliente(banco, c.clinicaId);
    const datas = await salvarDatasEspeciais(banco, null, c.clinicaId, dados, hoje, c.admin ? "admin" : "cliente");
    marcados = await reservasEmDiaFechado(banco, c.clinicaId, datas);
  });
  revalidatePath("/portal/datas-especiais");
  return r?.ok ? { ...r, ok: r.ok + marcados } : r;
}
