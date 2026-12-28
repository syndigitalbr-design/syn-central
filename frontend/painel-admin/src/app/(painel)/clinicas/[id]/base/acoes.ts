"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { adicionarNaBase, editarItemBase, removerDaBase } from "@/lib/ia-contexto";

const atualizar = (id: string) => revalidatePath(`/clinicas/${id}/base`);

export async function acaoAdicionarTexto(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Entrou na base de dados. A IA já usa na próxima mensagem.", async () =>
    adicionarNaBase(await db(), admin.id, id, { nome: String(form.get("nome") ?? ""), texto: String(form.get("texto") ?? ""), origem: "texto" }),
  );
  atualizar(id);
  return r;
}

export async function acaoEditarItem(id: string, itemId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Salvo. A IA já usa na próxima mensagem.", async () =>
    editarItemBase(await db(), admin.id, id, itemId, {
      nome: String(form.get("nome") ?? ""),
      texto: String(form.get("texto") ?? ""),
      ativo: form.get("ativo") === "on",
      // só itens com arquivo guardado mostram a caixa "A IA pode mandar" (18/12/2026)
      iaEnvia: form.has("temArquivo") ? form.get("iaEnvia") === "on" : undefined,
    }),
  );
  atualizar(id);
  return r;
}

export async function acaoRemoverItem(id: string, itemId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Removido da base de dados.", async () => removerDaBase(await db(), admin.id, id, itemId));
  atualizar(id);
  return r;
}

/** Mostra ou esconde a tela Catálogos no painel do cliente (28/12/2026). */
export async function acaoLigarCatalogos(id: string, ligar: boolean): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { ligarCatalogos } = await import("@/lib/catalogos");
  const r = await tentar(ligar ? "Ligado. O cliente já vê a tela Catálogos no painel dele." : "Desligado. O cliente não vê mais a tela; os catálogos continuam valendo.", async () => ligarCatalogos(await db(), admin.id, id, ligar));
  atualizar(id);
  return r;
}

/** Follow-up com IA do cliente (ligado, horas, máximo, instrução). */
export async function acaoSalvarFollowup(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarFollowup } = await import("@/lib/ia-followup");
  const ligado = form.get("ligado") === "on";
  const r = await tentar(ligado ? "Follow-up ligado. Vale a partir de agora." : "Follow-up salvo (desligado).", async () =>
    salvarFollowup(await db(), admin.id, id, {
      ligado,
      horas: Number(form.get("horas")),
      maximo: Number(form.get("maximo")),
      instrucao: String(form.get("instrucao") ?? ""),
    }),
  );
  revalidatePath(`/clinicas/${id}/followup`);
  return r;
}
