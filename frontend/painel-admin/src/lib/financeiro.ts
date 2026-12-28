import { and, desc, eq, gte, isNull, lt, sql, sum } from "drizzle-orm";
import { z } from "zod";
import { lerReais } from "./dinheiro";
import type { Db } from "@/db";
import {
  clinicas,
  custosIa,
  lancamentos,
} from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { metricasGerais, type Metricas } from "./metricas";

// ── Meses (horário de Brasília, UTC−3 fixo desde 2019) ─────────────────
const OFFSET_MS = 3 * 3600_000;

/** "2026-11-18" do momento `d` no horário de Brasília. */
export function diaDe(d: Date): string {
  return new Date(d.getTime() - OFFSET_MS).toISOString().slice(0, 10);
}

/** "2026-11" do momento `d` no horário de Brasília. */
export function mesDe(d: Date): string {
  return new Date(d.getTime() - OFFSET_MS).toISOString().slice(0, 7);
}

/** Início e fim (exclusivo) do mês, em horário de Brasília. */
export function intervaloMes(mes: string): [Date, Date] {
  const [a, m] = mes.split("-").map(Number);
  return [new Date(Date.UTC(a, m - 1, 1) + OFFSET_MS), new Date(Date.UTC(a, m, 1) + OFFSET_MS)];
}

export function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}

const primeiroDia = (mes: string) => `${mes}-01`;

// ── Categorias ─────────────────────────────────────────────────────────
// nomes das categorias: tabela `opcoes` (Configurações → Nichos e categorias), ver ./opcoes.ts

// ── Mensalidades automáticas ───────────────────────────────────────────
/**
 * A mensalidade do mês, ainda NÃO paga, segue o que está no cliente (28/12/2026: ele zerava a mensalidade e
 * o Dashboard continuava contando). Mudou o valor: muda aqui. Zerou ou foi para a lixeira: sai. A que já foi
 * marcada como paga é dinheiro que entrou: não muda.
 */
async function acertarMensalidades(db: Db, mes: string) {
  const doMes = sql`l.automatico and l.pago_em is null and l.chave_automatica = 'mensalidade:' || c.id || ':' || ${mes}`;
  await db.execute(sql`delete from lancamentos l using clinicas c where ${doMes} and (c.mensalidade_centavos <= 0 or c.excluida_em is not null)`);
  await db.execute(sql`update lancamentos l set valor_centavos = c.mensalidade_centavos, descricao = 'Mensalidade ' || c.nome from clinicas c
    where ${doMes} and (l.valor_centavos <> c.mensalidade_centavos or l.descricao <> 'Mensalidade ' || c.nome)`);
}

/** Cria a receita do mês para cada clínica ativa com mensalidade (não repete) e acerta as que já existem. */
export async function gerarMensalidades(db: Db, mes: string): Promise<number> {
  await acertarMensalidades(db, mes);
  const ativas = await db
    .select({ id: clinicas.id, nome: clinicas.nome, valor: clinicas.mensalidadeCentavos })
    .from(clinicas)
    .where(and(eq(clinicas.status, "ativa"), isNull(clinicas.excluidaEm), sql`${clinicas.mensalidadeCentavos} > 0`));
  if (ativas.length === 0) return 0;
  const criados = await db
    .insert(lancamentos)
    .values(
      ativas.map((c) => ({
        tipo: "receita" as const,
        categoria: "mensalidade" as const,
        descricao: `Mensalidade ${c.nome}`,
        valorCentavos: c.valor,
        data: primeiroDia(mes),
        clinicaId: c.id,
        automatico: true,
        chaveAutomatica: `mensalidade:${c.id}:${mes}`,
      })),
    )
    .onConflictDoNothing({ target: lancamentos.chaveAutomatica })
    .returning({ id: lancamentos.id });
  return criados.length;
}

// ── Lançamentos manuais ────────────────────────────────────────────────
const esquemaLancamento = z
  .object({
    tipo: z.enum(["receita", "despesa"]),
    categoria: z.string().trim().min(1, "Escolha o tipo.").max(60),
    descricao: z.string().trim().min(2, "Escreva uma descrição.").max(120),
    valorReais: z
      .string()
      .trim()
      .transform((v) => lerReais(v) ?? NaN)
      .pipe(z.number({ message: "Valor inválido." }).positive("O valor precisa ser maior que zero.").max(10_000_000)),
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use o calendário)."),
    clinicaId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
    recorrente: z.boolean().optional(),
    inicioEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use o calendário).").optional().or(z.literal("").transform(() => undefined)),
    expiraEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use o calendário).").optional().or(z.literal("").transform(() => undefined)),
    diaVencimento: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? Number(v) : undefined))
      .pipe(z.number().int("Dia do vencimento: um número de 1 a 31.").min(1, "Dia do vencimento: de 1 a 31.").max(31, "Dia do vencimento: de 1 a 31.").optional()),
  })
  .refine((d) => !d.inicioEm || !d.expiraEm || d.expiraEm >= d.inicioEm, { message: "A data de expirar não pode ser antes do começo.", path: ["expiraEm"] });

