import { and, desc, eq, gte, isNotNull, lt, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, contatos, gastosIa, recursosControle, TIPOS_GASTO_IA } from "@/db/schema";
import { MODELOS_IA } from "./ia-modelos";
import { hojeBrasilia, periodoAnterior, type Periodo } from "./periodo";
import { ATALHOS_RESULTADOS, intervaloDe, lerFiltroResultados } from "./resultados-filtro";

/**
 * TOKENS DA IA, TUDO NUM LUGAR (23/12/2026, pedido do Matheus: "quero ter um controle fino de tokens").
 * Só LÊ o livro de gastos (`gastos_ia`, nunca apagado): por dia, cliente, uso, modelo, conversa ou grupo,
 * e as chamadas mais pesadas. Todos os filtros valem para tudo na tela.
 */
export type TipoGasto = (typeof TIPOS_GASTO_IA)[number];
export const NOME_TIPO: Record<TipoGasto, string> = {
  resposta: "Respostas no WhatsApp",
  followup: "Follow-ups",
  audio: "Áudios transcritos",
  simulador: "Simulador e testes",
  resumo: "Resumos para a equipe",
  grupo: "Grupos (Anotar reservas e Fale com a IA)",
  formulario: "Criação de formulário",
  analise: "Análise de comportamento",
  outro: "Outros (antes de 23/12/2026)",
};
/** O modelo pode vir com a data no fim ("claude-haiku-5-5-20261001"): mostra o nome da tabela. */
export const nomeModelo = (m: string) => MODELOS_IA.find((x) => m === x.id || m.startsWith(`${x.id}-`))?.nome ?? (m === SEM_MODELO ? "Não anotado" : m);
export const SEM_MODELO = "sem-modelo";

