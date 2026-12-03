import { and, eq, gte, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  clinicas,
  clinicaWhatsapp,
  mensagens,
  metaGastos,
  preferencias,
} from "@/db/schema";
import { configMeta, criarMeta } from "../integracoes/meta";

/**
 * NÚMEROS E GASTOS DO WHATSAPP (03/12/2026, etapa 6 da API oficial).
 * - Os gastos vêm da própria Meta (pricing_analytics), copiados para a tabela meta_gastos de hora em hora
 *   (e quando alguém aperta "Atualizar agora"). Assim as telas abrem rápido e não dependem da Meta no ar.
 * - Os números de conversas vêm do nosso banco (mensagens), valem para Evolution e Meta.
 * - "Conversas que ainda cabem hoje": a Meta limita quantas pessoas DIFERENTES a empresa pode chamar
 *   primeiro (com modelo) em 24 h (TIER_250, TIER_1K…). O painel conta quem recebeu modelo nas últimas 24 h.
 */
const CHAVE = "meta.gastos.situacao";
const DIAS_COPIADOS = 95;
const INTERVALO_MS = 60 * 60_000;
const FUSO = "America/Sao_Paulo";

export type SituacaoGastos = { em?: string; moeda?: string; erro?: string };

export async function lerSituacaoGastos(db: Db): Promise<SituacaoGastos> {
  const [p] = await db
    .select()
    .from(preferencias)
    .where(eq(preferencias.chave, CHAVE));
  return (p?.valor as SituacaoGastos | undefined) ?? {};
}
async function anotar(db: Db, valor: SituacaoGastos) {
  await db
    .insert(preferencias)
    .values({ chave: CHAVE, valor })
    .onConflictDoUpdate({
      target: preferencias.chave,
      set: { valor, atualizadoEm: new Date() },
    });
}

/** Só os dígitos do número (a Meta devolve "+1 555-159-4932" ou "15551594932"). */
export const digitos = (n: string | null | undefined) =>
  (n ?? "").replace(/\D/g, "");

/** O dia (AAAA-MM-DD) de um ponto da Meta: o meio do intervalo, em UTC (a Meta fecha o dia no fuso dela). */
export function diaDoPonto(inicio: number, fim: number) {
  return new Date(((inicio + fim) / 2) * 1000).toISOString().slice(0, 10);
}

const g = globalThis as unknown as { __synGastosMeta?: number };

/** Copia os gastos da Meta (últimos 95 dias). Sem `forcar`, no máximo uma vez por hora. */
export async function sincronizarGastosMeta(
  db: Db,
  o: { agora?: Date; forcar?: boolean } = {},
) {
  const agora = o.agora ?? new Date();
  if (
    !o.forcar &&
    g.__synGastosMeta &&
    agora.getTime() - g.__synGastosMeta < INTERVALO_MS
  )
    return { pulado: true as const };
  g.__synGastosMeta = agora.getTime();
  const c = await configMeta(db);
  if (!c.token) return { pulado: true as const };
  try {
    const meta = criarMeta({
      token: c.token,
      appSecret: c.appSecret,
      versao: c.versao,
      timeoutMs: 30_000,
    });
    const moeda =
      (await meta.campo<string>(c.wabaId, "currency").catch(() => undefined)) ||
      "USD";
    const fim = Math.floor(agora.getTime() / 1000);
    const pontos = await meta.gastos(
      c.wabaId,
      fim - DIAS_COPIADOS * 86_400,
      fim,
    );
    // soma por chave (a Meta pode devolver o mesmo dia em pedaços)
    const soma = new Map<
      string,
      {
        dia: string;
        telefone: string;
        categoria: string;
        tipo: string;
        volume: number;
        custoMicro: number;
      }
    >();
    for (const p of pontos) {
      const linha = {
        dia: diaDoPonto(p.start, p.end),
        telefone: digitos(p.phone_number) || "?",
        categoria: p.pricing_category ?? "?",
        tipo: p.pricing_type ?? "?",
      };
      const k = `${linha.dia}|${linha.telefone}|${linha.categoria}|${linha.tipo}`;
      const atual = soma.get(k) ?? { ...linha, volume: 0, custoMicro: 0 };
      atual.volume += Number(p.volume) || 0;
      atual.custoMicro += Math.round((Number(p.cost) || 0) * 1_000_000);
      soma.set(k, atual);
    }
    for (const l of soma.values())
      await db
        .insert(metaGastos)
        .values({ ...l, moeda, atualizadoEm: agora })
        .onConflictDoUpdate({
          target: [
            metaGastos.dia,
            metaGastos.telefone,
            metaGastos.categoria,
            metaGastos.tipo,
          ],
          set: {
            volume: l.volume,
            custoMicro: l.custoMicro,
            moeda,
            atualizadoEm: agora,
          },
        });
    await anotar(db, { em: agora.toISOString(), moeda });
    return { linhas: soma.size, moeda };
  } catch (e) {
    const erro = (e instanceof Error ? e.message : "erro").slice(0, 300);
    await anotar(db, { ...(await lerSituacaoGastos(db)), erro });
    return { erro };
  }
}

