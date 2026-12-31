"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { criarAcessoCliente, redefinirSenhaCliente, removerAcessoCliente } from "@/lib/cliente/auth";

export async function acaoCriarAcessoCliente(clinicaId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Acesso criado. Mande o endereço, o e-mail e a senha para a pessoa.", async () =>
    criarAcessoCliente(await db(), admin.id, clinicaId, {
      nome: String(form.get("nome") ?? ""),
      email: String(form.get("email") ?? ""),
      senha: String(form.get("senha") ?? ""),
    }),
  );
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoRedefinirSenhaCliente(clinicaId: string, usuarioId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Senha trocada. A pessoa saiu de todos os aparelhos e entra com a nova.", async () =>
    redefinirSenhaCliente(await db(), admin.id, clinicaId, usuarioId, String(form.get("senha") ?? "")),
  );
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoRemoverAcessoCliente(clinicaId: string, usuarioId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Acesso removido.", async () => removerAcessoCliente(await db(), admin.id, clinicaId, usuarioId));
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoPlanoDoCliente(clinicaId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { definirPlanoCliente } = await import("@/lib/cliente/painel");
  const { ehTeste, garantirTeste, lerDiasTestePadrao } = await import("@/lib/teste-gratis");
  const plano = String(form.get("plano") ?? "");
  const dias = await lerDiasTestePadrao(await db());
  const r = await tentar(ehTeste(plano) ? `Teste grátis ligado: começou hoje, com ${dias} ${dias === 1 ? "dia" : "dias"}. Ajuste os dias e a hora logo abaixo.` : "Plano salvo. Já aparece no painel do cliente.", async () => {
    await definirPlanoCliente(await db(), clinicaId, plano);
    if (ehTeste(plano)) await garantirTeste(await db(), admin.id, clinicaId);
  });
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  revalidatePath("/configuracoes");
  return r;
}

/** Teste grátis (09/12/2026): quantos dias e a hora em que termina; conta de novo a partir de hoje. */
export async function acaoTesteGratis(clinicaId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarTeste } = await import("@/lib/teste-gratis");
  const r = await tentar("Teste grátis salvo: a contagem recomeçou a partir de hoje.", async () => {
    await salvarTeste(await db(), admin.id, clinicaId, Number(form.get("dias")), String(form.get("hora") ?? ""));
  });
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  revalidatePath("/configuracoes");
  revalidatePath("/clinicas");
  return r;
}

/** Liga ou desliga os avisos nos grupos e o desligamento da IA no fim do teste grátis (30/12/2026). */
export async function acaoFimDoTeste(clinicaId: string, ligar: boolean, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { ligarFimDoTeste } = await import("@/lib/teste-gratis-fim");
  const r = await tentar(ligar ? "Ligado. Os grupos recebem os avisos e a IA desliga no fim do teste." : "Desligado. Os grupos não recebem os avisos e a IA continua atendendo depois do fim do teste.", async () =>
    ligarFimDoTeste(await db(), admin.id, clinicaId, ligar),
  );
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  revalidatePath("/configuracoes");
  return r;
}

/** Limite só deste cliente (04/12/2026). Campo vazio = segue o plano. */
export async function acaoLimitesDoCliente(clinicaId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarLimitesDoCliente } = await import("@/lib/limites-plano");
  const n = (k: string) => {
    const t = String(form.get(k) ?? "").trim();
    return t === "" ? null : Number(t);
  };
  const r = await tentar("Limite do cliente salvo.", async () =>
    salvarLimitesDoCliente(await db(), admin.id, clinicaId, { contatosDia: n("contatosDia"), respostasPorContato: n("respostasPorContato"), recado: String(form.get("recado") ?? "") }),
  );
  revalidatePath(`/clinicas/${clinicaId}/acesso`);
  revalidatePath("/configuracoes");
  return r;
}
