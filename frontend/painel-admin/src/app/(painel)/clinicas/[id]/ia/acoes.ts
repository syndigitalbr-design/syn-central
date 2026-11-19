"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { conferirEdicao } from "@/lib/edicao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { alternarIa, definirModo, type ModoResposta, salvarIa, salvarTeste } from "@/lib/ia";

export async function acaoSalvarIa(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Configuração da IA salva. Vale a partir da próxima mensagem.", async () => {
    await conferirEdicao(await db(), admin.id, id, ["ia.salvar"], form);
    return salvarIa(await db(), admin.id, id, {
      prompt: String(form.get("prompt") ?? ""),
      modelo: String(form.get("modelo") ?? ""),
      limiteReais: String(form.get("limiteReais") ?? "0"),
    });
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

export async function acaoAlternarIa(id: string, ligar: boolean, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(ligar ? "IA ligada." : "IA desligada.", async () =>
    alternarIa(await db(), admin.id, id, ligar),
  );
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

const OK_MODO: Record<ModoResposta, string> = {
  desligado: "Atendimento desligado. As mensagens continuam sendo gravadas e aparecem em Conversas.",
  teste: "Modo teste ligado. A clínica responde com a mensagem de teste, sem IA.",
  ia: "IA ligada. Ela responde sozinha no WhatsApp.",
};

export async function acaoDefinirModo(id: string, modo: ModoResposta, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(OK_MODO[modo] ?? "Modo trocado.", async () => definirModo(await db(), admin.id, id, modo));
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

export async function acaoSalvarTeste(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Modo teste salvo. Vale a partir da próxima mensagem.", async () => {
    await conferirEdicao(await db(), admin.id, id, ["ia.teste.salvar"], form);
    return salvarTeste(await db(), admin.id, id, {
      mensagem: String(form.get("mensagem") ?? ""),
      numeros: String(form.get("numeros") ?? ""),
    });
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}
