"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";

export async function acaoDefinirAgenda(
  id: string,
  ligar: boolean,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { definirAgenda } = await import("@/lib/ia-contexto");
  const r = await tentar(
    ligar
      ? "Pronto: a IA pode falar de agendamento."
      : "Pronto: a IA nunca agenda.",
    async () => definirAgenda(await db(), admin.id, id, ligar),
  );
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

export async function acaoSalvarAgendaGoogle(
  id: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarAgendaGoogle } = await import("@/lib/agenda-ia");
  const r = await tentar(
    "Agenda salva. A IA já recebe os horários livres na próxima resposta.",
    async () =>
      salvarAgendaGoogle(await db(), admin.id, id, {
        calendario: String(f.get("calendario") ?? ""),
        duracaoMin: Number(f.get("duracao")),
        fuso: f.get("fuso") ? String(f.get("fuso")) : undefined,
      }),
  );
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

/** Salva a base da agenda (serviços, quem atende, regras, dias fechados, o que pedir, combinados). */
export async function acaoSalvarBaseAgenda(
  id: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarConfigAgenda } = await import("@/lib/agenda-config");
  const r = await tentar(
    "Base da agenda salva. A IA já usa na próxima resposta.",
    async () => {
      let dados: unknown;
      try {
        dados = JSON.parse(String(f.get("dados") ?? "{}"));
      } catch {
        throw new Error(
          "Não consegui ler o formulário. Recarregue a página e tente de novo.",
        );
      }
      await salvarConfigAgenda(
        await db(),
        admin.id,
        id,
        dados as Record<string, unknown>,
      );
    },
  );
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

/** Qual agenda da conta Google do cliente a IA usa (03/12/2026). */
export async function acaoEscolherAgendaCliente(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { escolherAgendaCliente } = await import("@/lib/integracoes/google");
  const { esquecerAgenda } = await import("@/lib/agenda-ia");
  const r = await tentar("Agenda escolhida. A IA já usa essa agenda na próxima resposta.", async () => {
    await escolherAgendaCliente(await db(), admin.id, id, String(f.get("calendario") ?? ""));
    esquecerAgenda(id);
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

/** Desconecta o Google Agenda do cliente (ele pode conectar de novo no painel dele). */
export async function acaoDesconectarGoogleCliente(id: string, _: Resultado): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { desconectarCliente } = await import("@/lib/integracoes/google");
  const { esquecerAgenda } = await import("@/lib/agenda-ia");
  const r = await tentar("Google Agenda do cliente desconectado.", async () => {
    await desconectarCliente(await db(), id, admin.id);
    esquecerAgenda(id);
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

// ── Calendário da agenda do cliente (03/12/2026): grava direto no Google do cliente ──
type DadosEvento = { titulo?: string; descricao?: string; inicio: string; fim: string };
async function naAgenda(id: string, ok: string, fazer: (banco: Awaited<ReturnType<typeof db>>) => Promise<unknown>): Promise<Resultado> {
  await exigirEscrita();
  const r = await tentar(ok, async () => fazer(await db()));
  revalidatePath(`/clinicas/${id}/agenda`);
  (await import("@/lib/ao-vivo")).avisarTelaMudou();
  return r;
}

export async function acaoCriarEventoCliente(id: string, d: DadosEvento & { titulo: string; descricao: string }): Promise<Resultado> {
  const { criarNaAgenda } = await import("@/lib/agenda-cliente");
  return naAgenda(id, "Horário criado na agenda do cliente.", (b) => criarNaAgenda(b, id, { titulo: d.titulo, descricao: d.descricao, inicio: new Date(d.inicio), fim: new Date(d.fim) }));
}

export async function acaoMudarEventoCliente(id: string, eventoId: string, d: DadosEvento): Promise<Resultado> {
  const { mudarNaAgenda } = await import("@/lib/agenda-cliente");
  return naAgenda(id, "Horário salvo na agenda do cliente.", (b) => mudarNaAgenda(b, id, eventoId, { titulo: d.titulo, descricao: d.descricao, inicio: new Date(d.inicio), fim: new Date(d.fim) }, new Date()));
}

export async function acaoApagarEventoCliente(id: string, eventoId: string): Promise<Resultado> {
  const { apagarDaAgenda } = await import("@/lib/agenda-cliente");
  return naAgenda(id, "Horário apagado da agenda do cliente.", (b) => apagarDaAgenda(b, id, eventoId, new Date()));
}
