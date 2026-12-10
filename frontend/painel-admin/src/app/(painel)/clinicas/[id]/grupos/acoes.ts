"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { montarN8nDoGrupo } from "@/lib/avisos-grupo";
import { adicionarPessoa, criarGrupoDoModelo, removerPessoa, salvarResponsavel, type ListaEquipe } from "@/lib/grupos-cliente";
import { evolution } from "@/lib/integracoes/evolution";
import { n8n } from "@/lib/integracoes/n8n";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const atualizar = (id: string) => {
  revalidatePath(`/clinicas/${id}/grupos`);
  revalidatePath(`/clinicas/${id}/conversas`);
  revalidatePath("/controle", "layout");
};

export async function acaoResponsavel(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Responsável salvo. Ele entra nos próximos grupos criados.", async () => salvarResponsavel(await db(), admin.id, id, texto(f, "nome"), texto(f, "numero")));
  atualizar(id);
  return r;
}

const lista = (l: string): ListaEquipe => (l === "vendedores" ? "vendedores" : "observadores");

export async function acaoAdicionarPessoa(id: string, l: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Pessoa adicionada. Ela entra nos próximos grupos criados.", async () => adicionarPessoa(await db(), admin.id, id, lista(l), texto(f, "nome"), texto(f, "numero")));
  atualizar(id);
  return r;
}

export async function acaoRemoverPessoa(id: string, l: string, numero: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Pessoa tirada da lista.", async () => removerPessoa(await db(), admin.id, id, lista(l), numero));
  atualizar(id);
  return r;
}

export async function acaoCriarGrupoModelo(id: string, modelo: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let extra = "";
  const r = await tentar("Grupo criado no WhatsApp e já recebendo os avisos.", async () => {
    const banco = await db();
    const g = await criarGrupoDoModelo(banco, await evolution(), admin.id, id, modelo);
    if (g.aviso) extra += ` Atenção: ${g.aviso} Dá para fazer pelo celular.`;
    if (g.funcao !== "avisos") return;
    try {
      await montarN8nDoGrupo(banco, await n8n(), admin.id, g.id);
    } catch {
      extra += " (O fluxo no n8n não foi criado agora; o grupo funciona do mesmo jeito. Dá para montar em Operação → Controle.)";
    }
  });
  if (r?.ok) r.ok += extra;
  atualizar(id);
  return r;
}
