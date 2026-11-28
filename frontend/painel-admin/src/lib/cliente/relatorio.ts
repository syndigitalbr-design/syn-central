import { and, asc, count, eq, gte, inArray, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaRegras, contatos, conversas, eventos, followupsIa, mensagens, type Horarios } from "@/db/schema";
import { diaParaData, somarDias } from "@/lib/agenda-datas";
import { dentroDoHorario } from "@/lib/ia-atendente";
import type { PeriodoCliente } from "./dados";
import { MINUTOS_POR_RESPOSTA } from "./recursos";

/** Com menos que isso, não dá para comparar tempos (um caso só não diz nada). */
export const MINIMO_TEMPOS = 3;
const FUSO_MS = 3 * 3600_000; // Brasília, UTC−3

type Tempo = { mediana: number | null; n: number };
const mediana = (xs: number[]): Tempo => {
  if (!xs.length) return { mediana: null, n: 0 };
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return { mediana: o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2, n: o.length };
};

type Msg = { conversaId: string; origem: "paciente" | "ia" | "humano"; em: Date };

/**
 * Tempos de resposta tirados da ORDEM das mensagens (mensagens ordenadas por conversa e hora): da 1ª
 * mensagem do contato que estava sem resposta até a próxima resposta, separando quem respondeu.
 */
function temposDeResposta(msgs: Msg[]) {
  const ia: number[] = [];
  const equipe: number[] = [];
  let esperando: { conversa: string; desde: number } | null = null;
  for (const m of msgs) {
    if (esperando && esperando.conversa !== m.conversaId) esperando = null;
    if (m.origem === "paciente") {
      if (!esperando) esperando = { conversa: m.conversaId, desde: m.em.getTime() };
    } else {
      if (esperando) (m.origem === "ia" ? ia : equipe).push((m.em.getTime() - esperando.desde) / 1000);
      esperando = null;
    }
  }
  return { ia, equipe };
}

/**
 * RELATÓRIO COMPLETO DO CLIENTE (28/11/2026, pedido do Matheus: "o cliente saber de TUDO que a IA
 * fez", com dados verdadeiros). Tudo é contado das mensagens gravadas no período [de, até]:
 *  - tempos (IA e equipe, do mesmo jeito): da 1ª mensagem do contato que estava sem resposta até a
 *    resposta seguinte (a da IA inclui a espera configurada).
 *    Só compara quando há pelo menos MINIMO_TEMPOS casos de cada lado.
 *  - "fora do horário": respostas da IA fora do horário cadastrado; sem horário cadastrado, conta
 *    noite (18h–8h) e fim de semana.
 */
