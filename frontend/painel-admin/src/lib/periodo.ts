import { and, count, eq, gte, inArray, isNotNull, isNull, lt, lte, sql, sum } from "drizzle-orm";
import type { Db } from "@/db";
import { contatos, custosIa, eventos, lancamentos, mensagens, respostasIa } from "@/db/schema";

/** Período de datas (dias inteiros, horário de Brasília), ambos inclusivos: "2026-11-18". */
export type Periodo = { de: string; ate: string };
export type Agrupamento = "dia" | "semana" | "mes";

export const ATALHOS = [
  ["hoje", "Hoje"],
  ["7d", "7 dias"],
  ["30d", "30 dias"],
  ["mes", "Este mês"],
  ["mes_passado", "Mês passado"],
  ["90d", "90 dias"],
  ["ano", "Este ano"],
] as const;
export type Atalho = (typeof ATALHOS)[number][0];

const DIA_MS = 86_400_000;
const OFFSET_MS = 3 * 3600_000; // Brasília, UTC−3

const paraData = (s: string) => new Date(`${s}T00:00:00Z`);
const paraTexto = (d: Date) => d.toISOString().slice(0, 10);
const somarDias = (s: string, n: number) => paraTexto(new Date(paraData(s).getTime() + n * DIA_MS));
const diasEntre = (p: Periodo) => Math.round((paraData(p.ate).getTime() - paraData(p.de).getTime()) / DIA_MS) + 1;

/** Hoje em Brasília. */
export const hojeBrasilia = (agora: Date) => paraTexto(new Date(agora.getTime() - OFFSET_MS));

export function periodoDoAtalho(atalho: Atalho, hoje: string): Periodo {
  const [a, m] = hoje.split("-").map(Number);
  switch (atalho) {
    case "hoje":
      return { de: hoje, ate: hoje };
    case "7d":
      return { de: somarDias(hoje, -6), ate: hoje };
    case "30d":
      return { de: somarDias(hoje, -29), ate: hoje };
    case "90d":
      return { de: somarDias(hoje, -89), ate: hoje };
    case "mes":
      return { de: `${hoje.slice(0, 7)}-01`, ate: hoje };
    case "mes_passado": {
      const inicio = paraTexto(new Date(Date.UTC(a, m - 2, 1)));
      return { de: inicio, ate: paraTexto(new Date(Date.UTC(a, m - 1, 0))) };
    }
    case "ano":
      return { de: `${a}-01-01`, ate: hoje };
  }
}

/** O período do mesmo tamanho, logo antes. */
export function periodoAnterior(p: Periodo): Periodo {
  const n = diasEntre(p);
  return { de: somarDias(p.de, -n), ate: somarDias(p.de, -1) };
}

export function agrupamentoAuto(p: Periodo): Agrupamento {
  const n = diasEntre(p);
  return n <= 45 ? "dia" : n <= 190 ? "semana" : "mes";
}

/** Confere um período vindo da URL; se inválido, devolve null. Máximo de 3 anos. */
export function lerPeriodo(de: unknown, ate: unknown): Periodo | null {
  const ok = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(paraData(v).getTime());
  if (!ok(de) || !ok(ate) || de > ate) return null;
  return diasEntre({ de, ate }) <= 1100 ? { de, ate } : null;
}

/** Início do grupo a que o dia pertence. */
function chaveDoDia(dia: string, g: Agrupamento): string {
  if (g === "dia") return dia;
  if (g === "mes") return dia.slice(0, 7);
  const d = paraData(dia);
  const desdeSegunda = (d.getUTCDay() + 6) % 7;
  return somarDias(dia, -desdeSegunda);
}

export type Ponto = {
  chave: string;
  receita: number;
  despesa: number;
  custoIa: number;
  lucro: number;
  recebidas: number;
  respondidas: number;
  leads: number;
  agendamentos: number;
  transferencias: number;
};

const vazio = (chave: string): Ponto => ({
  chave, receita: 0, despesa: 0, custoIa: 0, lucro: 0,
  recebidas: 0, respondidas: 0, leads: 0, agendamentos: 0, transferencias: 0,
});

const CAMPO_EVENTO: Record<string, keyof Ponto> = {
  mensagem_recebida: "recebidas",
  mensagem_respondida: "respondidas",
  lead: "leads",
  agendamento: "agendamentos",
  transferencia: "transferencias",
};