/** Limite de contatos novos por 24 h a partir do "TIER_1K" da Meta (null = sem limite). */
export function limiteDoNivel(
  nivel: string | null | undefined,
): number | null | undefined {
  if (!nivel) return undefined;
  if (/UNLIMITED/i.test(nivel)) return null;
  const m = /(\d+)\s*([KM])?/i.exec(nivel);
  if (!m) return undefined;
  return (
    Number(m[1]) *
    (m[2]?.toUpperCase() === "K"
      ? 1_000
      : m[2]?.toUpperCase() === "M"
        ? 1_000_000
        : 1)
  );
}

/** Dia de hoje (AAAA-MM-DD) no horário de Brasília. */
function hojeBr(agora: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora);
}
const somaDias = (dia: string, n: number) =>
  new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);
const diasNoMes = (dia: string) =>
  new Date(
    Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)), 0),
  ).getUTCDate();

type LinhaGasto = {
  dia: string;
  telefone: string;
  categoria: string;
  tipo: string;
  volume: number;
  custo: number;
};

async function gastosDesde(
  db: Db,
  desde: string,
  telefone?: string,
): Promise<LinhaGasto[]> {
  const linhas = await db
    .select()
    .from(metaGastos)
    .where(
      and(
        gte(metaGastos.dia, desde),
        telefone ? eq(metaGastos.telefone, telefone) : undefined,
      ),
    );
  return linhas.map((l) => ({
    dia: l.dia,
    telefone: l.telefone,
    categoria: l.categoria,
    tipo: l.tipo,
    volume: l.volume,
    custo: l.custoMicro / 1_000_000,
  }));
}

export type ResumoGastos = {
  gastoMes: number;
  gastoHoje: number;
  gastoOntem: number;
  mediaDiaMes: number;
  previsaoMes: number;
  /** Média dos meses fechados que temos (até 3); null = ainda não há mês fechado. */
  mediaMensal: number | null;
  diaMaiorGasto: { dia: string; custo: number } | null;
  pagasMes: number;
  gratisMes: number;
  porCategoria: { categoria: string; volume: number; custo: number }[];
  porDia: { dia: string; custo: number; volume: number }[];
};

/** Junta as linhas de gasto em números prontos para a tela. */
export function resumirGastos(linhas: LinhaGasto[], agora: Date): ResumoGastos {
  const hoje = hojeBr(agora);
  const mes = hoje.slice(0, 7);
  const doMes = linhas.filter((l) => l.dia.startsWith(mes));
  const custo = (ls: LinhaGasto[]) => ls.reduce((s, l) => s + l.custo, 0);
  const diaDoMes = Number(hoje.slice(8, 10));
  const gastoMes = custo(doMes);
  const porDiaMap = new Map<string, { custo: number; volume: number }>();
  for (const l of linhas) {
    const d = porDiaMap.get(l.dia) ?? { custo: 0, volume: 0 };
    d.custo += l.custo;
    d.volume += l.volume;
    porDiaMap.set(l.dia, d);
  }
  const porDia = Array.from({ length: 30 }, (_, i) =>
    somaDias(hoje, i - 29),
  ).map((dia) => ({ dia, ...(porDiaMap.get(dia) ?? { custo: 0, volume: 0 }) }));
  const maior = [...porDiaMap.entries()]
    .filter(([d]) => d.startsWith(mes))
    .sort((a, b) => b[1].custo - a[1].custo)[0];
  const meses = new Map<string, number>();
  for (const l of linhas)
    if (!l.dia.startsWith(mes))
      meses.set(
        l.dia.slice(0, 7),
        (meses.get(l.dia.slice(0, 7)) ?? 0) + l.custo,
      );
  const fechados = [...meses.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 3);
  const cat = new Map<string, { volume: number; custo: number }>();
  for (const l of doMes) {
    const c = cat.get(l.categoria) ?? { volume: 0, custo: 0 };
    c.volume += l.volume;
    c.custo += l.custo;
    cat.set(l.categoria, c);
  }
  return {
    gastoMes,
    gastoHoje: custo(linhas.filter((l) => l.dia === hoje)),
    gastoOntem: custo(linhas.filter((l) => l.dia === somaDias(hoje, -1))),
    mediaDiaMes: gastoMes / diaDoMes,
    previsaoMes: (gastoMes / diaDoMes) * diasNoMes(hoje),
    mediaMensal: fechados.length
      ? fechados.reduce((s, [, v]) => s + v, 0) / fechados.length
      : null,
    diaMaiorGasto:
      maior && maior[1].custo > 0
        ? { dia: maior[0], custo: maior[1].custo }
        : null,
    pagasMes: doMes
      .filter((l) => l.tipo === "REGULAR")
      .reduce((s, l) => s + l.volume, 0),
    gratisMes: doMes
      .filter((l) => l.tipo !== "REGULAR")
      .reduce((s, l) => s + l.volume, 0),
    porCategoria: [...cat.entries()]
      .map(([categoria, v]) => ({ categoria, ...v }))
      .sort((a, b) => b.custo - a.custo || b.volume - a.volume),
    porDia,
  };
}

