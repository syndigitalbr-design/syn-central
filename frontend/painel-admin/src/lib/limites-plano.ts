import { and, count, countDistinct, eq, gte } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, conversas, eventos, preferencias, respostasIa } from "@/db/schema";
import { diaParaData } from "./agenda-datas";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { NOME_PLANO, nivelDoPlano, type NivelPlano } from "./cliente/planos";

/**
 * LIMITES DOS PLANOS (04/12/2026, pedido do Matheus). Por DIA (horário de Brasília):
 *  - SYN START: a IA atende até 10 pessoas diferentes, com até 20 respostas para cada uma;
 *  - SYN PRO: 25 pessoas, 30 respostas cada;
 *  - SYN ELITE (e Personalizado, e cliente sem plano): sem limite.
 * Tudo editável em Configurações → Planos e limites (e por cliente em Clínicas → Acesso). 0 = sem limite.
 *
 * Quando o limite acaba, a IA manda UMA vez o recado (texto editável) para a pessoa e para de responder
 * a ela até o dia seguinte: a conversa fica para a equipe. Cada vez vira um evento `limite_plano`, que
 * vira aviso no grupo do cliente e no grupo da SYN (src/lib/avisos-grupo.ts).
 */
export type LimitePlano = { contatosDia: number; respostasPorContato: number };
export type ConfigLimites = {
  planos: Record<NivelPlano, LimitePlano>;
  /** Teste grátis (09/12/2026): limites próprios, separados do ELITE. */
  teste: LimitePlano;
  /** Avisar o grupo quando o dia chegar a esta porcentagem do limite de pessoas (ex.: 80). */
  avisarEm: number;
  /** O recado que a pessoa recebe quando o limite acaba. */
  recado: string;
  /** Texto do aviso "está acabando" nos grupos. Campos: {cliente} {plano} {usados} {limite}. */
  textoPerto: string;
  /** Texto do aviso "acabou" nos grupos. Campos: {cliente} {plano} {motivo} {contato} {usados} {limite}. */
  textoAtingido: string;
};
/** Ajuste de um cliente só (vazio = segue o plano). */
export type LimitesDoClienteSalvos = { contatosDia?: number | null; respostasPorContato?: number | null; recado?: string | null };

export const PADRAO_LIMITES: ConfigLimites = {
  planos: {
    start: { contatosDia: 10, respostasPorContato: 20 },
    pro: { contatosDia: 25, respostasPorContato: 30 },
    elite: { contatosDia: 0, respostasPorContato: 0 },
  },
  teste: { contatosDia: 0, respostasPorContato: 0 },
  avisarEm: 80,
  recado: "Obrigado pela mensagem! 😊 Agora quem continua o seu atendimento é a nossa equipe. Já já alguém te responde por aqui.",
  textoPerto: "⚠️ *Limite do plano quase no fim* | {cliente}\nHoje a IA já atendeu *{usados} de {limite}* pessoas do plano {plano}.\nQuando acabar, as próximas ficam para a equipe responder.",
  textoAtingido: "🚫 *Limite do plano atingido* | {cliente}\n{motivo}\nContato: {contato}\nA IA mandou o recado e a conversa ficou para a equipe responder pelo WhatsApp da empresa.",
};

const CHAVE = "limites.planos";
const chaveCliente = (id: string) => `limites.cliente:${id}`;
const NIVEIS: NivelPlano[] = ["start", "pro", "elite"];
const MAX = 100_000;

export async function lerConfigLimites(db: Db): Promise<ConfigLimites> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, CHAVE));
  const v = (p?.v ?? {}) as Partial<ConfigLimites>;
  return {
    planos: Object.fromEntries(NIVEIS.map((n) => [n, { ...PADRAO_LIMITES.planos[n], ...v.planos?.[n] }])) as Record<NivelPlano, LimitePlano>,
    // sem nada salvo, o teste segue o ELITE (como era antes de ter limite próprio)
    teste: { ...PADRAO_LIMITES.planos.elite, ...v.planos?.elite, ...v.teste },
    avisarEm: v.avisarEm ?? PADRAO_LIMITES.avisarEm,
    recado: v.recado?.trim() || PADRAO_LIMITES.recado,
    textoPerto: v.textoPerto?.trim() || PADRAO_LIMITES.textoPerto,
    textoAtingido: v.textoAtingido?.trim() || PADRAO_LIMITES.textoAtingido,
  };
}

const numero = (n: number, nome: string) => {
  if (!Number.isInteger(n) || n < 0 || n > MAX) throw new Error(`${nome}: use um número inteiro de 0 a ${MAX.toLocaleString("pt-BR")} (0 = sem limite).`);
  return n;
};