const diaBrasilia = (col: unknown) => sql<string>`to_char((${col} at time zone 'UTC') - interval '3 hours', 'YYYY-MM-DD')`;

/** Tudo que o Dashboard mostra no período: pontos do gráfico e totais. */
export async function dadosPeriodo(db: Db, p: Periodo, g: Agrupamento): Promise<{ pontos: Ponto[]; totais: Ponto }> {
  const inicio = new Date(paraData(p.de).getTime() + OFFSET_MS);
  const fim = new Date(paraData(p.ate).getTime() + DIA_MS + OFFSET_MS);
  const diaIa = diaBrasilia(custosIa.criadoEm);
  const diaEv = diaBrasilia(eventos.criadoEm);
  const diaMsg = diaBrasilia(mensagens.criadaEm);
  const diaResp = diaBrasilia(respostasIa.criadoEm);
  const diaContato = diaBrasilia(contatos.criadoEm);
  const diaLanc = sql<string>`to_char(${lancamentos.data}, 'YYYY-MM-DD')`;

  const [lanc, ia, ev] = await Promise.all([
    db
      .select({ dia: diaLanc, tipo: lancamentos.tipo, total: sum(lancamentos.valorCentavos) })
      .from(lancamentos)
      .where(and(gte(lancamentos.data, p.de), lte(lancamentos.data, p.ate)))
      .groupBy(diaLanc, lancamentos.tipo),
    db
      .select({ dia: diaIa, total: sum(custosIa.centavos) })
      .from(custosIa)
      .where(and(gte(custosIa.criadoEm, inicio), lt(custosIa.criadoEm, fim)))
      .groupBy(diaIa),
    // 24/11/2026: contado direto das conversas do painel (os "eventos" do n8n pararam);
    // agendamentos continuam vindo dos eventos (entram com a agenda)
    Promise.all([
      db
        .select({ dia: diaMsg, tipo: sql<string>`'mensagem_recebida'`, total: count() })
        .from(mensagens)
        .where(and(eq(mensagens.origem, "paciente"), isNotNull(mensagens.clinicaId), gte(mensagens.criadaEm, inicio), lt(mensagens.criadaEm, fim)))
        .groupBy(diaMsg),
      db
        .select({ dia: diaResp, tipo: sql<string>`'mensagem_respondida'`, total: count() })
        .from(respostasIa)
        .where(and(inArray(respostasIa.status, ["respondida", "agrupada"]), gte(respostasIa.criadoEm, inicio), lt(respostasIa.criadoEm, fim)))
        .groupBy(diaResp),
      db
        .select({ dia: diaContato, tipo: sql<string>`'lead'`, total: count() })
        .from(contatos)
        .where(and(isNotNull(contatos.clinicaId), gte(contatos.criadoEm, inicio), lt(contatos.criadoEm, fim)))
        .groupBy(diaContato),
      db
        .select({ dia: diaEv, tipo: eventos.tipo, total: count() })
        .from(eventos)
        .where(and(eq(eventos.tipo, "agendamento"), gte(eventos.criadoEm, inicio), lt(eventos.criadoEm, fim)))
        .groupBy(diaEv, eventos.tipo),
    ]).then((partes) => partes.flat()),
  ]);

  // todos os grupos do período, em ordem, mesmo os vazios
  const grupos = new Map<string, Ponto>();
  for (let d = p.de; d <= p.ate; d = somarDias(d, 1)) {
    const k = chaveDoDia(d, g);
    if (!grupos.has(k)) grupos.set(k, vazio(k));
  }
  const total = vazio("total");
  const somar = (dia: string, campo: keyof Ponto, v: number) => {
    const ponto = grupos.get(chaveDoDia(dia, g));
    if (!ponto) return;
    (ponto[campo] as number) += v;
    (total[campo] as number) += v;
  };
  for (const l of lanc) somar(l.dia, l.tipo === "receita" ? "receita" : "despesa", Number(l.total ?? 0));
  for (const l of ia) {
    somar(l.dia, "custoIa", Number(l.total ?? 0));
    somar(l.dia, "despesa", Number(l.total ?? 0));
  }
  for (const l of ev) {
    const campo = CAMPO_EVENTO[l.tipo];
    if (campo) somar(l.dia, campo, Number(l.total));
  }
  const pontos = [...grupos.values()].map((pt) => ({ ...pt, lucro: pt.receita - pt.despesa }));
  return { pontos, totais: { ...total, lucro: total.receita - total.despesa } };
}

