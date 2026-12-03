"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirCliente } from "@/lib/cliente/sessao";

/**
 * Agenda do painel do cliente (03/12/2026). Sempre a clínica de quem está logado: o navegador só
 * manda o id do evento, e o evento só é procurado na conta Google desta clínica.
 */
type DadosEvento = { titulo?: string; descricao?: string; inicio: string; fim: string };
async function naAgenda(ok: string, fazer: (banco: Awaited<ReturnType<typeof db>>, clinicaId: string) => Promise<unknown>): Promise<Resultado> {
  const c = await exigirCliente();
  const r = await tentar(ok, async () => fazer(await db(), c.clinicaId));
  revalidatePath("/portal/agenda");
  (await import("@/lib/ao-vivo")).avisarTelaMudou();
  return r;
}

export async function acaoCriarEvento(d: DadosEvento & { titulo: string; descricao: string }): Promise<Resultado> {
  const { criarNaAgenda } = await import("@/lib/agenda-cliente");
  return naAgenda("Horário criado na sua agenda.", (b, id) => criarNaAgenda(b, id, { titulo: d.titulo, descricao: d.descricao, inicio: new Date(d.inicio), fim: new Date(d.fim) }));
}

export async function acaoMudarEvento(eventoId: string, d: DadosEvento): Promise<Resultado> {
  const { mudarNaAgenda } = await import("@/lib/agenda-cliente");
  return naAgenda("Horário salvo.", (b, id) => mudarNaAgenda(b, id, eventoId, { titulo: d.titulo, descricao: d.descricao, inicio: new Date(d.inicio), fim: new Date(d.fim) }, new Date()));
}

export async function acaoApagarEvento(eventoId: string): Promise<Resultado> {
  const { apagarDaAgenda } = await import("@/lib/agenda-cliente");
  return naAgenda("Horário apagado.", (b, id) => apagarDaAgenda(b, id, eventoId, new Date()));
}
