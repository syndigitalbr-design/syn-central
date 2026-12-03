"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { atualizarPerfilCliente } from "@/lib/cliente/auth";
import { agendaCliente, audioCliente, esperaCliente, followupCliente, ligarIaCliente } from "@/lib/cliente/ajustes";
import { exigirCliente } from "@/lib/cliente/sessao";
import { exigirAcesso } from "@/lib/cliente/planos";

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
export async function acaoForaDoHorario(ligado: boolean) {
  const { definirForaDoHorario } = await import("@/lib/cliente/painel");
  return mudarComAviso(async (id) => definirForaDoHorario(await db(), id, ligado));
}

/** Erro vira mensagem para o interruptor mostrar (null = deu certo). */
async function mudarComAviso(fazer: (clinicaId: string) => Promise<unknown>): Promise<string | null> {
  const c = await exigirCliente();
  try {
    await fazer(c.clinicaId);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Não deu para salvar agora. Tente de novo.";
  } finally {
    revalidatePath("/portal", "layout");
  }
}

/** Liga/desliga a IA (ligar só se a SYN já preparou). */
export async function acaoLigarIa(ligado: boolean) {
  return mudarComAviso(async (id) => ligarIaCliente(await db(), id, ligado));
}

/** A IA ouve os áudios. */
export async function acaoAudioCliente(ligado: boolean) {
  return mudarComAviso(async (id) => audioCliente(await db(), id, ligado));
}

/** A IA marca horários na agenda. */
export async function acaoAgenda(ligado: boolean) {
  return mudarComAviso(async (id) => agendaCliente(await db(), id, ligado));
}

/** Follow-up: liga/desliga mantendo horas e vezes. */
export async function acaoFollowupLigado(ligado: boolean) {
  const { configuracaoCliente } = await import("@/lib/cliente/painel");
  return mudarComAviso(async (id) => {
    const cfg = await configuracaoCliente(await db(), id);
    // follow-up é do ELITE: nos outros planos dá para desligar, mas não para ligar
    if (ligado) exigirAcesso(cfg?.plano, "followup");
    await followupCliente(await db(), id, { ligado, horas: cfg?.followupHoras ?? 24, maximo: cfg?.followupMax ?? 1 });
  });
}

/** Follow-up: depois de quantas horas e quantas vezes. */
export async function acaoFollowup(_: Resultado, form: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  const { configuracaoCliente } = await import("@/lib/cliente/painel");
  const r = await tentar("Follow-up salvo.", async () => {
    const cfg = await configuracaoCliente(await db(), c.clinicaId);
    exigirAcesso(cfg?.plano, "followup");
    await followupCliente(await db(), c.clinicaId, { ligado: !!cfg?.followupLigado, horas: Number(form.get("horas")), maximo: Number(form.get("maximo")) });
  });
  revalidatePath("/portal", "layout");
  return r;
}

/** Quanto tempo a IA espera antes de responder. */
export async function acaoEspera(_: Resultado, form: FormData): Promise<Resultado> {
  const c = await exigirCliente();
  const r = await tentar("Tempo de espera salvo.", async () => esperaCliente(await db(), c.clinicaId, Number(form.get("segundos"))));
  revalidatePath("/portal", "layout");
  return r;
}

/** Desconecta o Google Agenda do cliente: a IA para de marcar na agenda dele. */
export async function acaoDesconectarGoogle(_: Resultado): Promise<Resultado> {
  const c = await exigirCliente();
  const { desconectarCliente } = await import("@/lib/integracoes/google");
  const r = await tentar("Google Agenda desconectado.", async () => desconectarCliente(await db(), c.clinicaId, null));
  revalidatePath("/portal", "layout");
  return r;
}
