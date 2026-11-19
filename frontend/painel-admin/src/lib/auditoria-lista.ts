import { and, desc, eq, gte, lt, notInArray, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, auditoria, clinicas } from "@/db/schema";
import { hojeBrasilia, lerPeriodo, type Periodo } from "./periodo";

/**
 * Tela Auditoria (item G da lista A–L): "Recentes" mostra só os 100 últimos registros; o resto
 * fica no "Arquivo" (nada some do banco), com filtros por semana, mês, dia, período e quem fez.
 */
export const RECENTES = 100;
export const POR_PAGINA = 100;

import { MODOS, type Modo } from "./auditoria-modos";
export { MODOS, type Modo };

export type FiltroArquivo = { modo: Modo; periodo: Periodo; quem: string | null; pagina: number; valores: Record<string, string> };

const DIA_MS = 86_400_000;
const texto = (d: Date) => d.toISOString().slice(0, 10);
const somar = (dia: string, n: number) => texto(new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA_MS));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Segunda-feira da semana ISO "2026-W47". */
function segundaDaSemana(semana: string): string | null {
  const m = /^(\d{4})-W(\d{2})$/.exec(semana);
  if (!m) return null;
  const [ano, n] = [Number(m[1]), Number(m[2])];
  if (n < 1 || n > 53) return null;
  // 4 de janeiro está sempre na semana 1
  const quatroJan = new Date(Date.UTC(ano, 0, 4));
  const segunda1 = new Date(quatroJan.getTime() - ((quatroJan.getUTCDay() + 6) % 7) * DIA_MS);
  return texto(new Date(segunda1.getTime() + (n - 1) * 7 * DIA_MS));
}

/** Semana ISO ("2026-W47") de um dia. */
export function semanaDoDia(dia: string): string {
  const d = new Date(`${dia}T00:00:00Z`);
  const quinta = new Date(d.getTime() + (3 - ((d.getUTCDay() + 6) % 7)) * DIA_MS);
  const ano = quinta.getUTCFullYear();
  const primeira = new Date(Date.UTC(ano, 0, 4));
  const n = 1 + Math.round((quinta.getTime() - primeira.getTime() - (3 - ((primeira.getUTCDay() + 6) % 7)) * DIA_MS) / (7 * DIA_MS));
  return `${ano}-W${String(n).padStart(2, "0")}`;
}

const um = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const str = (v: unknown) => (typeof um(v) === "string" ? (um(v) as string) : "");

/** Lê os filtros do Arquivo vindos da URL. Valor ruim cai no padrão (esta semana). */
export function lerFiltroArquivo(sp: Record<string, unknown>, agora = new Date()): FiltroArquivo {
  const hoje = hojeBrasilia(agora);
  const modo = (MODOS.map(([m]) => m) as string[]).includes(str(sp.modo)) ? (str(sp.modo) as Modo) : "semana";
  const quem = UUID.test(str(sp.quem)) ? str(sp.quem) : null;
  const pagina = Math.max(1, Math.min(1000, Math.floor(Number(str(sp.p)) || 1)));
  const valores = {
    semana: str(sp.semana) || semanaDoDia(hoje),
    mes: /^\d{4}-\d{2}$/.test(str(sp.mes)) ? str(sp.mes) : hoje.slice(0, 7),
    dia: lerPeriodo(str(sp.dia), str(sp.dia)) ? str(sp.dia) : hoje,
    de: str(sp.de),
    ate: str(sp.ate),
  };
  let periodo: Periodo | null = null;
  if (modo === "semana") {
    const seg = segundaDaSemana(valores.semana);
    periodo = seg ? { de: seg, ate: somar(seg, 6) } : null;
  } else if (modo === "mes") {
    const [a, m] = valores.mes.split("-").map(Number);
    periodo = m >= 1 && m <= 12 ? { de: `${valores.mes}-01`, ate: texto(new Date(Date.UTC(a, m, 0))) } : null;
  } else if (modo === "dia") {
    periodo = { de: valores.dia, ate: valores.dia };
  } else {
    periodo = lerPeriodo(valores.de, valores.ate);
  }
  if (!periodo) {
    const seg = segundaDaSemana(semanaDoDia(hoje))!;
    periodo = { de: seg, ate: somar(seg, 6) };
  }
  if (modo === "periodo") Object.assign(valores, { de: periodo.de, ate: periodo.ate });
  return { modo, periodo, quem, pagina, valores };
}

/** Início do dia em Brasília (UTC−3). */
const inicio = (dia: string) => new Date(`${dia}T00:00:00-03:00`);

const colunas = {
  id: auditoria.id,
  acao: auditoria.acao,
  alvo: auditoria.alvo,
  sucesso: auditoria.sucesso,
  criadoEm: auditoria.criadoEm,
  admin: admins.nome,
  clinica: clinicas.nome,
};

function consulta(db: Db, onde: SQL | undefined) {
  return db
    .select(colunas)
    .from(auditoria)
    .leftJoin(admins, eq(admins.id, auditoria.adminId))
    .leftJoin(clinicas, sql`${clinicas.id}::text = ${auditoria.alvo}`)
    .where(onde)
    .orderBy(desc(auditoria.criadoEm), desc(auditoria.id));
}

export type LinhaAuditoria = Awaited<ReturnType<typeof listarRecentes>>[number];

/** Os 100 registros mais recentes. */
export function listarRecentes(db: Db) {
  return consulta(db, undefined).limit(RECENTES);
}

/** IDs dos 100 mais recentes (o que não está aqui é "arquivo"). */
const idsRecentes = (db: Db) => db.select({ id: auditoria.id }).from(auditoria).orderBy(desc(auditoria.criadoEm), desc(auditoria.id)).limit(RECENTES);

/** Arquivo: tudo fora dos 100 recentes, no período e (se escolhido) de quem fez. */
export async function listarArquivo(db: Db, f: FiltroArquivo): Promise<{ linhas: LinhaAuditoria[]; temMais: boolean }> {
  const recentes = (await idsRecentes(db)).map((r) => r.id);
  const condicoes = [gte(auditoria.criadoEm, inicio(f.periodo.de)), lt(auditoria.criadoEm, inicio(somar(f.periodo.ate, 1)))];
  if (recentes.length) condicoes.push(notInArray(auditoria.id, recentes));
  if (f.quem) condicoes.push(eq(auditoria.adminId, f.quem));
  const linhas = await consulta(db, and(...condicoes))
    .limit(POR_PAGINA + 1)
    .offset((f.pagina - 1) * POR_PAGINA);
  return { linhas: linhas.slice(0, POR_PAGINA), temMais: linhas.length > POR_PAGINA };
}

/** Quantos registros estão no arquivo (fora dos 100 recentes). */
export async function totalNoArquivo(db: Db): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(auditoria);
  return Math.max(0, Number(r?.n ?? 0) - RECENTES);
}

/** Quem pode aparecer no filtro "quem fez". */
export const listarQuem = (db: Db) => db.select({ id: admins.id, nome: admins.nome }).from(admins).orderBy(admins.nome);
