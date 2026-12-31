"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import {
  cancelarContrato,
  CAMPOS_SYN_FIXOS,
  criarContrato,
  excluirRascunho,
  liberarContratos,
  liberarParaCliente,
  salvarCamposSyn,
  salvarDadosSyn,
  salvarModelo,
} from "@/lib/contratos/contratos";
import { avisoReal } from "@/lib/contratos/avisar";

const atualizar = () => revalidatePath("/", "layout");

export async function acaoDadosSyn(_: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const dados = Object.fromEntries(CAMPOS_SYN_FIXOS.map(([c]) => [c, String(f.get(c) ?? "")]));
  const r = await tentar("Dados da SYN salvos (cifrados). Valem para todo contrato novo e para os ainda não preenchidos.", async () => salvarDadosSyn(await db(), admin.id, dados));
  atualizar();
  return r;
}

export async function acaoSalvarModelo(id: string | null, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(id ? "Modelo salvo (nova versão). Contratos já criados não mudam." : "Modelo criado.", async () =>
    salvarModelo(await db(), admin.id, {
      id: id ?? undefined,
      nome: String(f.get("nome") ?? ""),
      plano: String(f.get("plano") ?? ""),
      conteudo: String(f.get("conteudo") ?? ""),
      ativo: id ? f.get("ativo") === "on" : true,
    }),
  );
  atualizar();
  return r;
}

export async function acaoCriarContrato(clinicaId: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let id = "";
  const r = await tentar("", async () => {
    id = await criarContrato(await db(), admin.id, clinicaId, String(f.get("modelo") ?? ""));
  });
  if (r?.erro) return r;
  atualizar();
  redirect(`/contratos/${id}`);
}

export async function acaoCamposContrato(id: string, campos: string[], _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const valores = Object.fromEntries(campos.map((c) => [c, String(f.get(c) ?? "")]));
  const r = await tentar("Campos salvos.", async () => salvarCamposSyn(await db(), admin.id, id, valores));
  atualizar();
  return r;
}

export async function acaoLiberarContrato(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const banco = await db();
  const r = await tentar("Liberado: o cliente já vê o contrato no painel dele e o grupo foi avisado.", async () => liberarParaCliente(banco, admin.id, id, avisoReal(banco)));
  atualizar();
  return r;
}

export async function acaoCancelarContrato(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Contrato cancelado.", async () => cancelarContrato(await db(), admin.id, id));
  atualizar();
  return r;
}

/** Apaga o rascunho e volta para a lista. */
export async function acaoExcluirRascunho(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("", async () => excluirRascunho(await db(), admin.id, id));
  if (r?.erro) return r;
  atualizar();
  redirect("/contratos");
}

export async function acaoAcessoContratos(alvoId: string, liberar: boolean, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(liberar ? "Acesso aos contratos liberado." : "Acesso aos contratos tirado.", async () => liberarContratos(await db(), admin.id, alvoId, liberar));
  atualizar();
  return r;
}
