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
    "Salvo. A IA já usa na próxima resposta.",
    async () => {
      let dados: unknown;
      try {
        dados = JSON.parse(String(f.get("dados") ?? "{}"));
      } catch {
        throw new Error(
          "Não consegui ler o formulário. Recarregue a página e tente de novo.",
        );
      }
      const banco = await db();
      await salvarConfigAgenda(banco, admin.id, id, dados as Record<string, unknown>);
      // 03/12/2026: a duração padrão e o fuso ficam no mesmo bloco ("Quando a IA pode marcar")
      const d = dados as { duracaoPadrao?: unknown; fuso?: unknown };
      if (d.duracaoPadrao !== undefined) {
        const { eq } = await import("drizzle-orm");
        const { clinicaIa } = await import("@/db/schema");
        const { salvarAgendaGoogle } = await import("@/lib/agenda-ia");
        const [ia] = await banco.select({ calendario: clinicaIa.agendaCalendario }).from(clinicaIa).where(eq(clinicaIa.clinicaId, id));
        await salvarAgendaGoogle(banco, admin.id, id, { calendario: ia?.calendario ?? "", duracaoMin: Number(d.duracaoPadrao), fuso: typeof d.fuso === "string" ? d.fuso : undefined });
      }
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

/** Horário de atendimento pela aba Agenda (03/12/2026), com pausa opcional. */
export async function acaoSalvarHorarioAgenda(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { DIAS_SEMANA, salvarHorarioAgenda } = await import("@/lib/agenda-horario");
  const txt = (k: string) => String(f.get(k) ?? "");
  const dias = Object.fromEntries(
    DIAS_SEMANA.map(([d]) => [
      d,
      f.get(`${d}_aberto`) === "on"
        ? { de: txt(`${d}_de`), ate: txt(`${d}_ate`), ...(f.get(`${d}_pausa`) === "on" ? { pausaDe: txt(`${d}_pausaDe`), pausaAte: txt(`${d}_pausaAte`) } : {}) }
        : null,
    ]),
  );
  const r = await tentar("Horário salvo. A IA já segue o horário novo.", async () => salvarHorarioAgenda(await db(), admin.id, id, dias));
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

// ── Ficha da agenda no painel do cliente (10/12/2026) ──
export async function acaoEnviarFichaAgenda(id: string): Promise<string | null> {
  const admin = await exigirEscrita();
  try {
    const { clinicaDaRota } = await import("@/lib/clinica-da-rota");
    const c = await clinicaDaRota(id);
    const { enviarFichaAgenda } = await import("@/lib/formulario-cliente");
    await enviarFichaAgenda(await db(), admin.id, id, c.nome);
    revalidatePath(`/clinicas/${id}/agenda`);
    revalidatePath(`/clinicas/${id}/formulario`);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Não deu para enviar agora. Tente de novo.";
  }
}

export async function acaoRecolherFichaAgenda(id: string): Promise<string | null> {
  const admin = await exigirEscrita();
  try {
    const { recolherFichaAgenda } = await import("@/lib/formulario-cliente");
    await recolherFichaAgenda(await db(), admin.id, id);
    revalidatePath(`/clinicas/${id}/agenda`);
    revalidatePath(`/clinicas/${id}/formulario`);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Não deu para tirar agora. Tente de novo.";
  }
}
