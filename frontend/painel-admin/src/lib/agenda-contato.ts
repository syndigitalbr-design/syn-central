import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { conversas, enviosIa, eventos } from "@/db/schema";
import { duracaoDoServico, lerConfigAgenda } from "./agenda-config";
import { esquecerAgenda, fusoDoCliente, lerInicio, quandoLegivel } from "./agenda-ia";
import type { ContaAgenda } from "./integracoes/google";

/**
 * HORÁRIOS DE CADA CONTATO (03/12/2026, pendência do Matheus: "a IA remarcar/cancelar o horário que
 * marcou no Google e lembrete antes do atendimento").
 * - A IA recebe a lista dos horários futuros do contato e pode remarcar ou cancelar (marcas em sinais-ia).
 * - Remarcar muda o evento no Google; cancelar apaga. O registro (tabela eventos) guarda o histórico.
 * - O lembrete é uma mensagem na fila de envios (envios_ia, sem mensagem de origem), X horas antes:
 *   o mesmo carteiro que manda as respostas da IA manda o lembrete na hora certa.
 */
export type HorarioDoContato = {
  eventoId: string;
  conversaId: string | null;
  inicio: Date;
  servico: string;
  googleEvento: string | null;
  lembreteId: string | null;
};

type DadosAgendamento = {
  inicio?: string;
  servico?: string;
  googleEvento?: string;
  lembreteId?: string;
  cancelado?: boolean;
  [k: string]: unknown;
};

/** Os horários futuros (não cancelados) do contato, do mais próximo ao mais distante. */
export async function horariosDoContato(
  db: Db,
  clinicaId: string,
  contatoId: string,
  agora: Date,
): Promise<HorarioDoContato[]> {
  const linhas = await db
    .select({
      id: eventos.id,
      conversaId: eventos.conversaId,
      dados: eventos.dados,
    })
    .from(eventos)
    .innerJoin(conversas, eq(conversas.id, eventos.conversaId))
    .where(
      and(
        eq(eventos.clinicaId, clinicaId),
        eq(eventos.tipo, "agendamento"),
        eq(conversas.contatoId, contatoId),
      ),
    );
  return linhas
    .flatMap((l) => {
      const d = l.dados as DadosAgendamento;
      const inicio = d.inicio ? new Date(d.inicio) : null;
      if (
        !inicio ||
        Number.isNaN(inicio.getTime()) ||
        d.cancelado ||
        inicio <= agora
      )
        return [];
      return [
        {
          eventoId: l.id,
          conversaId: l.conversaId,
          inicio,
          servico: d.servico ?? "",
          googleEvento: d.googleEvento ?? null,
          lembreteId: d.lembreteId ?? null,
        },
      ];
    })
    .sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
}

/** O que a IA recebe sobre os horários do contato ("" = nenhum). */
export function blocoHorariosDoContato(lista: HorarioDoContato[], fuso?: string, real = false) {
  if (!lista.length) return "";
  return [
    "Horários que esta pessoa JÁ TEM marcados (no horário local do cliente):",
    ...lista.map(
      (h) =>
        `- ${quandoLegivel(h.inicio, fuso)}${h.servico ? ` · ${h.servico}` : ""}`,
    ),
    real
      ? "Se ela quiser mudar ou desmarcar, use remarcar_horario ou cancelar_horario."
      : "Se ela quiser mudar ou desmarcar, use as marcas REMARCADO ou CANCELADO (veja o registro interno de horário).",
  ].join("\n");
}

const LEMBRETE_PADRAO =
  "Oi, {nome}! Passando para lembrar do seu horário{servico} {quando} na {empresa}. Se precisar remarcar, é só responder aqui. 😊";

