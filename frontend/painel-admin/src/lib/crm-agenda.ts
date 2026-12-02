import { and, asc, eq, gte, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { crmContatos, crmTarefas, TIPOS_TAREFA } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { dataParaDia, type TipoTarefa } from "./agenda-datas";

/**
 * OPERAÇÃO, ETAPA 5 (25/11/2026): Agenda da Operação (dia, semana, mês). Mostra as tarefas
 * (follow-ups, ligações, reuniões, tarefas), cria arrastando na grade e remarca arrastando o
 * bloco. Tudo no horário de Brasília (sem horário de verão desde 2019: UTC−3 fixo).
 * Quando o Google estiver ligado (etapa 11), as reuniões do Google entram aqui também.
 */
export { dataParaDia, diaParaData, FUSO_MS, NOMES_TIPO_TAREFA, periodoDaVista, somarDias, type TipoTarefa, type Vista } from "./agenda-datas";

/** Tarefas do período, com o nome do lead (quando tem). */
export function tarefasDoPeriodo(db: Db, inicio: Date, fim: Date) {
  return db
    .select({
      id: crmTarefas.id,
      tipo: crmTarefas.tipo,
      titulo: crmTarefas.titulo,
      inicio: crmTarefas.inicio,
      fim: crmTarefas.fim,
      concluida: crmTarefas.concluida,
      localOuLink: crmTarefas.localOuLink,
      contatoId: crmTarefas.contatoId,
      empresa: crmContatos.empresa,
    })
    .from(crmTarefas)
    .leftJoin(crmContatos, eq(crmContatos.id, crmTarefas.contatoId))
    .where(and(gte(crmTarefas.inicio, inicio), lt(crmTarefas.inicio, fim)))
    .orderBy(asc(crmTarefas.inicio))
    .limit(2000);
}

export type DadosTarefa = {
  tipo: string;
  titulo: string;
  inicio: Date;
  fim: Date | null;
  contatoId?: string | null;
  localOuLink?: string | null;
  /** De quem é (padrão: quem criou). */
  usuarioId?: string | null;
};

function validar(d: DadosTarefa) {
  if (!(TIPOS_TAREFA as readonly string[]).includes(d.tipo)) throw new Error("Tipo de tarefa inválido.");
  const titulo = d.titulo.trim();
  if (!titulo) throw new Error("Dê um título para a tarefa.");
  if (titulo.length > 200) throw new Error("Título longo demais (máx. 200 letras).");
  if (Number.isNaN(d.inicio.getTime())) throw new Error("Data e hora inválidas.");
  if (d.fim && (Number.isNaN(d.fim.getTime()) || d.fim <= d.inicio)) throw new Error("O fim tem que ser depois do começo.");
  if (d.fim && d.fim.getTime() - d.inicio.getTime() > 24 * 3600_000) throw new Error("Uma tarefa dura no máximo 24 horas.");
  return { ...d, titulo, tipo: d.tipo as TipoTarefa, localOuLink: d.localOuLink?.trim() || null, contatoId: d.contatoId || null };
}

export async function criarTarefa(db: Db, adminId: string | null, dados: DadosTarefa) {
  const d = validar(dados);
  const [t] = await db
    .insert(crmTarefas)
    .values({ tipo: d.tipo, titulo: d.titulo, inicio: d.inicio, fim: d.fim, contatoId: d.contatoId, localOuLink: d.localOuLink, usuarioId: dados.usuarioId ?? adminId })
    .returning({ id: crmTarefas.id });
  await registrarAuditoria(db, { adminId, acao: "crm.tarefa.criar", alvo: d.titulo, depois: { inicio: d.inicio }, sucesso: true });
  return t.id;
}

/** Remarca (arrastar o bloco na agenda): muda começo e fim juntos. */
export async function moverTarefa(db: Db, adminId: string | null, id: string, inicio: Date, fim: Date | null) {
  const [antes] = await db.select().from(crmTarefas).where(eq(crmTarefas.id, id));
  if (!antes) throw new Error("Essa tarefa não existe mais.");
  validar({ tipo: antes.tipo, titulo: antes.titulo, inicio, fim });
  await db.update(crmTarefas).set({ inicio, fim }).where(eq(crmTarefas.id, id));
  // follow-up de lead remarcado: o próximo contato do lead acompanha
  if (antes.contatoId && !antes.concluida) {
    const [lead] = await db.select({ p: crmContatos.proximoFollowupEm }).from(crmContatos).where(eq(crmContatos.id, antes.contatoId));
    if (lead?.p && lead.p.getTime() === antes.inicio.getTime()) {
      await db.update(crmContatos).set({ proximoFollowupEm: inicio, proximoContato: dataParaDia(inicio), atualizadoEm: new Date() }).where(eq(crmContatos.id, antes.contatoId));
    }
  }
  await registrarAuditoria(db, {
    adminId,
    acao: "crm.tarefa.mover",
    alvo: antes.titulo,
    antes: { inicio: antes.inicio },
    depois: { inicio },
    sucesso: true,
  });
}

export async function excluirTarefa(db: Db, adminId: string | null, id: string) {
  const [t] = await db.delete(crmTarefas).where(eq(crmTarefas.id, id)).returning({ titulo: crmTarefas.titulo, eventoId: crmTarefas.googleEventoId });
  if (!t) throw new Error("Essa tarefa não existe mais.");
  // estava no Google Agenda da SYN: apaga lá também
  if (t.eventoId) {
    const { apagarDoGoogle } = await import("./crm-google");
    await apagarDoGoogle(db, t.eventoId);
  }
  await registrarAuditoria(db, { adminId, acao: "crm.tarefa.excluir", alvo: t.titulo, sucesso: true });
}

// ── Modo da agenda (25/11/2026) ──
/**
 * "painel" = agenda só da SYN, dentro do painel. "google" = integrada ao Google Agenda: até o
 * Google estar conectado (etapas 9 e 11), mostra os botões para levar cada tarefa ao Google;
 * depois de conectado, as tarefas vão e voltam sozinhas.
 */
export type ModoAgenda = "painel" | "google";
const CHAVE_MODO = "crm.agenda_modo";

export async function lerModoAgenda(db: Db): Promise<ModoAgenda> {
  const { preferencias } = await import("@/db/schema");
  const [p] = await db.select().from(preferencias).where(eq(preferencias.chave, CHAVE_MODO));
  return p?.valor === "google" ? "google" : "painel";
}

export async function salvarModoAgenda(db: Db, adminId: string | null, modo: string) {
  if (modo !== "painel" && modo !== "google") throw new Error("Escolha como a agenda funciona.");
  const { preferencias } = await import("@/db/schema");
  await db
    .insert(preferencias)
    .values({ chave: CHAVE_MODO, valor: modo, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: modo, atualizadoEm: new Date(), atualizadoPor: adminId } });
  await registrarAuditoria(db, { adminId, acao: "crm.agenda.modo", alvo: modo === "google" ? "Integrada ao Google Agenda" : "Só do painel", sucesso: true });
}

/**
 * ATIVIDADES (02/12/2026, aba Metas): tarefas sem lead, de uma pessoa da equipe, para a equipe se
 * organizar. As abertas e as feitas nos últimos 7 dias, por pessoa.
 */
export async function atividadesDaEquipe(db: Db, agora = new Date()) {
  const { isNull, or, gte: maiorIgual, eq: igual, and: e, asc: crescente } = await import("drizzle-orm");
  return db
    .select({ id: crmTarefas.id, titulo: crmTarefas.titulo, inicio: crmTarefas.inicio, concluida: crmTarefas.concluida, usuarioId: crmTarefas.usuarioId })
    .from(crmTarefas)
    .where(
      e(
        isNull(crmTarefas.contatoId),
        igual(crmTarefas.tipo, "tarefa"),
        or(igual(crmTarefas.concluida, false), maiorIgual(crmTarefas.concluidaEm, new Date(agora.getTime() - 7 * 86_400_000))),
      ),
    )
    .orderBy(crmTarefas.concluida, crescente(crmTarefas.inicio))
    .limit(500);
}
