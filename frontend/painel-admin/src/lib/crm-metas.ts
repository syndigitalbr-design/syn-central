import { and, asc, count, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, crmContatos, crmInteracoes, crmMetas, crmTarefas, PERIODOS_META, TIPOS_META } from "@/db/schema";
import { dataParaDia, diaParaData, somarDias } from "./agenda-datas";
import { registrarAuditoria } from "./auditoria";
import { ETAPAS_ATIVAS, NOMES_ETAPA } from "./crm";

/**
 * METAS DA OPERAÇÃO (25/11/2026). Uma meta = quem (a equipe toda ou uma pessoa), período (dia,
 * semana ou mês), o quê (contatos, ligações, WhatsApp, reuniões, fechados…) e quanto. O andamento
 * é contado sozinho a partir da linha do tempo dos leads (crm_interacoes) e dos leads criados.
 */
export type PeriodoMeta = (typeof PERIODOS_META)[number];
export type TipoMeta = (typeof TIPOS_META)[number];
export const NOMES_PERIODO: Record<PeriodoMeta, string> = { dia: "Hoje", semana: "Esta semana", mes: "Este mês" };
export const NOMES_PERIODO_META: Record<PeriodoMeta, string> = { dia: "por dia", semana: "por semana", mes: "por mês" };
export const NOMES_META: Record<TipoMeta, string> = {
  contatos: "Contatos feitos",
  ligacoes: "Ligações",
  atendidas: "Ligações atendidas",
  whatsapp: "WhatsApp enviados",
  dm: "DMs no Instagram",
  emails: "E-mails",
  visitas: "Visitas",
  respostas: "Respostas",
  reunioes: "Reuniões marcadas",
  leads_novos: "Leads novos",
  fechados: "Fechados",
};

const RESPOSTAS = ["respondeu", "interessado", "agendou", "pediu_retorno"];

/** Começo e fim (exclusivo) do período atual, no horário de Brasília. Semana começa na segunda. */
export function janela(periodo: PeriodoMeta, agora = new Date()) {
  const hoje = dataParaDia(agora);
  let ini = hoje;
  let fim = somarDias(hoje, 1);
  if (periodo === "semana") {
    const dow = new Date(`${hoje}T12:00:00Z`).getUTCDay();
    ini = somarDias(hoje, -((dow + 6) % 7));
    fim = somarDias(ini, 7);
  } else if (periodo === "mes") {
    ini = `${hoje.slice(0, 8)}01`;
    const [a, m] = hoje.split("-").map(Number);
    fim = new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10);
  }
  return { de: diaParaData(ini)!, ate: diaParaData(fim)!, ini, fim };
}

/** Quanto cada pessoa (e a equipe) fez de cada tipo no período. */
export async function andamento(db: Db, periodo: PeriodoMeta, agora = new Date()) {
  const { de, ate } = janela(periodo, agora);
  const [linhas, novos] = await Promise.all([
    db
      .select({ usuarioId: crmInteracoes.usuarioId, tipo: crmInteracoes.tipo, resultado: crmInteracoes.resultado, conteudo: crmInteracoes.conteudo, contatoId: crmInteracoes.contatoId })
      .from(crmInteracoes)
      .where(and(gte(crmInteracoes.data, de), lt(crmInteracoes.data, ate))),
    db
      .select({ criadoPor: crmContatos.criadoPor })
      .from(crmContatos)
      .where(and(gte(crmContatos.criadoEm, de), lt(crmContatos.criadoEm, ate))),
  ]);
  const contar = (quem: string | null) => {
    const minhas = quem ? linhas.filter((l) => l.usuarioId === quem) : linhas;
    const c = minhas.filter((l) => l.tipo !== "nota");
    const r: Record<TipoMeta, number> = {
      contatos: c.length,
      ligacoes: c.filter((l) => l.tipo === "ligacao").length,
      atendidas: c.filter((l) => l.tipo === "ligacao" && l.resultado && !["nao_atendeu", "caixa_postal", "numero_invalido"].includes(l.resultado)).length,
      whatsapp: c.filter((l) => l.tipo === "whatsapp").length,
      dm: c.filter((l) => l.tipo === "dm_instagram").length,
      emails: c.filter((l) => l.tipo === "email").length,
      visitas: c.filter((l) => l.tipo === "visita").length,
      respostas: c.filter((l) => l.resultado && RESPOSTAS.includes(l.resultado)).length,
      reunioes: c.filter((l) => l.resultado === "agendou").length,
      leads_novos: (quem ? novos.filter((n) => n.criadoPor === quem) : novos).length,
      fechados: new Set(minhas.filter((l) => l.tipo === "nota" && l.conteudo === `Mudou para “${NOMES_ETAPA.fechado}”.`).map((l) => l.contatoId)).size,
    };
    return r;
  };
  return contar;
}

