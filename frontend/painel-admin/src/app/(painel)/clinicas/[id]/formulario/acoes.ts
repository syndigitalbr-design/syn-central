"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { exigirEscrita } from "@/lib/auth/sessao";
import type { Formulario } from "@/lib/formulario-base";

const erroDe = (e: unknown) => (e instanceof Error ? e.message.slice(0, 300) : "Não deu certo. Tente de novo.");
const atualizar = (id: string) => {
  revalidatePath(`/clinicas/${id}/formulario`);
  revalidatePath("/portal", "layout");
};

/** A IA monta o formulário a partir do pedido (ou converte um formulário colado). Não salva. */
export async function acaoGerarFormulario(id: string, pedido: string): Promise<{ estrutura?: Pick<Formulario, "titulo" | "intro" | "secoes">; erro?: string }> {
  await exigirEscrita();
  const banco = await db();
  const { lerChave } = await import("@/lib/integracoes/chaves");
  const chave = await lerChave(banco, "ANTHROPIC_API_KEY");
  if (!chave) return { erro: "Falta a chave da Anthropic em Configurações → APIs." };
  const { obterClinica } = await import("@/lib/clinicas");
  const c = await obterClinica(banco, id);
  if (!c) return { erro: "Cliente não encontrado." };
  try {
    const Anthropic = (await import("@anthropic-ai/sdk")).default;
    // formulário grande demora: espera até 5 min
    const cliente = new Anthropic({ apiKey: chave, maxRetries: 1, timeout: 300_000 });
    const { gerarFormularioIa } = await import("@/lib/formulario-cliente");
    return { estrutura: await gerarFormularioIa(cliente, pedido, { nome: c.nome, nicho: c.nicho, responsavel: c.responsavel }) };
  } catch (e) {
    return { erro: erroDe(e) };
  }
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