export type FiltroTokens = {
  atalho: string | null;
  periodo: Periodo | null;
  anterior: Periodo | null;
  cliente: string;
  tipo: TipoGasto | "";
  modelo: string;
  /** Pelo que as listas e o gráfico são ordenados: tokens ou dólares. */
  por: "tokens" | "custo";
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function lerFiltroTokens(sp: Record<string, string | string[] | undefined>, agora = new Date()): FiltroTokens {
  const { atalho, periodo } = lerFiltroResultados(sp, agora); // mesmos atalhos e datas de "Resultados"
  const tipo = txt(sp.tipo);
  return {
    atalho,
    periodo,
    anterior: periodo ? periodoAnterior(periodo) : null,
    cliente: UUID.test(txt(sp.cliente)) ? txt(sp.cliente) : "",
    tipo: (TIPOS_GASTO_IA as readonly string[]).includes(tipo) ? (tipo as TipoGasto) : "",
    modelo: txt(sp.modelo).slice(0, 80),
    por: sp.por === "custo" ? "custo" : "tokens",
  };
}
export { ATALHOS_RESULTADOS as ATALHOS_TOKENS };

export type Gasto = { lidos: number; escritos: number; tokens: number; micro: number; chamadas: number };
const lidos = sql<string>`coalesce(sum(${gastosIa.tokensEntrada}), 0)`;
const escritos = sql<string>`coalesce(sum(${gastosIa.tokensSaida}), 0)`;
const micro = sql<string>`coalesce(sum(${gastosIa.custoMicrodolares}), 0)`;
const SOMAS = { lidos, escritos, micro, chamadas: sql<string>`count(*)` };
const gasto = (r?: { lidos: string; escritos: string; micro: string; chamadas: string }): Gasto => {
  const l = Number(r?.lidos ?? 0);
  const e = Number(r?.escritos ?? 0);
  return { lidos: l, escritos: e, tokens: l + e, micro: Number(r?.micro ?? 0), chamadas: Number(r?.chamadas ?? 0) };
};

const modeloCol = sql<string>`coalesce(${gastosIa.modelo}, 'sem-modelo')`;
const diaCol = sql<string>`to_char((${gastosIa.criadoEm} at time zone 'UTC') - interval '3 hours', 'YYYY-MM-DD')`;

function onde(f: FiltroTokens, periodo: Periodo | null): SQL | undefined {
  const [de, ate] = intervaloDe(periodo);
  return and(
    gte(gastosIa.criadoEm, de),
    lt(gastosIa.criadoEm, ate),
    f.cliente ? eq(gastosIa.clinicaId, f.cliente) : undefined,
    f.tipo ? eq(gastosIa.tipo, f.tipo) : undefined,
    f.modelo ? eq(modeloCol, f.modelo) : undefined,
  );
}

export async function totalTokens(db: Db, f: FiltroTokens, periodo: Periodo | null): Promise<Gasto> {
  const [r] = await db.select(SOMAS).from(gastosIa).where(onde(f, periodo));
  return gasto(r);
}

/** Colunas do gráfico: um dia por coluna; períodos longos (mais de 62 dias) viram um mês por coluna. */
export function preencherDias(linhas: ({ dia: string } & Gasto)[], periodo: Periodo | null, hoje: string) {
  const zero: Gasto = { lidos: 0, escritos: 0, tokens: 0, micro: 0, chamadas: 0 };
  const de = periodo?.de ?? linhas[0]?.dia ?? hoje;
  const ate = periodo?.ate ?? hoje;
  const dias: string[] = [];
  for (let t = Date.parse(`${de}T00:00:00Z`); t <= Date.parse(`${ate}T00:00:00Z`); t += 86_400_000) dias.push(new Date(t).toISOString().slice(0, 10));
  const porMes = dias.length > 62;
  const mapa = new Map<string, Gasto>();
  for (const d of dias) mapa.set(porMes ? d.slice(0, 7) : d, { ...zero });
  for (const l of linhas) {
    const g = mapa.get(porMes ? l.dia.slice(0, 7) : l.dia);
    if (g) for (const k of ["lidos", "escritos", "tokens", "micro", "chamadas"] as const) g[k] += l[k];
  }
  return { porMes, colunas: [...mapa].map(([chave, g]) => ({ chave, ...g })) };
}

export async function painelTokens(db: Db, f: FiltroTokens, agora = new Date()) {
  const w = onde(f, f.periodo);
  const ordem = f.por === "custo" ? desc(micro) : desc(sql`coalesce(sum(${gastosIa.tokensEntrada} + ${gastosIa.tokensSaida}), 0)`);
  const uma = f.por === "custo" ? desc(gastosIa.custoMicrodolares) : desc(sql`${gastosIa.tokensEntrada} + ${gastosIa.tokensSaida}`);
  const [total, antes, dias, porCliente, porTipo, porModelo, conversas, chamadas, listaClientes] = await Promise.all([
    totalTokens(db, f, f.periodo),
    f.anterior ? totalTokens(db, f, f.anterior) : Promise.resolve(null),
    db.select({ dia: diaCol, ...SOMAS }).from(gastosIa).where(w).groupBy(diaCol).orderBy(diaCol),
    db
      .select({ id: gastosIa.clinicaId, nome: clinicas.nome, limite: clinicaIa.limiteMensalCentavos, gastoMes: clinicaIa.gastoMesMicrodolares, ...SOMAS })
      .from(gastosIa)
      .leftJoin(clinicas, eq(clinicas.id, gastosIa.clinicaId))
      .leftJoin(clinicaIa, eq(clinicaIa.clinicaId, gastosIa.clinicaId))
      .where(w)
      .groupBy(gastosIa.clinicaId, clinicas.nome, clinicaIa.limiteMensalCentavos, clinicaIa.gastoMesMicrodolares)
      .orderBy(ordem),
    db.select({ tipo: gastosIa.tipo, ...SOMAS }).from(gastosIa).where(w).groupBy(gastosIa.tipo).orderBy(ordem),
    db.select({ modelo: modeloCol, ...SOMAS }).from(gastosIa).where(w).groupBy(modeloCol).orderBy(ordem),
    db
      .select({ contatoId: gastosIa.contatoId, clinicaId: gastosIa.clinicaId, cliente: clinicas.nome, nome: contatos.nome, telefone: contatos.telefone, grupo: recursosControle.nome, ...SOMAS })
      .from(gastosIa)
      .leftJoin(contatos, eq(contatos.id, gastosIa.contatoId))
      .leftJoin(recursosControle, eq(recursosControle.id, contatos.recursoId))
      .leftJoin(clinicas, eq(clinicas.id, gastosIa.clinicaId))
      .where(and(w, isNotNull(gastosIa.contatoId)))
      .groupBy(gastosIa.contatoId, gastosIa.clinicaId, clinicas.nome, contatos.nome, contatos.telefone, recursosControle.nome)
      .orderBy(ordem)
      .limit(20),
    db
      .select({ id: gastosIa.id, em: gastosIa.criadoEm, tipo: gastosIa.tipo, modelo: modeloCol, lidos: gastosIa.tokensEntrada, escritos: gastosIa.tokensSaida, micro: gastosIa.custoMicrodolares, contatoId: gastosIa.contatoId, clinicaId: gastosIa.clinicaId, cliente: clinicas.nome, nome: contatos.nome, telefone: contatos.telefone, grupo: recursosControle.nome })
      .from(gastosIa)
      .leftJoin(contatos, eq(contatos.id, gastosIa.contatoId))
      .leftJoin(recursosControle, eq(recursosControle.id, contatos.recursoId))
      .leftJoin(clinicas, eq(clinicas.id, gastosIa.clinicaId))
      .where(w)
      .orderBy(uma)
      .limit(15),
    db.select({ id: clinicas.id, nome: clinicas.nome }).from(clinicas).orderBy(clinicas.nome),
  ]);
  return {
    total,
    antes,
    grafico: preencherDias(dias.map((d) => ({ dia: d.dia, ...gasto(d) })), f.periodo, hojeBrasilia(agora)),
    porCliente: porCliente.map((c) => ({ id: c.id, nome: c.nome ?? "Cliente excluído", limiteCentavos: c.limite ?? 0, gastoMesMicro: Number(c.gastoMes ?? 0), ...gasto(c) })),
    porTipo: porTipo.map((t) => ({ tipo: t.tipo, ...gasto(t) })),
    porModelo: porModelo.map((m) => ({ modelo: m.modelo, ...gasto(m) })),
    conversas: conversas.map((c) => ({ contatoId: c.contatoId!, clinicaId: c.clinicaId, cliente: c.cliente, nome: c.nome, telefone: c.telefone, grupo: c.grupo, ...gasto(c) })),
    chamadas,
    listaClientes,
  };
}
