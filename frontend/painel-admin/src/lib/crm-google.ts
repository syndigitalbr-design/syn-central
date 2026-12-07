import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import type { Db } from "@/db";
import { crmContatos, crmTarefas } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { lerModoAgenda } from "./crm-agenda";
import {
  apagarEventoSyn,
  atualizarEventoSyn,
  contaGoogle,
  criarEventoSyn,
  criarSalaMeet,
  ErroGoogle,
  type EventoSyn,
} from "./integracoes/google";

/**
 * OPERAÇÃO + GOOGLE (etapas 10 e 11, 25/11/2026).
 *  - Reuniões: a sala do Meet sai no Google de QUEM CRIOU (o anfitrião); o evento vai SEMPRE para o
 *    Google Agenda da SYN, com os convidados (o Google manda convite e lembrete por e-mail).
 *  - Agenda integrada (modo "google"): toda tarefa da Operação vai para o Google da SYN e é
 *    atualizada quando muda (título, horário, feita). Apagar no painel apaga lá.
 */
const MIN = 60_000;
type Tarefa = typeof crmTarefas.$inferSelect;

/** O que foi mandado ao Google: se mudar, atualiza o evento. */
export const assinatura = (t: Pick<Tarefa, "titulo" | "inicio" | "fim" | "concluida" | "localOuLink">) =>
  `${t.titulo}|${t.inicio.toISOString()}|${t.fim?.toISOString() ?? ""}|${t.concluida}|${t.localOuLink ?? ""}`;

function evento(t: Tarefa, empresa: string | null, convidados?: string[]): EventoSyn {
  const link = t.localOuLink && /^https?:\/\//.test(t.localOuLink) ? t.localOuLink : null;
  return {
    titulo: `${t.concluida ? "✓ " : ""}${t.titulo}`,
    inicio: t.inicio,
    fim: t.fim ?? new Date(t.inicio.getTime() + 30 * MIN),
    descricao: [empresa ? `Lead: ${empresa}` : "", link ? `Entrar na reunião: ${link}` : "", "Criado pela Operação da SYN Central."].filter(Boolean).join("\n"),
    local: t.localOuLink,
    convidados,
    tarefaId: t.id,
  };
}

/**
 * Leva as tarefas novas ou mudadas para o Google da SYN (só no modo "integrada ao Google" e com a
 * conta da SYN conectada). Devolve quantas foram. Para no primeiro erro do Google (tenta de novo depois).
 */
export async function sincronizarAgendaGoogle(db: Db, agora = new Date(), limite = 60) {
  if ((await lerModoAgenda(db)) !== "google") return { enviadas: 0 };
  if (!(await contaGoogle(db, "syn"))) return { enviadas: 0 };
  const linhas = await db
    .select({ t: crmTarefas, empresa: crmContatos.empresa })
    .from(crmTarefas)
    .leftJoin(crmContatos, eq(crmContatos.id, crmTarefas.contatoId))
    .where(and(gte(crmTarefas.inicio, new Date(agora.getTime() - 86_400_000)), lte(crmTarefas.inicio, new Date(agora.getTime() + 90 * 86_400_000))))
    .orderBy(asc(crmTarefas.inicio));
  let enviadas = 0;
  for (const { t, empresa } of linhas) {
    if (enviadas >= limite) break;
    const marca = assinatura(t);
    if (t.googleSincronizado === marca) continue;
    if (t.googleEventoId) await atualizarEventoSyn(db, t.googleEventoId, evento(t, empresa));
    else {
      const id = await criarEventoSyn(db, evento(t, empresa));
      await db.update(crmTarefas).set({ googleEventoId: id }).where(eq(crmTarefas.id, t.id));
    }
    await db.update(crmTarefas).set({ googleSincronizado: marca }).where(eq(crmTarefas.id, t.id));
    enviadas++;
  }
  return { enviadas };
}

