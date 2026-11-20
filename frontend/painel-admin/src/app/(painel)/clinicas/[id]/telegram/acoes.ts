"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { conferirEdicao } from "@/lib/edicao";
import { registrarAuditoria } from "@/lib/auditoria";
import { exigirEscrita } from "@/lib/auth/sessao";
import { obterClinica } from "@/lib/clinicas";
import { telegram } from "@/lib/integracoes/telegram";
import { salvarTelegram } from "@/lib/telegram";

export async function acaoSalvarTelegram(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Telegram salvo.", async () => {
    await conferirEdicao(await db(), admin.id, id, ["telegram.salvar"], form);
    return salvarTelegram(await db(), admin.id, id, {
      chatId: String(form.get("chatId") ?? ""),
      link: String(form.get("link") ?? ""),
    });
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

export async function acaoTesteTelegram(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const banco = await db();
  const c = await obterClinica(banco, id);
  if (!c?.telegram.chatId) return { erro: "Salve o Chat ID do grupo antes de enviar o teste." };
  const quando = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const r = await tentar("Mensagem de teste enviada. Confira o grupo.", async () =>
    (await telegram()).enviar(
      c.telegram.chatId!,
      `✅ Teste do painel SYN\nCliente: ${c.nome}\nEnviado por ${admin.nome} em ${quando}`,
    ),
  );
  await registrarAuditoria(banco, {
    adminId: admin.id, acao: "telegram.teste", alvo: id, depois: r?.erro ? { erro: r.erro } : null, sucesso: !r?.erro,
  });
  return r;
}