export async function criarLancamento(
  db: Db,
  adminId: string | null,
  dados: z.input<typeof esquemaLancamento>,
): Promise<string> {
  const d = esquemaLancamento.parse(dados);
  const { tipoDaCategoria } = await import("./opcoes");
  if ((await tipoDaCategoria(db, d.categoria)) !== d.tipo) {
    throw new Error("Essa categoria não combina com o tipo (receita/despesa).");
  }
  const valorCentavos = Math.round(d.valorReais * 100);
  const [l] = await db
    .insert(lancamentos)
    .values({
      tipo: d.tipo, categoria: d.categoria, descricao: d.descricao, valorCentavos,
      data: d.data, clinicaId: d.clinicaId ?? null, criadoPor: adminId, recorrente: d.recorrente ?? false,
      inicioEm: d.inicioEm ?? null, expiraEm: d.expiraEm ?? null, diaVencimento: d.diaVencimento ?? null,
    })
    .returning({ id: lancamentos.id });
  await registrarAuditoria(db, {
    adminId, acao: "lancamento.criar", alvo: l.id,
    depois: { tipo: d.tipo, categoria: d.categoria, descricao: d.descricao, valorCentavos, data: d.data },
    sucesso: true,
  });
  return l.id;
}

/**
 * Editar um lançamento já feito (25/11/2026): descrição, valor, data, "repete todo mês" e as datas
 * do serviço. Mensalidades automáticas não se editam aqui (são marcadas como pagas em Por cliente).
 */
export async function editarLancamento(db: Db, adminId: string | null, id: string, dados: z.input<typeof esquemaLancamento>) {
  const [antes] = await db.select().from(lancamentos).where(eq(lancamentos.id, id));
  if (!antes) throw new Error("Lançamento não encontrado.");
  if (antes.automatico) throw new Error("Mensalidade automática não se edita aqui: marque como paga em Dashboard → Por cliente.");
  const d = esquemaLancamento.parse({ ...dados, tipo: antes.tipo, categoria: dados.categoria || antes.categoria });
  const { tipoDaCategoria } = await import("./opcoes");
  if ((await tipoDaCategoria(db, d.categoria)) !== d.tipo) throw new Error("Essa categoria não combina com o tipo (receita/despesa).");
  const novo = {
    categoria: d.categoria,
    descricao: d.descricao,
    valorCentavos: Math.round(d.valorReais * 100),
    data: d.data,
    clinicaId: d.clinicaId ?? null,
    recorrente: d.recorrente ?? false,
    inicioEm: d.inicioEm ?? null,
    expiraEm: d.expiraEm ?? null,
    diaVencimento: d.diaVencimento ?? null,
  };
  await db.update(lancamentos).set(novo).where(eq(lancamentos.id, id));
  await registrarAuditoria(db, {
    adminId, acao: "lancamento.editar", alvo: id,
    antes: { descricao: antes.descricao, valorCentavos: antes.valorCentavos, data: antes.data, recorrente: antes.recorrente },
    depois: novo, sucesso: true,
  });
}

export async function apagarLancamento(db: Db, adminId: string | null, id: string) {
  const [antes] = await db.delete(lancamentos).where(eq(lancamentos.id, id)).returning();
  if (!antes) throw new Error("Lançamento não encontrado.");
  await registrarAuditoria(db, {
    adminId, acao: "lancamento.apagar", alvo: id,
    antes: { tipo: antes.tipo, categoria: antes.categoria, descricao: antes.descricao, valorCentavos: antes.valorCentavos, data: antes.data },
    sucesso: true,
  });
}

export async function listarLancamentos(db: Db, mes: string) {
  return db
    .select()
    .from(lancamentos)
    .where(and(gte(lancamentos.data, primeiroDia(mes)), lt(lancamentos.data, primeiroDia(somarMeses(mes, 1)))))
    .orderBy(desc(lancamentos.data), desc(lancamentos.criadoEm));
}

// ── Resumos ────────────────────────────────────────────────────────────
const mesLanc = sql<string>`to_char(${lancamentos.data}, 'YYYY-MM')`;
const mesIa = sql<string>`to_char((${custosIa.criadoEm} at time zone 'UTC') - interval '3 hours', 'YYYY-MM')`;
const n = (v: unknown) => Number(v ?? 0);

export type MesFinanceiro = { mes: string; receita: number; despesa: number; custoIa: number; lucro: number };