/** Sincroniza sem deixar um erro do Google atrapalhar quem está usando o painel. */
export async function sincronizarSemErro(db: Db) {
  try {
    return await sincronizarAgendaGoogle(db);
  } catch (e) {
    console.error("[google agenda]", e instanceof Error ? e.message : e);
    return { enviadas: 0, erro: e instanceof Error ? e.message : "erro" };
  }
}

/** Tarefa apagada no painel: apaga o evento do Google também (se der). */
export async function apagarDoGoogle(db: Db, eventoId: string | null) {
  if (!eventoId) return;
  try {
    await apagarEventoSyn(db, eventoId);
  } catch (e) {
    console.error("[google agenda] apagar", e instanceof Error ? e.message : e);
  }
}

// ── Reuniões ──
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type NovaReuniao = {
  titulo: string;
  contatoId?: string | null;
  /** null = agora */
  quando: string | null;
  duracaoMin: number;
  convidados: string;
  pauta?: string;
};

export async function criarReuniao(db: Db, adminId: string, d: NovaReuniao, agora = new Date()) {
  const titulo = d.titulo.trim();
  if (!titulo) throw new Error("Dê um nome para a reunião.");
  if (titulo.length > 200) throw new Error("Nome longo demais.");
  if (!Number.isInteger(d.duracaoMin) || d.duracaoMin < 15 || d.duracaoMin > 480) throw new Error("A reunião dura de 15 minutos a 8 horas.");
  const convidados = [...new Set(d.convidados.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
  const ruins = convidados.filter((e) => !EMAIL.test(e));
  if (ruins.length) throw new Error(`E-mail inválido: ${ruins.join(", ")}`);
  if (convidados.length > 50) throw new Error("No máximo 50 convidados.");
  let inicio = agora;
  if (d.quando) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.quando)) throw new Error("Escolha o dia e a hora.");
    inicio = new Date(`${d.quando}:00-03:00`);
    if (inicio.getTime() < agora.getTime() - 10 * MIN) throw new Error("Esse horário já passou. Para agora, use “Na hora”.");
  }
  const fim = new Date(inicio.getTime() + d.duracaoMin * MIN);

  // 1) a sala do Meet, no Google de quem está criando
  let link: string;
  try {
    link = (await criarSalaMeet(db, adminId)).link;
  } catch (e) {
    if (e instanceof ErroGoogle && /não está conectado/.test(e.message)) throw new Error("Conecte o seu Google em Configurações → Perfil para criar a sala do Meet no seu nome.");
    throw e;
  }
  const empresa = d.contatoId ? ((await db.select({ e: crmContatos.empresa }).from(crmContatos).where(eq(crmContatos.id, d.contatoId)))[0]?.e ?? null) : null;

  // 2) a tarefa na agenda do painel
  const [t] = await db
    .insert(crmTarefas)
    .values({ tipo: "reuniao", titulo, contatoId: d.contatoId || null, inicio, fim, localOuLink: link, usuarioId: adminId })
    .returning();

  // 3) o evento no Google da SYN, com os convidados (o Google manda o convite)
  let noGoogle = false;
  let avisoGoogle: string | null = null;
  if (await contaGoogle(db, "syn")) {
    try {
      const ev = evento(t, empresa, convidados);
      if (d.pauta?.trim()) ev.descricao = `${d.pauta.trim().slice(0, 2000)}\n\n${ev.descricao}`;
      const id = await criarEventoSyn(db, ev);
      await db.update(crmTarefas).set({ googleEventoId: id, googleSincronizado: assinatura(t) }).where(eq(crmTarefas.id, t.id));
      noGoogle = true;
    } catch (e) {
      avisoGoogle = e instanceof Error ? e.message : "Não deu para pôr na agenda do Google.";
    }
  } else avisoGoogle = "O Google da SYN não está conectado: a reunião ficou só na agenda do painel e os convidados não receberam convite.";

  // lead ainda no começo do funil sobe para "Reunião marcada"
  if (d.contatoId) {
    await db
      .update(crmContatos)
      .set({ etapa: "reuniao", atualizadoEm: new Date() })
      .where(and(eq(crmContatos.id, d.contatoId), inArray(crmContatos.etapa, ["lead_frio", "primeiro_contato", "nao_respondeu", "respondeu", "conversando"])));
  }
  await registrarAuditoria(db, { adminId, acao: "crm.reuniao.criar", alvo: titulo, depois: { inicio, convidados: convidados.length, noGoogle }, sucesso: true });
  return { link, tarefaId: t.id, noGoogle, avisoGoogle };
}

