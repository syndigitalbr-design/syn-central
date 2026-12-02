import { and, count, countDistinct, eq, gte, inArray, isNull, lt, sum } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, conversas, eventos, followupsIa, mensagens, respostasIa } from "@/db/schema";
import { MINUTOS_POR_RESPOSTA } from "./cliente/recursos";

/**
 * RESULTADOS DOS CLIENTES (02/12/2026, Dashboard → Resultados): o atendimento de cada cliente no
 * período, para os sócios terem visão de tudo: mensagens que chegaram, respostas da IA, contatos
 * atendidos, horas economizadas (estimativa), pedidos de pessoa, horários combinados, follow-ups e
 * o custo da IA.
 */
export type LinhaResultado = {
  id: string;
  nome: string;
  status: string;
  recebidas: number;
  respostasIa: number;
  contatos: number;
  semHumano: number;
  pediuPessoa: number;
  agendados: number;
  followups: number;
  horas: number;
  custoUsdMicro: number;
};

export async function resultadosDosClientes(db: Db, de: Date, ate: Date): Promise<LinhaResultado[]> {
  const noPeriodo = (col: typeof mensagens.criadaEm) => and(gte(col, de), lt(col, ate));
  const [lista, rec, ia, cont, semHumano, ev, fu, custo] = await Promise.all([
    db.select({ id: clinicas.id, nome: clinicas.nome, status: clinicas.status }).from(clinicas).where(isNull(clinicas.excluidaEm)),
    db.select({ c: mensagens.clinicaId, n: count() }).from(mensagens).where(and(eq(mensagens.origem, "paciente"), noPeriodo(mensagens.criadaEm))).groupBy(mensagens.clinicaId),
    db.select({ c: mensagens.clinicaId, n: count() }).from(mensagens).where(and(eq(mensagens.origem, "ia"), noPeriodo(mensagens.criadaEm))).groupBy(mensagens.clinicaId),
    db
      .select({ c: mensagens.clinicaId, n: countDistinct(mensagens.conversaId) })
      .from(mensagens)
      .where(and(eq(mensagens.origem, "ia"), noPeriodo(mensagens.criadaEm)))
      .groupBy(mensagens.clinicaId),
    db
      .select({ c: conversas.clinicaId, n: count() })
      .from(conversas)
      .where(and(gte(conversas.iniciadaEm, de), lt(conversas.iniciadaEm, ate), eq(conversas.transferida, false)))
      .groupBy(conversas.clinicaId),
    db
      .select({ c: eventos.clinicaId, tipo: eventos.tipo, n: count() })
      .from(eventos)
      .where(and(inArray(eventos.tipo, ["transferencia", "agendamento"]), gte(eventos.criadoEm, de), lt(eventos.criadoEm, ate)))
      .groupBy(eventos.clinicaId, eventos.tipo),
    db
      .select({ c: followupsIa.clinicaId, n: count() })
      .from(followupsIa)
      .where(and(eq(followupsIa.status, "enviado"), gte(followupsIa.criadoEm, de), lt(followupsIa.criadoEm, ate)))
      .groupBy(followupsIa.clinicaId),
    db
      .select({ c: respostasIa.clinicaId, n: sum(respostasIa.custoMicrodolares) })
      .from(respostasIa)
      .where(and(gte(respostasIa.criadoEm, de), lt(respostasIa.criadoEm, ate)))
      .groupBy(respostasIa.clinicaId),
  ]);
  const mapa = (l: { c: string | null; n: unknown }[]) => new Map(l.map((x) => [x.c, Number(x.n ?? 0)]));
  const [mRec, mIa, mCont, mSem, mFu, mCusto] = [rec, ia, cont, semHumano, fu, custo].map(mapa);
  const tipoDe = (c: string, t: string) => Number(ev.find((e) => e.c === c && e.tipo === t)?.n ?? 0);
  return lista
    .map((c) => {
      const respostas = mIa.get(c.id) ?? 0;
      return {
        id: c.id,
        nome: c.nome,
        status: c.status,
        recebidas: mRec.get(c.id) ?? 0,
        respostasIa: respostas,
        contatos: mCont.get(c.id) ?? 0,
        semHumano: Math.min(mSem.get(c.id) ?? 0, mCont.get(c.id) ?? 0),
        pediuPessoa: tipoDe(c.id, "transferencia"),
        agendados: tipoDe(c.id, "agendamento"),
        followups: mFu.get(c.id) ?? 0,
        horas: Math.round(((respostas * MINUTOS_POR_RESPOSTA) / 60) * 10) / 10,
        custoUsdMicro: mCusto.get(c.id) ?? 0,
      };
    })
    .sort((a, b) => b.recebidas - a.recebidas || a.nome.localeCompare(b.nome, "pt-BR"));
}