/** Quantos contatos diferentes receberam modelo do cliente nas últimas 24 h (conta no limite da Meta). */
async function chamadosEm24h(db: Db, clinicaId: string, agora: Date) {
  const [r] = await db
    .select({ n: sql<number>`count(distinct ${mensagens.conversaId})::int` })
    .from(mensagens)
    .where(
      and(
        eq(mensagens.clinicaId, clinicaId),
        isNotNull(mensagens.modelo),
        gte(mensagens.criadaEm, new Date(agora.getTime() - 86_400_000)),
      ),
    );
  return r?.n ?? 0;
}

export type NumerosCliente = {
  conversas: number;
  mediaDia: number;
  recebidas: number;
  enviadas: number;
  pelaIa: number;
  diaMaisMovimento: { dia: string; conversas: number } | null;
  porDia: { dia: string; conversas: number }[];
  meta:
    | null
    | (ResumoGastos & {
        moeda: string;
        atualizadoEm: string | null;
        erro: string | null;
        modelos24h: number;
        limite: number | null | undefined;
        restantes: number | null | undefined;
      });
};

/** Os números da aba WhatsApp de um cliente (últimos 30 dias; gastos só na API oficial). */
export async function numerosDoCliente(
  db: Db,
  clinicaId: string,
  agora = new Date(),
): Promise<NumerosCliente> {
  const hoje = hojeBr(agora);
  const desde = new Date(Date.parse(`${somaDias(hoje, -29)}T03:00:00Z`)); // 00:00 de Brasília, 30 dias atrás
  const linhas = await db
    .select({
      dia: sql<string>`to_char(${mensagens.criadaEm} at time zone ${FUSO}, 'YYYY-MM-DD')`,
      conversas: sql<number>`count(distinct ${mensagens.conversaId})::int`,
      recebidas: sql<number>`count(*) filter (where ${mensagens.direcao} = 'entrada')::int`,
      enviadas: sql<number>`count(*) filter (where ${mensagens.direcao} = 'saida')::int`,
      pelaIa: sql<number>`count(*) filter (where ${mensagens.origem} = 'ia')::int`,
    })
    .from(mensagens)
    .where(
      and(eq(mensagens.clinicaId, clinicaId), gte(mensagens.criadaEm, desde)),
    )
    .groupBy(sql`1`);
  const [tot] = await db
    .select({ n: sql<number>`count(distinct ${mensagens.conversaId})::int` })
    .from(mensagens)
    .where(
      and(eq(mensagens.clinicaId, clinicaId), gte(mensagens.criadaEm, desde)),
    );
  const porDiaMap = new Map(linhas.map((l) => [l.dia, l.conversas]));
  const porDia = Array.from({ length: 30 }, (_, i) =>
    somaDias(hoje, i - 29),
  ).map((dia) => ({ dia, conversas: porDiaMap.get(dia) ?? 0 }));
  const top = [...linhas].sort((a, b) => b.conversas - a.conversas)[0];
  const conversas = tot?.n ?? 0;

  const [w] = await db
    .select()
    .from(clinicaWhatsapp)
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  let meta: NumerosCliente["meta"] = null;
  if (w?.conexao === "meta") {
    const situ = await lerSituacaoGastos(db);
    const tel = digitos(w.metaNumero);
    const gastos = tel
      ? await gastosDesde(db, somaDias(hoje, -DIAS_COPIADOS))
      : [];
    const resumo = resumirGastos(
      gastos.filter((l) => l.telefone === tel),
      agora,
    );
    const modelos24h = await chamadosEm24h(db, clinicaId, agora);
    const limite = limiteDoNivel(w.metaLimite);
    meta = {
      ...resumo,
      moeda: situ.moeda ?? "USD",
      atualizadoEm: situ.em ?? null,
      erro: situ.erro ?? null,
      modelos24h,
      limite,
      restantes:
        typeof limite === "number" ? Math.max(0, limite - modelos24h) : limite,
    };
  }
  return {
    conversas,
    mediaDia: conversas / 30,
    recebidas: linhas.reduce((s, l) => s + l.recebidas, 0),
    enviadas: linhas.reduce((s, l) => s + l.enviadas, 0),
    pelaIa: linhas.reduce((s, l) => s + l.pelaIa, 0),
    diaMaisMovimento:
      top && top.conversas > 0
        ? { dia: top.dia, conversas: top.conversas }
        : null,
    porDia,
    meta,
  };
}