/** Receita, despesa (lançada + IA) e lucro de cada mês do intervalo, em centavos. */
export async function serieMensal(db: Db, ateMes: string, quantos = 12): Promise<MesFinanceiro[]> {
  const deMes = somarMeses(ateMes, -(quantos - 1));
  const [inicio] = intervaloMes(deMes);
  const [, fim] = intervaloMes(ateMes);

  const lanc = await db
    .select({ mes: mesLanc, tipo: lancamentos.tipo, total: sum(lancamentos.valorCentavos) })
    .from(lancamentos)
    .where(and(gte(lancamentos.data, primeiroDia(deMes)), lt(lancamentos.data, primeiroDia(somarMeses(ateMes, 1)))))
    .groupBy(mesLanc, lancamentos.tipo);
  const ia = await db
    .select({ mes: mesIa, total: sum(custosIa.centavos) })
    .from(custosIa)
    .where(and(gte(custosIa.criadoEm, inicio), lt(custosIa.criadoEm, fim)))
    .groupBy(mesIa);

  return Array.from({ length: quantos }, (_, i) => {
    const mes = somarMeses(deMes, i);
    const receita = n(lanc.find((l) => l.mes === mes && l.tipo === "receita")?.total);
    const custoIa = n(ia.find((l) => l.mes === mes)?.total);
    const despesa = n(lanc.find((l) => l.mes === mes && l.tipo === "despesa")?.total) + custoIa;
    return { mes, receita, despesa, custoIa, lucro: receita - despesa };
  });
}

export async function resumoFinanceiro(db: Db, mes: string) {
  const [m] = await serieMensal(db, mes, 1);
  return { receita: m.receita, despesa: m.despesa, custoIa: m.custoIa, lucro: m.lucro };
}

/** Para onde o dinheiro foi no mês (IA inclui o custo automático), maior primeiro. */
export async function despesasPorCategoria(db: Db, mes: string) {
  const [inicio, fim] = intervaloMes(mes);
  const lanc = await db
    .select({ categoria: lancamentos.categoria, total: sum(lancamentos.valorCentavos) })
    .from(lancamentos)
    .where(
      and(
        eq(lancamentos.tipo, "despesa"),
        gte(lancamentos.data, primeiroDia(mes)),
        lt(lancamentos.data, primeiroDia(somarMeses(mes, 1))),
      ),
    )
    .groupBy(lancamentos.categoria);
  const [ia] = await db
    .select({ total: sum(custosIa.centavos) })
    .from(custosIa)
    .where(and(gte(custosIa.criadoEm, inicio), lt(custosIa.criadoEm, fim)));

  const mapa = new Map<string, number>(lanc.map((l) => [l.categoria, n(l.total)]));
  if (n(ia?.total) > 0) mapa.set("ia", (mapa.get("ia") ?? 0) + n(ia.total));
  return [...mapa.entries()]
    .map(([categoria, centavos]) => ({ categoria, centavos }))
    .filter((c) => c.centavos > 0)
    .sort((x, y) => y.centavos - x.centavos);
}

/** Situação das clínicas e quanto cada uma paga e custa no mês. */
export async function resumoClinicas(db: Db, mes: string) {
  const [inicio, fim] = intervaloMes(mes);
  const lista = await db
    .select({
      id: clinicas.id,
      nome: clinicas.nome,
      status: clinicas.status,
      criadaEm: clinicas.criadaEm,
      mensalidade: clinicas.mensalidadeCentavos,
    })
    .from(clinicas)
    .where(isNull(clinicas.excluidaEm))
    .orderBy(clinicas.nome);
  const ia = await db
    .select({ clinicaId: custosIa.clinicaId, total: sum(custosIa.centavos) })
    .from(custosIa)
    .where(and(gte(custosIa.criadoEm, inicio), lt(custosIa.criadoEm, fim)))
    .groupBy(custosIa.clinicaId);

  const contagem = { ativa: 0, implantacao: 0, pausada: 0, novasNoMes: 0, total: lista.length };
  const porClinica = lista.map((c) => {
    contagem[c.status]++;
    if (c.criadaEm >= inicio && c.criadaEm < fim) contagem.novasNoMes++;
    const custoIa = n(ia.find((x) => x.clinicaId === c.id)?.total);
    const receita = c.status === "ativa" ? c.mensalidade : 0;
    return { id: c.id, nome: c.nome, status: c.status, mensalidade: c.mensalidade, custoIa, lucro: receita - custoIa };
  });
  return { contagem, clinicas: porClinica };
}

/** Atendimento de todas as clínicas juntas no mês. */
export function atendimentoGeral(db: Db, mes: string): Promise<Metricas> {
  const [de, ate] = intervaloMes(mes);
  return metricasGerais(db, de, ate);
}