/** O texto do lembrete, com {nome}, {servico}, {quando} e {empresa} trocados. */
export function textoDoLembrete(
  modelo: string,
  d: { nome: string; servico: string; inicio: Date; empresa: string },
  fuso?: string,
) {
  const primeiro = d.nome.trim().split(/\s+/)[0] ?? "";
  const nomeBom = /^\+?\d[\d\s()-]*$/.test(primeiro) ? "" : primeiro;
  const t = (modelo.trim() || LEMBRETE_PADRAO)
    .replaceAll("{nome}", nomeBom)
    .replaceAll(
      "{servico}",
      modelo.trim() ? d.servico : d.servico ? ` de ${d.servico}` : "",
    )
    .replaceAll("{quando}", quandoLegivel(d.inicio, fuso))
    .replaceAll("{empresa}", d.empresa);
  return t
    .replace(/Oi, !/g, "Oi!")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Põe o lembrete na fila (X horas antes). Devolve o id do envio, ou null se não cabe (sem lembrete ou já passou). */
export async function agendarLembrete(
  db: Db,
  p: {
    clinicaId: string;
    conversaId: string;
    inicio: Date;
    servico: string;
    nome: string;
    empresa: string;
    agora: Date;
  },
) {
  const cfg = await lerConfigAgenda(db, p.clinicaId);
  if (!cfg.lembreteHoras) return null;
  const fuso = await fusoDoCliente(db, p.clinicaId);
  const quando = new Date(p.inicio.getTime() - cfg.lembreteHoras * 3600_000);
  // marcado em cima da hora: o lembrete não faz sentido (a pessoa acabou de combinar)
  if (quando.getTime() < p.agora.getTime() + 30 * 60_000) return null;
  const [e] = await db
    .insert(enviosIa)
    .values({
      clinicaId: p.clinicaId,
      conversaId: p.conversaId,
      mensagemId: null,
      ordem: 0,
      texto: textoDoLembrete(cfg.lembreteTexto, {
        nome: p.nome,
        servico: p.servico,
        inicio: p.inicio,
        empresa: p.empresa,
      }, fuso),
      iniciarEm: quando,
      digitarMs: 2_500,
      // API oficial (etapa 5): fora das 24 h sai como o modelo aprovado de lembrete
      modelo: {
        tipo: "lembrete",
        variaveis: [
          p.nome.trim().split(/\s+/)[0] || "tudo bem",
          p.servico || "atendimento",
          quandoLegivel(p.inicio, fuso),
          p.empresa || "nossa empresa",
        ],
      },
    })
    .returning({ id: enviosIa.id });
  return e?.id ?? null;
}

/** Tira um lembrete da fila (se ainda não saiu). */
export async function cancelarLembrete(
  db: Db,
  envioId: string | null,
  motivo: string,
) {
  if (!envioId) return;
  await db
    .update(enviosIa)
    .set({ status: "cancelada", motivo })
    .where(
      and(eq(enviosIa.id, envioId), inArray(enviosIa.status, ["pendente"])),
    );
}

export type GoogleAgenda = {
  mover: (
    db: Db,
    conta: ContaAgenda,
    eventoId: string,
    e: { inicio: Date; fim: Date },
    fuso?: string,
  ) => Promise<void>;
  apagar: (db: Db, conta: ContaAgenda, eventoId: string) => Promise<void>;
};
export const googleAgendaPadrao: GoogleAgenda = {
  mover: async (db, conta, id, e, fuso) =>
    (await import("./integracoes/google")).moverEventoNaAgenda(db, conta, id, e, fuso),
  apagar: async (db, conta, id) =>
    (await import("./integracoes/google")).apagarEventoNaAgenda(db, conta, id),
};

type Contexto = {
  clinicaId: string;
  contatoId: string;
  conversaId: string;
  /** Onde o horário está no Google (null = sem agenda real). */
  conta: ContaAgenda | null;
  duracaoPadrao: number;
  /** Fuso do cliente (padrão Brasília). */
  fuso?: string;
  nome: string;
  empresa: string;
  agora: Date;
};

/** A IA remarcou: muda o Google, o registro e o lembrete. Devolve o que mudou (ou o motivo de não mudar). */
export async function remarcarHorario(
  db: Db,
  c: Contexto,
  novo: { quando: string; servico: string },
  google: GoogleAgenda = googleAgendaPadrao,
) {
  const inicio = lerInicio(novo.quando, c.fuso);
  if (!inicio) return { ok: false as const, motivo: "data inválida" };
  const [atual] = await horariosDoContato(
    db,
    c.clinicaId,
    c.contatoId,
    c.agora,
  );
  if (!atual)
    return {
      ok: false as const,
      motivo: "o contato não tinha horário marcado",
    };
  const servico = novo.servico || atual.servico;
  const cfg = await lerConfigAgenda(db, c.clinicaId);
  const fim = new Date(
    inicio.getTime() +
      duracaoDoServico(servico, cfg.servicos, c.duracaoPadrao) * 60_000,
  );
  let erroGoogle: string | undefined;
  if (atual.googleEvento && c.conta) {
    try {
      await google.mover(db, c.conta, atual.googleEvento, { inicio, fim }, c.fuso);
      esquecerAgenda(c.clinicaId);
    } catch (e) {
      erroGoogle = (e instanceof Error ? e.message : "erro").slice(0, 200);
    }
  }
  await cancelarLembrete(db, atual.lembreteId, "horário remarcado");
  const lembreteId = await agendarLembrete(db, {
    clinicaId: c.clinicaId,
    conversaId: c.conversaId,
    inicio,
    servico,
    nome: c.nome,
    empresa: c.empresa,
    agora: c.agora,
  });
  const [linha] = await db
    .select({ dados: eventos.dados })
    .from(eventos)
    .where(eq(eventos.id, atual.eventoId));
  const antes = (linha?.dados ?? {}) as DadosAgendamento;
  await db
    .update(eventos)
    .set({
      dados: {
        ...antes,
        servico,
        inicio: inicio.toISOString(),
        quando: quandoLegivel(inicio, c.fuso),
        lembreteId,
        remarcadoDe: antes.inicio,
        remarcadoEm: c.agora.toISOString(),
        ...(erroGoogle ? { erroAgenda: erroGoogle } : {}),
      },
    })
    .where(eq(eventos.id, atual.eventoId));
  return { ok: true as const, de: atual.inicio, para: inicio, erroGoogle };
}

/** A IA cancelou: apaga do Google, marca o registro como cancelado e tira o lembrete da fila. */
export async function cancelarHorario(
  db: Db,
  c: Contexto,
  motivo: string,
  google: GoogleAgenda = googleAgendaPadrao,
) {
  const [atual] = await horariosDoContato(
    db,
    c.clinicaId,
    c.contatoId,
    c.agora,
  );
  if (!atual)
    return {
      ok: false as const,
      motivo: "o contato não tinha horário marcado",
    };
  let erroGoogle: string | undefined;
  if (atual.googleEvento && c.conta) {
    try {
      await google.apagar(db, c.conta, atual.googleEvento);
      esquecerAgenda(c.clinicaId);
    } catch (e) {
      erroGoogle = (e instanceof Error ? e.message : "erro").slice(0, 200);
    }
  }
  await cancelarLembrete(db, atual.lembreteId, "horário cancelado");
  const [linha] = await db
    .select({ dados: eventos.dados })
    .from(eventos)
    .where(eq(eventos.id, atual.eventoId));
  await db
    .update(eventos)
    .set({
      dados: {
        ...((linha?.dados ?? {}) as DadosAgendamento),
        cancelado: true,
        canceladoEm: c.agora.toISOString(),
        motivoCancelamento: motivo,
        ...(erroGoogle ? { erroAgenda: erroGoogle } : {}),
      },
    })
    .where(eq(eventos.id, atual.eventoId));
  return { ok: true as const, inicio: atual.inicio, erroGoogle };
}