async function gravar(db: Db, adminId: string | null, chave: string, valor: unknown) {
  await db
    .insert(preferencias)
    .values({ chave, valor, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoPor: adminId, atualizadoEm: new Date() } });
}

export async function salvarConfigLimites(db: Db, adminId: string | null, c: ConfigLimites) {
  const planos = Object.fromEntries(
    NIVEIS.map((n) => [n, { contatosDia: numero(c.planos[n].contatosDia, `${NOME_PLANO[n]}, pessoas por dia`), respostasPorContato: numero(c.planos[n].respostasPorContato, `${NOME_PLANO[n]}, respostas por pessoa`) }]),
  );
  const teste = { contatosDia: numero(c.teste.contatosDia, "Teste grátis, pessoas por dia"), respostasPorContato: numero(c.teste.respostasPorContato, "Teste grátis, respostas por pessoa") };
  if (!Number.isInteger(c.avisarEm) || c.avisarEm < 1 || c.avisarEm > 99) throw new Error("O aviso de “está acabando” vai de 1% a 99%.");
  for (const [t, nome] of [
    [c.recado, "O recado para a pessoa"],
    [c.textoPerto, "O aviso de “está acabando”"],
    [c.textoAtingido, "O aviso de “acabou”"],
  ] as const) {
    if (!t.trim()) throw new Error(`${nome} não pode ficar vazio.`);
    if (t.length > 1_000) throw new Error(`${nome} passou de 1.000 letras.`);
  }
  const valor = { planos, teste, avisarEm: c.avisarEm, recado: c.recado.trim(), textoPerto: c.textoPerto.trim(), textoAtingido: c.textoAtingido.trim() };
  await gravar(db, adminId, CHAVE, valor);
  await registrarAuditoria(db, { adminId, acao: "limites.planos", alvo: null, depois: valor, sucesso: true });
  avisarTelaMudou();
}

export async function lerLimitesSalvosDoCliente(db: Db, clinicaId: string): Promise<LimitesDoClienteSalvos> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chaveCliente(clinicaId)));
  return (p?.v ?? {}) as LimitesDoClienteSalvos;
}

/** Ajuste só deste cliente. null num campo = segue o plano. */
export async function salvarLimitesDoCliente(db: Db, adminId: string | null, clinicaId: string, d: LimitesDoClienteSalvos) {
  const valor: LimitesDoClienteSalvos = {
    contatosDia: d.contatosDia == null ? null : numero(d.contatosDia, "Pessoas por dia"),
    respostasPorContato: d.respostasPorContato == null ? null : numero(d.respostasPorContato, "Respostas por pessoa"),
    recado: d.recado?.trim() ? d.recado.trim().slice(0, 1_000) : null,
  };
  if (valor.contatosDia == null && valor.respostasPorContato == null && !valor.recado) await db.delete(preferencias).where(eq(preferencias.chave, chaveCliente(clinicaId)));
  else await gravar(db, adminId, chaveCliente(clinicaId), valor);
  await registrarAuditoria(db, { adminId, acao: "limites.cliente", alvo: clinicaId, depois: valor, sucesso: true });
  avisarTelaMudou();
}

export type LimitesDoCliente = LimitePlano & { plano: string; nivel: NivelPlano; recado: string; ajustado: boolean; semLimite: boolean };

/** O que vale hoje para este cliente: o do plano, com o ajuste dele por cima. */
export async function limitesDoCliente(db: Db, clinicaId: string, cfg?: ConfigLimites): Promise<LimitesDoCliente> {
  const c = cfg ?? (await lerConfigLimites(db));
  const [cl] = await db.select({ plano: clinicas.plano }).from(clinicas).where(eq(clinicas.id, clinicaId));
  const nivel = nivelDoPlano(cl?.plano ?? "");
  const base = /teste/i.test(cl?.plano ?? "") ? c.teste : c.planos[nivel];
  const a = await lerLimitesSalvosDoCliente(db, clinicaId);
  const contatosDia = a.contatosDia ?? base.contatosDia;
  const respostasPorContato = a.respostasPorContato ?? base.respostasPorContato;
  return {
    plano: cl?.plano?.trim() || "Sem plano",
    nivel,
    contatosDia,
    respostasPorContato,
    recado: a.recado || c.recado,
    ajustado: a.contatosDia != null || a.respostasPorContato != null || !!a.recado,
    semLimite: !contatosDia && !respostasPorContato,
  };
}

/** Meia-noite de hoje em Brasília. */
export function inicioDoDia(agora: Date) {
  return diaParaData(new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10))!;
}

