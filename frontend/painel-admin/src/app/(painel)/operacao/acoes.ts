"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import {
  adicionarNota,
  atualizarContato,
  criarContato,
  type DadosContato,
  type Etapa,
  moverEtapa,
  virarClinica,
} from "@/lib/crm";

const campos = (form: FormData): DadosContato => ({
  empresa: String(form.get("empresa") ?? ""),
  responsavel: String(form.get("responsavel") ?? ""),
  telefone: String(form.get("telefone") ?? ""),
  email: String(form.get("email") ?? ""),
  nicho: String(form.get("nicho") ?? ""),
  cidade: String(form.get("cidade") ?? ""),
  origem: String(form.get("origem") ?? ""),
  etapa: String(form.get("etapa") ?? "lead_frio") as Etapa,
  valorMensal: String(form.get("valorMensal") ?? ""),
  proximoContato: String(form.get("proximoContato") ?? ""),
  observacoes: String(form.get("observacoes") ?? ""),
});

export async function acaoNovoContato(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let id: string;
  try {
    id = await criarContato(await db(), admin.id, campos(form));
  } catch (e) {
    if (e instanceof z.ZodError) return { erro: e.issues[0]?.message ?? "Dados inválidos." };
    throw e;
  }
  revalidatePath("/operacao");
  redirect(`/operacao/${id}`);
}

export async function acaoSalvarContato(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Contato salvo.", async () => atualizarContato(await db(), admin.id, id, campos(form)));
  revalidatePath("/operacao", "layout");
  return r;
}

export async function acaoMoverEtapa(id: string, etapa: Etapa): Promise<void> {
  const admin = await exigirEscrita();
  await moverEtapa(await db(), admin.id, id, etapa);
  revalidatePath("/operacao", "layout");
}

export async function acaoNota(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Anotação salva.", async () =>
    adicionarNota(await db(), admin.id, id, String(form.get("texto") ?? "")),
  );
  revalidatePath(`/operacao/${id}`);
  return r;
}

export async function acaoVirarClinica(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let clinicaId: string;
  try {
    clinicaId = await virarClinica(await db(), admin.id, id);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para criar o cliente." };
  }
  revalidatePath("/", "layout");
  redirect(`/clinicas/${clinicaId}`);
}

/** Registrar contato com o lead (etapa 3): interação + resultado + próximo passo. */
export async function acaoRegistrarInteracao(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { registrarInteracao } = await import("@/lib/crm-interacoes");
  const { NOMES_ETAPA } = await import("@/lib/crm");
  let etapa = "";
  const r = await tentar("", async () => {
    const x = await registrarInteracao(await db(), admin.id, id, {
      tipo: String(form.get("tipo") ?? "") as never,
      resultado: String(form.get("resultado") ?? "") as never,
      conteudo: String(form.get("conteudo") ?? ""),
      proximoPasso: String(form.get("proximoPasso") ?? ""),
      proximoTipo: String(form.get("proximoTipo") ?? "followup") as never,
    });
    etapa = NOMES_ETAPA[x.etapa];
  });
  revalidatePath("/operacao", "layout");
  if (r?.erro) return r;
  return { ok: `Registrado. O lead está em “${etapa}”.` };
}