/** Reuniões: as próximas (e as que começaram há pouco) e as das últimas 2 semanas. */
export async function listarReunioes(db: Db, agora = new Date()) {
  const base = db
    .select({ t: crmTarefas, empresa: crmContatos.empresa })
    .from(crmTarefas)
    .leftJoin(crmContatos, eq(crmContatos.id, crmTarefas.contatoId));
  const [proximas, passadas] = await Promise.all([
    base.where(and(eq(crmTarefas.tipo, "reuniao"), gte(crmTarefas.inicio, new Date(agora.getTime() - 3 * 3_600_000)))).orderBy(asc(crmTarefas.inicio)).limit(100),
    db
      .select({ t: crmTarefas, empresa: crmContatos.empresa })
      .from(crmTarefas)
      .leftJoin(crmContatos, eq(crmContatos.id, crmTarefas.contatoId))
      .where(and(eq(crmTarefas.tipo, "reuniao"), lte(crmTarefas.inicio, new Date(agora.getTime() - 3 * 3_600_000)), gte(crmTarefas.inicio, new Date(agora.getTime() - 14 * 86_400_000))))
      .orderBy(desc(crmTarefas.inicio))
      .limit(50),
  ]);
  return { proximas, passadas };
}

/**
 * Cancela a reunião: apaga do Google Agenda da SYN (os convidados recebem o aviso de cancelamento)
 * e tira da agenda do painel. A sala do Meet fica sem uso.
 */
export async function cancelarReuniao(db: Db, adminId: string | null, tarefaId: string) {
  const [t] = await db.select().from(crmTarefas).where(eq(crmTarefas.id, tarefaId));
  if (!t) throw new Error("Essa reunião não existe mais.");
  let avisoGoogle: string | null = null;
  if (t.googleEventoId) {
    try {
      await apagarEventoSyn(db, t.googleEventoId);
    } catch (e) {
      avisoGoogle = e instanceof Error ? e.message : "Não deu para apagar no Google.";
    }
  }
  await db.delete(crmTarefas).where(eq(crmTarefas.id, tarefaId));
  await registrarAuditoria(db, { adminId, acao: "crm.reuniao.cancelar", alvo: t.titulo, sucesso: true });
  return { titulo: t.titulo, avisoGoogle };
}

/**
 * Apaga leads de vez (com a linha do tempo, tarefas e cadências deles). Tarefas que estavam no
 * Google Agenda da SYN são apagadas de lá também. Quem já virou cliente não perde o cliente.
 */
export async function apagarLeads(db: Db, adminId: string | null, ids: string[]) {
  if (!ids.length) throw new Error("Escolha pelo menos um lead.");
  const leads = await db.select({ id: crmContatos.id, empresa: crmContatos.empresa }).from(crmContatos).where(inArray(crmContatos.id, ids));
  if (!leads.length) throw new Error("Esses leads não existem mais.");
  const eventos = await db
    .select({ id: crmTarefas.googleEventoId })
    .from(crmTarefas)
    .where(inArray(crmTarefas.contatoId, leads.map((l) => l.id)));
  for (const e of eventos) await apagarDoGoogle(db, e.id);
  await db.delete(crmContatos).where(inArray(crmContatos.id, leads.map((l) => l.id)));
  for (const l of leads) await registrarAuditoria(db, { adminId, acao: "crm.excluir", alvo: l.empresa, sucesso: true });
  return leads.length;
}