/** Quantas pessoas diferentes a IA respondeu hoje. */
export async function pessoasAtendidasHoje(db: Db, clinicaId: string, agora: Date) {
  const [r] = await db
    .select({ n: countDistinct(conversas.contatoId) })
    .from(respostasIa)
    .innerJoin(conversas, eq(conversas.id, respostasIa.conversaId))
    .where(and(eq(respostasIa.clinicaId, clinicaId), eq(respostasIa.status, "respondida"), gte(respostasIa.criadoEm, inicioDoDia(agora))));
  return r?.n ?? 0;
}

async function respostasHojeParaContato(db: Db, clinicaId: string, contatoId: string, agora: Date) {
  const [r] = await db
    .select({ n: count() })
    .from(respostasIa)
    .innerJoin(conversas, eq(conversas.id, respostasIa.conversaId))
    .where(and(eq(respostasIa.clinicaId, clinicaId), eq(conversas.contatoId, contatoId), eq(respostasIa.status, "respondida"), gte(respostasIa.criadoEm, inicioDoDia(agora))));
  return r?.n ?? 0;
}

async function recadoJaFoiHoje(db: Db, clinicaId: string, contatoId: string, agora: Date) {
  const [r] = await db
    .select({ id: eventos.id })
    .from(eventos)
    .innerJoin(conversas, eq(conversas.id, eventos.conversaId))
    .where(and(eq(eventos.clinicaId, clinicaId), eq(eventos.tipo, "limite_plano"), eq(conversas.contatoId, contatoId), gte(eventos.criadoEm, inicioDoDia(agora))))
    .limit(1);
  return !!r;
}

export type LimiteAtingido = { motivo: "pessoas" | "respostas"; usados: number; limite: number; plano: string; recado: string; recadoJaFoi: boolean };

/**
 * A IA ainda pode responder esta pessoa hoje? null = pode. Quem já foi atendido hoje continua (até o
 * limite de respostas dele); quem é novo no dia só entra se ainda houver vaga de pessoas.
 */
export async function conferirLimite(db: Db, clinicaId: string, contatoId: string, agora: Date): Promise<LimiteAtingido | null> {
  const l = await limitesDoCliente(db, clinicaId);
  if (l.semLimite) return null;
  const minhas = await respostasHojeParaContato(db, clinicaId, contatoId, agora);
  let r: Omit<LimiteAtingido, "recadoJaFoi"> | null = null;
  if (minhas > 0) {
    if (l.respostasPorContato > 0 && minhas >= l.respostasPorContato) r = { motivo: "respostas", usados: minhas, limite: l.respostasPorContato, plano: l.plano, recado: l.recado };
  } else if (l.contatosDia > 0) {
    const pessoas = await pessoasAtendidasHoje(db, clinicaId, agora);
    if (pessoas >= l.contatosDia) r = { motivo: "pessoas", usados: pessoas, limite: l.contatosDia, plano: l.plano, recado: l.recado };
  }
  return r && { ...r, recadoJaFoi: await recadoJaFoiHoje(db, clinicaId, contatoId, agora) };
}

/** Guarda que o limite acabou para esta pessoa (vira aviso nos grupos). */
export async function registrarLimite(db: Db, p: { clinicaId: string; conversaId: string }, l: LimiteAtingido) {
  await db.insert(eventos).values({ clinicaId: p.clinicaId, conversaId: p.conversaId, tipo: "limite_plano", dados: { motivo: l.motivo, usados: l.usados, limite: l.limite, plano: l.plano } });
}

export const frasesDoMotivo = (m: string, usados: number, limite: number) =>
  m === "respostas" ? `Esta pessoa já recebeu ${usados} de ${limite} respostas da IA hoje.` : `A IA já atendeu ${usados} de ${limite} pessoas hoje.`;

/** Troca {campo} pelo valor (campo desconhecido fica como está). */
export function preencher(texto: string, campos: Record<string, string | number>) {
  return texto.replace(/\{(\w+)\}/g, (m, k: string) => (k in campos ? String(campos[k]) : m));
}

/** Uso de hoje para mostrar nas telas. */
export async function usoDeHoje(db: Db, clinicaId: string, agora = new Date()) {
  const [l, pessoas, [bloq]] = await Promise.all([
    limitesDoCliente(db, clinicaId),
    pessoasAtendidasHoje(db, clinicaId, agora),
    db.select({ n: count() }).from(eventos).where(and(eq(eventos.clinicaId, clinicaId), eq(eventos.tipo, "limite_plano"), gte(eventos.criadoEm, inicioDoDia(agora)))),
  ]);
  return { ...l, pessoas, barradas: bloq?.n ?? 0 };
}