export async function relatorioCompleto(db: Db, clinicaId: string, p: PeriodoCliente) {
  const de = diaParaData(p.de)!;
  const ate = diaParaData(somarDias(p.ate, 1))!;
  const duracao = ate.getTime() - de.getTime();
  const antesDe = new Date(de.getTime() - duracao);

  const [todas, [{ novos }], regras, fups, [{ agendamentos }]] = await Promise.all([
    // o período e o anterior do mesmo tamanho (para comparar a velocidade)
    db
      .select({ conversaId: mensagens.conversaId, origem: mensagens.origem, em: mensagens.criadaEm })
      .from(mensagens)
      .where(and(eq(mensagens.clinicaId, clinicaId), gte(mensagens.criadaEm, antesDe), lt(mensagens.criadaEm, ate)))
      .orderBy(asc(mensagens.conversaId), asc(mensagens.criadaEm)),
    db.select({ novos: count() }).from(contatos).where(and(eq(contatos.clinicaId, clinicaId), gte(contatos.criadoEm, de), lt(contatos.criadoEm, ate))),
    db.select({ horarios: clinicaRegras.horarios }).from(clinicaRegras).where(eq(clinicaRegras.clinicaId, clinicaId)),
    db
      .select({ conversaId: followupsIa.conversaId, em: followupsIa.criadoEm })
      .from(followupsIa)
      .where(and(eq(followupsIa.clinicaId, clinicaId), eq(followupsIa.status, "enviado"), gte(followupsIa.criadoEm, de), lt(followupsIa.criadoEm, ate))),
    db.select({ agendamentos: count() }).from(eventos).where(and(eq(eventos.clinicaId, clinicaId), eq(eventos.tipo, "agendamento"), gte(eventos.criadoEm, de), lt(eventos.criadoEm, ate))),
  ]);

  const msgs = todas.filter((m) => m.em >= de);
  const tempos = temposDeResposta(msgs);
  const tIaAntes = temposDeResposta(todas.filter((m) => m.em < de)).ia;
  const horarios: Partial<Horarios> = regras[0]?.horarios ?? {};
  const temHorario = Object.values(horarios).some((f) => (f ?? []).length > 0);
  const foraPadrao = (d: Date) => {
    const l = new Date(d.getTime() - FUSO_MS);
    const dia = l.getUTCDay();
    const h = l.getUTCHours();
    return dia === 0 || dia === 6 || h < 8 || h >= 18;
  };

  // por conversa: quem falou, tempos da equipe e quando cada um apareceu
  const porHora = Array<number>(24).fill(0);
  const porSemana = Array<number>(7).fill(0);
  const conversasNoPeriodo = new Set<string>();
  const comIa = new Set<string>();
  const comEquipe = new Set<string>();
  let recebidas = 0;
  let daIa = 0;
  let daEquipe = 0;
  let foraDoHorario = 0;
  for (const m of msgs) {
    conversasNoPeriodo.add(m.conversaId);
    if (m.origem === "paciente") {
      recebidas++;
      const l = new Date(m.em.getTime() - FUSO_MS);
      porHora[l.getUTCHours()]++;
      porSemana[l.getUTCDay()]++;
    } else {
      if (m.origem === "ia") {
        daIa++;
        comIa.add(m.conversaId);
        if (temHorario ? !dentroDoHorario(horarios, m.em) : foraPadrao(m.em)) foraDoHorario++;
      } else {
        daEquipe++;
        comEquipe.add(m.conversaId);
      }
    }
  }

  // follow-ups: o contato respondeu depois?
  let responderam = 0;
  for (const f of fups) {
    if (msgs.some((m) => m.conversaId === f.conversaId && m.origem === "paciente" && m.em > f.em)) responderam++;
  }

  // conversas resolvidas só pela IA (encerradas no período, sem ninguém da equipe)
  const encerradas = conversasNoPeriodo.size
    ? await db
        .select({ id: conversas.id })
        .from(conversas)
        .where(and(eq(conversas.clinicaId, clinicaId), inArray(conversas.id, [...conversasNoPeriodo]), eq(conversas.status, "encerrada")))
    : [];
  const soIa = [...comIa].filter((id) => !comEquipe.has(id)).length;

  const ia = mediana(tempos.ia);
  const iaAntes = mediana(tIaAntes);
  const equipe = mediana(tempos.equipe);
  const comparaEquipe = ia.n >= MINIMO_TEMPOS && equipe.n >= MINIMO_TEMPOS && ia.mediana! > 0 ? equipe.mediana! / ia.mediana! : null;
  const comparaAntes = ia.n >= MINIMO_TEMPOS && iaAntes.n >= MINIMO_TEMPOS && iaAntes.mediana! > 0 ? Math.round(((iaAntes.mediana! - ia.mediana!) / iaAntes.mediana!) * 100) : null;

  return {
    recebidas,
    daIa,
    daEquipe,
    contatosNovos: Number(novos),
    conversas: conversasNoPeriodo.size,
    conversasComEquipe: comEquipe.size,
    soIa,
    encerradas: encerradas.length,
    foraDoHorario,
    temHorario,
    agendamentos: Number(agendamentos),
    followups: { enviados: fups.length, responderam },
    horasEconomizadas: Math.round(((daIa * MINUTOS_POR_RESPOSTA) / 60) * 10) / 10,
    tempoIa: ia,
    tempoEquipe: equipe,
    /** Quantas vezes a IA é mais rápida que a equipe (null = poucos casos para comparar). */
    vezesMaisRapida: comparaEquipe,
    /** % mais rápida (positivo) ou mais lenta (negativo) que no período anterior do mesmo tamanho. */
    variacaoTempoIa: comparaAntes,
    porHora,
    porSemana,
  };
}
