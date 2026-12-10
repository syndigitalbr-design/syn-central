"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { exigirAdmin, exigirEscrita } from "@/lib/auth/sessao";

const erroDe = (e: unknown) => (e instanceof Error ? e.message.slice(0, 300) : "Não deu certo. Tente de novo.");
const atualizar = (id: string) => {
  revalidatePath(`/clinicas/${id}/formulario`);
  revalidatePath("/portal", "layout");
};

/**
 * A IA monta o formulário a partir do pedido (ou converte um formulário colado). Não salva. Desde
 * 09/12/2026 roda em segundo plano: esta ação só começa; a tela pergunta com acaoEstadoGeracao.
 */
export async function acaoGerarFormulario(id: string, d: { pedido: string; padrao: string; nicho: string }): Promise<{ erro?: string }> {
  const admin = await exigirEscrita();
  const banco = await db();
  const { lerChave } = await import("@/lib/integracoes/chaves");
  const chave = await lerChave(banco, "ANTHROPIC_API_KEY");
  if (!chave) return { erro: "Falta a chave da Anthropic em Configurações → APIs." };
  try {
    const Anthropic = (await import("@anthropic-ai/sdk")).default;
    // formulário grande demora: espera até 10 min
    const cliente = new Anthropic({ apiKey: chave, maxRetries: 1, timeout: 600_000 });
    const { comecarGeracao } = await import("@/lib/formulario-geracao");
    const { montarPedido } = await import("@/lib/formulario-cliente");
    await comecarGeracao(banco, id, montarPedido(d), admin.nome.trim().split(/\s+/)[0] ?? "", cliente, new Date(), d.nicho);
    return {};
  } catch (e) {
    return { erro: erroDe(e) };
  }
}

/** "Salvar como padrão": o formulário modelo que aparece para todos os clientes. */
export async function acaoSalvarPadrao(texto: string): Promise<string | null> {
  const admin = await exigirEscrita();
  try {
    const { salvarFormularioPadrao } = await import("@/lib/formulario-cliente");
    await salvarFormularioPadrao(await db(), admin.id, texto);
    return null;
  } catch (e) {
    return erroDe(e);
  }
}

/** Como está a geração (a tela pergunta até ficar pronta, mesmo depois de sair e voltar). */
export async function acaoEstadoGeracao(id: string) {
  await exigirAdmin();
  const { lerGeracao } = await import("@/lib/formulario-geracao");
  return lerGeracao(await db(), id);
}

/** A tela já pôs o formulário gerado no editor. */
export async function acaoLimparGeracao(id: string) {
  await exigirEscrita();
  const { limparGeracao } = await import("@/lib/formulario-geracao");
  await limparGeracao(await db(), id);
}

export async function acaoSalvarFormulario(id: string, estrutura: unknown): Promise<string | null> {
  const admin = await exigirEscrita();
  try {
    const { salvarEstrutura } = await import("@/lib/formulario-cliente");
    await salvarEstrutura(await db(), admin.id, id, estrutura);
    atualizar(id);
    return null;
  } catch (e) {
    return erroDe(e);
  }
}

export async function acaoEnviarFormulario(id: string, enviar: boolean): Promise<string | null> {
  const admin = await exigirEscrita();
  try {
    const { enviarAoCliente } = await import("@/lib/formulario-cliente");
    await enviarAoCliente(await db(), admin.id, id, enviar);
    atualizar(id);
    return null;
  } catch (e) {
    return erroDe(e);
  }
}

export async function acaoApagarFormulario(id: string): Promise<string | null> {
  const admin = await exigirEscrita();
  try {
    const { apagarFormulario } = await import("@/lib/formulario-cliente");
    await apagarFormulario(await db(), admin.id, id);
    atualizar(id);
    return null;
  } catch (e) {
    return erroDe(e);
  }
}

/** As respostas viram um item da Base de dados da IA (a IA passa a usar na próxima mensagem). */
export async function acaoRespostasParaBase(id: string): Promise<string | null> {
  const admin = await exigirEscrita();
  try {
    const banco = await db();
    const { lerFormulario, respostasEmTexto } = await import("@/lib/formulario-cliente");
    const f = await lerFormulario(banco, id);
    if (!f?.respostas || !Object.keys(f.respostas).length) return "Ainda não há respostas.";
    const { adicionarNaBase } = await import("@/lib/ia-contexto");
    const quando = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
    await adicionarNaBase(banco, admin.id, id, { nome: `Respostas do formulário (${quando})`, texto: respostasEmTexto(f), origem: "texto" });
    revalidatePath(`/clinicas/${id}/base`);
    return null;
  } catch (e) {
    return erroDe(e);
  }
}