export function listarMetas(db: Db) {
  return db.select().from(crmMetas).orderBy(asc(crmMetas.periodo), asc(crmMetas.tipo));
}

export async function salvarMeta(db: Db, adminId: string | null, d: { pessoaId: string | null; periodo: string; tipo: string; alvo: number }) {
  if (!(PERIODOS_META as readonly string[]).includes(d.periodo)) throw new Error("Escolha o período.");
  if (!(TIPOS_META as readonly string[]).includes(d.tipo)) throw new Error("Escolha o que medir.");
  if (!Number.isInteger(d.alvo) || d.alvo < 1 || d.alvo > 100_000) throw new Error("A meta é um número de 1 a 100.000.");
  const periodo = d.periodo as PeriodoMeta;
  const tipo = d.tipo as TipoMeta;
  const mesma = and(d.pessoaId ? eq(crmMetas.pessoaId, d.pessoaId) : isNull(crmMetas.pessoaId), eq(crmMetas.periodo, periodo), eq(crmMetas.tipo, tipo));
  const [ja] = await db.select({ id: crmMetas.id }).from(crmMetas).where(mesma);
  if (ja) await db.update(crmMetas).set({ alvo: d.alvo, atualizadoEm: new Date() }).where(eq(crmMetas.id, ja.id));
  else await db.insert(crmMetas).values({ pessoaId: d.pessoaId, periodo, tipo, alvo: d.alvo });
  await registrarAuditoria(db, { adminId, acao: "crm.meta.salvar", alvo: `${NOMES_META[tipo]} ${NOMES_PERIODO_META[periodo]}`, depois: { pessoaId: d.pessoaId, alvo: d.alvo }, sucesso: true });
}

export async function excluirMeta(db: Db, adminId: string | null, id: string) {
  const [m] = await db.delete(crmMetas).where(eq(crmMetas.id, id)).returning();
  if (!m) throw new Error("Essa meta não existe mais.");
  await registrarAuditoria(db, { adminId, acao: "crm.meta.excluir", alvo: `${NOMES_META[m.tipo]} ${NOMES_PERIODO_META[m.periodo]}`, sucesso: true });
}

export type LinhaMeta = { id: string; tipo: TipoMeta; periodo: PeriodoMeta; alvo: number; feito: number };

/**
 * Painel de metas: metas da equipe e de cada pessoa, com o andamento do período atual, e a
 * divisão de trabalho (leads sob responsabilidade, tarefas abertas e atrasadas de cada um).
 */