export type ResumoSyn = ResumoGastos & {
  moeda: string;
  atualizadoEm: string | null;
  erro: string | null;
  clientes: {
    clinicaId: string;
    nome: string;
    numero: string | null;
    gastoMes: number;
    pagasMes: number;
    marketing: number;
    utilidade: number;
    qualidade: string | null;
    limite: number | null | undefined;
    restantes: number | null | undefined;
  }[];
  /** Gasto de números que não são de nenhum cliente (ex.: o número de teste). */
  semCliente: number;
};

/** Dashboard → WhatsApp oficial: tudo da conta da SYN na Meta. */
export async function resumoMetaSyn(
  db: Db,
  agora = new Date(),
): Promise<ResumoSyn> {
  const hoje = hojeBr(agora);
  const situ = await lerSituacaoGastos(db);
  const linhas = await gastosDesde(db, somaDias(hoje, -DIAS_COPIADOS));
  const geral = resumirGastos(linhas, agora);
  const mes = hoje.slice(0, 7);
  const lista = await db
    .select({ id: clinicas.id, nome: clinicas.nome, w: clinicaWhatsapp })
    .from(clinicaWhatsapp)
    .innerJoin(clinicas, eq(clinicas.id, clinicaWhatsapp.clinicaId))
    .where(eq(clinicaWhatsapp.conexao, "meta"));
  const telefonesDeCliente = new Set<string>();
  const clientes: ResumoSyn["clientes"] = [];
  for (const c of lista) {
    const tel = digitos(c.w.metaNumero);
    if (tel) telefonesDeCliente.add(tel);
    const doMes = linhas.filter(
      (l) => tel && l.telefone === tel && l.dia.startsWith(mes),
    );
    const custoCat = (cat: string) =>
      doMes
        .filter((l) => l.categoria.startsWith(cat))
        .reduce((s, l) => s + l.custo, 0);
    const limite = limiteDoNivel(c.w.metaLimite);
    const usados = await chamadosEm24h(db, c.id, agora);
    clientes.push({
      clinicaId: c.id,
      nome: c.nome,
      numero: c.w.metaNumero,
      gastoMes: doMes.reduce((s, l) => s + l.custo, 0),
      pagasMes: doMes
        .filter((l) => l.tipo === "REGULAR")
        .reduce((s, l) => s + l.volume, 0),
      marketing: custoCat("MARKETING"),
      utilidade: custoCat("UTILITY"),
      qualidade: c.w.metaQualidade,
      limite,
      restantes:
        typeof limite === "number" ? Math.max(0, limite - usados) : limite,
    });
  }
  clientes.sort(
    (a, b) => b.gastoMes - a.gastoMes || a.nome.localeCompare(b.nome),
  );
  return {
    ...geral,
    moeda: situ.moeda ?? "USD",
    atualizadoEm: situ.em ?? null,
    erro: situ.erro ?? null,
    clientes,
    semCliente: linhas
      .filter(
        (l) => l.dia.startsWith(mes) && !telefonesDeCliente.has(l.telefone),
      )
      .reduce((s, l) => s + l.custo, 0),
  };
}
