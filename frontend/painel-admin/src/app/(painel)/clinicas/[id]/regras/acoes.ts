"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { conferirEdicao } from "@/lib/edicao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { horariosDoFormulario, salvarHorarioNoTeste, salvarRegras } from "@/lib/regras";

export async function acaoSalvarRegras(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Horário da IA salvo.", async () => {
    await conferirEdicao(await db(), admin.id, id, ["regras.salvar"], form);
    return salvarRegras(await db(), admin.id, id, {
      horarios: horariosDoFormulario(form),
      pausaHumanaMinutos: String(form.get("pausaHumanaMinutos") ?? ""),
    });
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

/** Dias específicos (a mesma lista que o cliente edita no painel dele). */
export async function acaoDiasIaAdmin(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarDiasIa } = await import("@/lib/horario-ia-dias");
  const r = await tentar("Dias salvos. A IA já segue.", async () => salvarDiasIa(await db(), admin.id, id, JSON.parse(String(form.get("dados") ?? "[]")), "admin"));
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

/** Horário da IA também na conversa de teste (aba IA, Reservas e painel do cliente). */
export async function acaoHorarioNoTeste(id: string, ligar: boolean, _: Resultado, _form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(
    ligar ? "Pronto: a conversa de teste agora segue o horário da IA." : "Pronto: a conversa de teste volta a responder a qualquer hora.",
    async () => salvarHorarioNoTeste(await db(), admin.id, id, ligar),
  );
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}