export async function painelMetas(db: Db, agora = new Date()) {
  const [metas, equipe] = await Promise.all([listarMetas(db), db.select({ id: admins.id, nome: admins.nome, fotoUrl: admins.fotoUrl }).from(admins).orderBy(asc(admins.nome))]);
  const porPeriodo = {} as Record<PeriodoMeta, Awaited<ReturnType<typeof andamento>>>;
  for (const p of PERIODOS_META) porPeriodo[p] = await andamento(db, p, agora);
  const com = (pessoa: string | null): LinhaMeta[] =>
    metas
      .filter((m) => m.pessoaId === pessoa)
      .map((m) => ({ id: m.id, tipo: m.tipo, periodo: m.periodo, alvo: m.alvo, feito: porPeriodo[m.periodo](pessoa)[m.tipo] }));

  // divisão de trabalho
  const hoje = janela("dia", agora);
  const [leads, abertas, atrasadas] = await Promise.all([
    db.select({ id: crmContatos.responsavelId, n: count() }).from(crmContatos).where(inArray(crmContatos.etapa, ETAPAS_ATIVAS)).groupBy(crmContatos.responsavelId),
    db
      .select({ id: crmTarefas.usuarioId, n: count() })
      .from(crmTarefas)
      .where(and(eq(crmTarefas.concluida, false), lt(crmTarefas.inicio, hoje.ate)))
      .groupBy(crmTarefas.usuarioId),
    db
      .select({ id: crmTarefas.usuarioId, n: count() })
      .from(crmTarefas)
      .where(and(eq(crmTarefas.concluida, false), lt(crmTarefas.inicio, hoje.de)))
      .groupBy(crmTarefas.usuarioId),
  ]);
  const num = (xs: { id: string | null; n: number }[], id: string | null) => Number(xs.find((x) => x.id === id)?.n ?? 0);
  const hojeDe = porPeriodo.dia;
  const semanaDe = porPeriodo.semana;

  return {
    equipe: { metas: com(null), hoje: hojeDe(null), semana: semanaDe(null) },
    pessoas: equipe.map((a) => ({
      ...a,
      metas: com(a.id),
      hoje: hojeDe(a.id),
      semana: semanaDe(a.id),
      leadsAtivos: num(leads, a.id),
      tarefasHoje: num(abertas, a.id),
      atrasadas: num(atrasadas, a.id),
    })),
    semDono: num(leads, null),
  };
}

/** Resumo para o Início: as metas da equipe de hoje e da semana. */
export async function resumoMetas(db: Db, agora = new Date()) {
  const metas = (await listarMetas(db)).filter((m) => !m.pessoaId && m.periodo !== "mes");
  if (!metas.length) return [];
  const dia = await andamento(db, "dia", agora);
  const semana = await andamento(db, "semana", agora);
  return metas.map((m) => ({ ...m, feito: (m.periodo === "dia" ? dia : semana)(null)[m.tipo] }));
}


// ── Ritmo esperado (04/12/2026) ──
const FUSO = 3 * 3600_000;
const diaUtil = (dia: string) => {
  const d = new Date(`${dia}T12:00:00Z`).getUTCDay();
  return d !== 0 && d !== 6;
};
/** Quanto do horário comercial de hoje (9h–18h, Brasília) já passou: de 0 a 1. */
export function fracaoDoDiaUtil(agora: Date) {
  const l = new Date(agora.getTime() - FUSO);
  const h = l.getUTCHours() + l.getUTCMinutes() / 60;
  return Math.min(1, Math.max(0, (h - 9) / 9));
}
export type SituacaoRitmo = "batida" | "no_ritmo" | "atras" | "muito_atras";
/**
 * Quanto já devia estar feito agora. Dia: pelo horário comercial (9h–18h). Semana e mês: pelos dias
 * úteis (seg–sex) que já passaram, contando o pedaço de hoje. Verde = batida ou no ritmo; amarelo =
 * um pouco atrás (até 30% do esperado, ou 1); vermelho = bem atrás.
 */
export function ritmoMeta(m: { periodo: PeriodoMeta; alvo: number; feito: number }, agora = new Date()) {
  const hoje = dataParaDia(agora);
  let frac = fracaoDoDiaUtil(agora);
  if (m.periodo !== "dia") {
    const { ini, fim } = janela(m.periodo, agora);
    let total = 0;
    let passados = 0;
    for (let d = ini; d < fim; d = somarDias(d, 1)) {
      if (!diaUtil(d)) continue;
      total++;
      if (d < hoje) passados++;
      else if (d === hoje) passados += frac;
    }
    frac = total ? passados / total : 1;
  }
  const esperado = Math.min(m.alvo, Math.round(m.alvo * frac));
  const faltam = Math.max(0, m.alvo - m.feito);
  const atraso = esperado - m.feito;
  const situacao: SituacaoRitmo = m.feito >= m.alvo ? "batida" : atraso <= 0 ? "no_ritmo" : atraso <= Math.max(1, Math.ceil(esperado * 0.3)) ? "atras" : "muito_atras";
  return { esperado, faltam, situacao };
}
