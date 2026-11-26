"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { atualizarPerfilCliente, COOKIE_CLIENTE, trocarSenhaCliente } from "@/lib/cliente/auth";
import { exigirCliente } from "@/lib/cliente/sessao";

/** Nome e foto do próprio cliente (o e-mail de login só muda pelo admin). */
export async function acaoPerfilCliente(_: Resultado, form: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  if (c.admin) return { erro: "No modo administrador não dá para mudar o perfil." };
  const foto = String(form.get("foto") ?? "");
  const r = await tentar("Perfil salvo.", async () =>
    atualizarPerfilCliente(await db(), c.usuarioId, { nome: String(form.get("nome") ?? ""), fotoUrl: foto === "manter" ? c.fotoUrl : foto || null }),
  );
  revalidatePath("/portal", "layout");
  return r;
}

export async function acaoSenhaCliente(_: Resultado, form: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  if (c.admin) return { erro: "No modo administrador não dá para trocar a senha aqui." };
  const nova = String(form.get("nova") ?? "");
  if (nova !== String(form.get("repetir") ?? "")) return { erro: "As duas senhas novas não são iguais." };
  const token = (await cookies()).get(COOKIE_CLIENTE)?.value ?? "";
  return tentar("Senha trocada. Os outros aparelhos saíram.", async () => trocarSenhaCliente(await db(), c.usuarioId, token, String(form.get("atual") ?? ""), nova));
}

/** Horário de atendimento (um intervalo por dia; dia sem marcar = fechado). */
export async function acaoHorarioCliente(_: Resultado, form: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  const { DIAS, salvarHorarioCliente } = await import("@/lib/cliente/painel");
  const dias = Object.fromEntries(
    DIAS.map((d) => [d, form.get(`${d}_aberto`) === "on" ? { de: String(form.get(`${d}_de`) ?? ""), ate: String(form.get(`${d}_ate`) ?? "") } : null]),
  );
  const r = await tentar("Horário salvo. A IA já segue o horário novo.", async () => salvarHorarioCliente(await db(), c.clinicaId, dias));
  revalidatePath("/portal", "layout");
  return r;
}

/** Liga/desliga "responder fora do horário". */
export async function acaoForaDoHorario(ligado: boolean): Promise<void> {
  const c = await exigirCliente();
  const { definirForaDoHorario } = await import("@/lib/cliente/painel");
  await definirForaDoHorario(await db(), c.clinicaId, ligado);
  revalidatePath("/portal", "layout");
}