/** De onde veio a receita do período, por categoria (mensalidade, implantação…), maior primeiro. */
export async function receitasDoPeriodo(db: Db, p: Periodo) {
  const l = await db
    .select({ categoria: lancamentos.categoria, total: sum(lancamentos.valorCentavos) })
    .from(lancamentos)
    .where(and(eq(lancamentos.tipo, "receita"), gte(lancamentos.data, p.de), lte(lancamentos.data, p.ate)))
    .groupBy(lancamentos.categoria);
  return l.map((x) => ({ categoria: x.categoria, centavos: Number(x.total ?? 0) })).sort((a, b) => b.centavos - a.centavos);
}

/** Despesas do período por categoria (IA inclui o custo automático), maior primeiro. */
export async function despesasDoPeriodo(db: Db, p: Periodo) {
  const inicio = new Date(paraData(p.de).getTime() + OFFSET_MS);
  const fim = new Date(paraData(p.ate).getTime() + DIA_MS + OFFSET_MS);
  const [lanc, [ia]] = await Promise.all([
    db
      .select({ categoria: lancamentos.categoria, total: sum(lancamentos.valorCentavos) })
      .from(lancamentos)
      .where(and(eq(lancamentos.tipo, "despesa"), gte(lancamentos.data, p.de), lte(lancamentos.data, p.ate)))
      .groupBy(lancamentos.categoria),
    db
      .select({ total: sum(custosIa.centavos) })
      .from(custosIa)
      .where(and(gte(custosIa.criadoEm, inicio), lt(custosIa.criadoEm, fim))),
  ]);
  const mapa = new Map<string, number>(lanc.map((l) => [l.categoria, Number(l.total ?? 0)]));
  const totalIa = Number(ia?.total ?? 0);
  if (totalIa > 0) mapa.set("ia", (mapa.get("ia") ?? 0) + totalIa);
  return [...mapa.entries()]
    .map(([categoria, centavos]) => ({ categoria, centavos }))
    .filter((c) => c.centavos > 0)
    .sort((x, y) => y.centavos - x.centavos);
}

/** Cada clínica no período: receita lançada para ela, custo de IA e o que sobrou. */
export async function clinicasDoPeriodo(db: Db, p: Periodo) {
  const { clinicas } = await import("@/db/schema");
  const inicio = new Date(paraData(p.de).getTime() + OFFSET_MS);
  const fim = new Date(paraData(p.ate).getTime() + DIA_MS + OFFSET_MS);
  const [lista, receitas, ia] = await Promise.all([
    db
      .select({ id: clinicas.id, nome: clinicas.nome, status: clinicas.status, mensalidade: clinicas.mensalidadeCentavos, criadaEm: clinicas.criadaEm })
      .from(clinicas)
      .where(isNull(clinicas.excluidaEm))
      .orderBy(clinicas.nome),
    db
      .select({ clinicaId: lancamentos.clinicaId, total: sum(lancamentos.valorCentavos) })
      .from(lancamentos)
      .where(and(eq(lancamentos.tipo, "receita"), gte(lancamentos.data, p.de), lte(lancamentos.data, p.ate)))
      .groupBy(lancamentos.clinicaId),
    db
      .select({ clinicaId: custosIa.clinicaId, total: sum(custosIa.centavos) })
      .from(custosIa)
      .where(and(gte(custosIa.criadoEm, inicio), lt(custosIa.criadoEm, fim)))
      .groupBy(custosIa.clinicaId),
  ]);
  const contagem = { ativa: 0, implantacao: 0, pausada: 0, novas: 0, total: lista.length };
  const linhas = lista.map((c) => {
    contagem[c.status]++;
    if (c.criadaEm >= inicio && c.criadaEm < fim) contagem.novas++;
    const receita = Number(receitas.find((r) => r.clinicaId === c.id)?.total ?? 0);
    const custoIa = Number(ia.find((r) => r.clinicaId === c.id)?.total ?? 0);
    return { id: c.id, nome: c.nome, status: c.status, mensalidade: c.mensalidade, receita, custoIa, lucro: receita - custoIa };
  });
  return { contagem, linhas };
}
