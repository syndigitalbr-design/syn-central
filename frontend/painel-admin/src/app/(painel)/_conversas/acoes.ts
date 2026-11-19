"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { alternarIaContato, alternarIaRecurso, type Dono } from "@/lib/conversas";
import { alternarIa } from "@/lib/ia";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const donoValido = (d: Dono) => (d.tipo === "clinica" || d.tipo === "recurso") && UUID.test(d.id);

const atualizar = (dono: Dono) =>
  revalidatePath(dono.tipo === "clinica" ? `/clinicas/${dono.id}` : "/controle", "layout");

/** IA só para um contato (os outros continuam como estão). */
export async function acaoIaContato(dono: Dono, contatoId: string, ligar: boolean, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  if (!donoValido(dono) || !UUID.test(contatoId)) return { erro: "Conversa inválida." };
  const r = await tentar(ligar ? "IA ligada para este contato." : "IA desligada para este contato.", async () =>
    alternarIaContato(await db(), admin.id, dono, contatoId, ligar),
  );
  atualizar(dono);
  return r;
}

/** IA geral da clínica (exige prompt e modelo para ligar) ou do recurso do Controle. */
export async function acaoIaGeral(dono: Dono, ligar: boolean, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  if (!donoValido(dono)) return { erro: "Inválido." };
  const r = await tentar(ligar ? "IA ligada." : "IA desligada.", async () =>
    dono.tipo === "clinica"
      ? alternarIa(await db(), admin.id, dono.id, ligar)
      : alternarIaRecurso(await db(), admin.id, dono.id, ligar),
  );
  atualizar(dono);
  return r;
}
