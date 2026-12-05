import { and, asc, desc, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaRegras, contatos, conversas, eventos, followupsIa, mensagens, type Horarios } from "@/db/schema";
import { diaParaData, somarDias } from "@/lib/agenda-datas";
import { dentroDoHorario } from "@/lib/ia-atendente";
import type { PeriodoCliente } from "./dados";
import { MINUTOS_POR_RESPOSTA } from "./recursos";
import { comecoVisivel, desdeConexao } from "./conexao";
import { DIAS_ANTIGA, MINIMO_NO_PERIODO } from "./painel";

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
  const desde = await desdeConexao(db, clinicaId);
  // só o WhatsApp atual (04/12/2026): o que veio antes da conexão não entra (nem no período anterior)
  const de = comecoVisivel(diaParaData(p.de)!, desde);
  const ate = diaParaData(somarDias(p.ate, 1))!;
  const duracao = ate.getTime() - diaParaData(p.de)!.getTime();
  const antesDe = comecoVisivel(new Date(de.getTime() - duracao), desde);
  const teveMensagem = sql`exists (select 1 from conversas c where c.contato_id = "contatos"."id")`;

  const [todas, novosLista, regras, fups, agenda] = await Promise.all([
    // o período e o anterior do mesmo tamanho (para comparar a velocidade)
    db
      .select({ conversaId: mensagens.conversaId, origem: mensagens.origem, em: mensagens.criadaEm })
      .from(mensagens)
      .where(and(eq(mensagens.clinicaId, clinicaId), gte(mensagens.criadaEm, antesDe), lt(mensagens.criadaEm, ate)))
      .orderBy(asc(mensagens.conversaId), asc(mensagens.criadaEm)),
    db.select({ id: contatos.id, em: contatos.criadoEm }).from(contatos).where(and(eq(contatos.clinicaId, clinicaId), gte(contatos.criadoEm, antesDe), lt(contatos.criadoEm, ate), teveMensagem)),
    db.select({ horarios: clinicaRegras.horarios }).from(clinicaRegras).where(eq(clinicaRegras.clinicaId, clinicaId)),
    db
      .select({ conversaId: followupsIa.conversaId, em: followupsIa.criadoEm })
      .from(followupsIa)
      .where(and(eq(followupsIa.clinicaId, clinicaId), eq(followupsIa.status, "enviado"), gte(followupsIa.criadoEm, de), lt(followupsIa.criadoEm, ate))),
    db.select({ em: eventos.criadoEm }).from(eventos).where(and(eq(eventos.clinicaId, clinicaId), eq(eventos.tipo, "agendamento"), gte(eventos.criadoEm, antesDe), lt(eventos.criadoEm, ate))),
  ]);
  const chamouEquipe = await perguntasQueFoiParaEquipe(db, clinicaId, de, ate);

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
  /** mapa[dia da semana][hora] = mensagens recebidas. */
  const mapa = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  let recebidasFora = 0;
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
      mapa[l.getUTCDay()][l.getUTCHours()]++;
      if (temHorario ? !dentroDoHorario(horarios, m.em) : foraPadrao(m.em)) recebidasFora++;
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

  // o período anterior, do mesmo tamanho (para as setas de variação)
  const antes = todas.filter((m) => m.em < de);
  const conversasAntes = new Set(antes.map((m) => m.conversaId));
  const iaAntesSet = new Set(antes.filter((m) => m.origem === "ia").map((m) => m.conversaId));
  const equipeAntes = new Set(antes.filter((m) => m.origem === "humano").map((m) => m.conversaId));

  // pessoas: quem falou no período, e quantas já eram contato antes dele
  const donos = conversasNoPeriodo.size
    ? await db.select({ id: conversas.id, contatoId: conversas.contatoId, criadoEm: contatos.criadoEm }).from(conversas).innerJoin(contatos, eq(contatos.id, conversas.contatoId)).where(and(eq(conversas.clinicaId, clinicaId), inArray(conversas.id, [...conversasNoPeriodo])))
    : [];
  const pessoas = new Map(donos.map((d) => [d.contatoId, d.criadoEm]));
  const recorrentes = [...pessoas.values()].filter((d) => d < de).length;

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
    contatosNovos: novosLista.filter((n) => n.em >= de).length,
    pessoas: pessoas.size,
    recorrentes,
    recebidasFora,
    /** % das respostas da IA que saíram em até 1 minuto (null = nenhuma). */
    ateUmMinuto: tempos.ia.length ? Math.round((tempos.ia.filter((s) => s <= 60).length / tempos.ia.length) * 100) : null,
    anterior: {
      recebidas: antes.filter((m) => m.origem === "paciente").length,
      daIa: antes.filter((m) => m.origem === "ia").length,
      conversas: conversasAntes.size,
      contatosNovos: novosLista.filter((n) => n.em < de).length,
      soIa: [...iaAntesSet].filter((id) => !equipeAntes.has(id)).length,
      agendamentos: agenda.filter((a) => a.em < de).length,
    },
    conversas: conversasNoPeriodo.size,
    conversasComEquipe: comEquipe.size,
    soIa,
    encerradas: encerradas.length,
    foraDoHorario,
    temHorario,
    agendamentos: agenda.filter((a) => a.em >= de).length,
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
    mapa,
    /** Conversas em que a IA chamou a equipe e a pergunta que ela não soube responder (04/12/2026). */
    chamouEquipe,
  };
}

/** Em quais conversas a IA chamou a equipe no período, com a última mensagem do cliente antes disso. */
async function perguntasQueFoiParaEquipe(db: Db, clinicaId: string, de: Date, ate: Date) {
  const evs = await db
    .select({ conversaId: eventos.conversaId, em: eventos.criadoEm })
    .from(eventos)
    .where(and(eq(eventos.clinicaId, clinicaId), eq(eventos.tipo, "transferencia"), sql`${eventos.dados}->>'origem' = 'ia'`, gte(eventos.criadoEm, de), lt(eventos.criadoEm, ate)))
    .orderBy(desc(eventos.criadoEm));
  const conversasIds = [...new Set(evs.map((e) => e.conversaId).filter((x): x is string => !!x))];
  const perguntas: { texto: string; contatoId: string; nome: string | null; telefone: string; em: Date }[] = [];
  for (const id of conversasIds.slice(0, 10)) {
    const ev = evs.find((e) => e.conversaId === id)!;
    const [m] = await db
      .select({ texto: mensagens.texto, em: mensagens.criadaEm, contatoId: contatos.id, nome: contatos.nome, telefone: contatos.telefone })
      .from(mensagens)
      .innerJoin(conversas, eq(conversas.id, mensagens.conversaId))
      .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
      .where(and(eq(mensagens.conversaId, id), eq(mensagens.origem, "paciente"), lte(mensagens.criadaEm, ev.em)))
      .orderBy(desc(mensagens.criadaEm))
      .limit(1);
    if (m?.texto?.trim()) perguntas.push({ ...m, texto: m.texto.trim() });
  }
  return { conversas: conversasIds.length, perguntas };
}
export type Relatorio = Awaited<ReturnType<typeof relatorioCompleto>>;

/** Variação em % contra o período anterior; só com 20 ou mais no período e 5 no anterior (pouco dado engana). */
export const variacao = (agora: number, antes: number) => (agora >= MINIMO_NO_PERIODO && antes >= 5 ? Math.round(((agora - antes) / antes) * 100) : null);

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/**
 * O que vale a pena fazer (plano ELITE): frases tiradas só dos números do período, cada uma com a sua
 * condição. Sem dado suficiente, a frase não aparece.
 */
export function destaquesDoRelatorio(r: Relatorio): string[] {
  const l: string[] = [];
  if (r.recebidas >= 20) {
    const faixas = r.mapa.flatMap((horas, dia) => horas.map((n, h) => ({ dia, h, n: n + (horas[h + 1] ?? 0) })));
    const pico = faixas.sort((a, b) => b.n - a.n)[0];
    const parte = Math.round((pico.n / r.recebidas) * 100);
    if (pico.n >= 5) l.push(`O maior movimento é ${DIAS[pico.dia]} das ${pico.h}h às ${pico.h + 2}h: ${parte}% de todas as mensagens. Vale ter alguém da equipe por perto.`);
    const fora = Math.round((r.recebidasFora / r.recebidas) * 100);
    if (fora >= 15) l.push(`${fora}% das mensagens chegam ${r.temHorario ? "fora do seu horário" : "à noite ou no fim de semana"}. ${r.foraDoHorario ? `A IA respondeu ${r.foraDoHorario} vezes nesses momentos.` : "Ligue “Responder fora do horário” para não perder esses clientes."}`);
  }
  if (r.followups.enviados >= 5) {
    l.push(`De cada 10 follow-ups, ${Math.round((r.followups.responderam / r.followups.enviados) * 10)} trouxeram o cliente de volta para a conversa.`);
  }
  if (r.pessoas >= 10 && r.recorrentes > 0) l.push(`${Math.round((r.recorrentes / r.pessoas) * 100)}% das pessoas já eram contatos seus; o resto chegou pela primeira vez.`);
  // 04/12/2026: a frase "mais da metade precisou da equipe" virou o bloco "a IA chamou a equipe", com as perguntas
  return l;
}

/**
 * Quem está esperando resposta AGORA há mais de `minutos` (30): a última mensagem é do contato. Parada há
 * mais de 7 dias vai para "Antigas" (04/12/2026), e o que veio antes do WhatsApp atual não aparece.
 */
export async function esperandoResposta(db: Db, clinicaId: string, agora = new Date(), minutos = 30) {
  const desde = await desdeConexao(db, clinicaId);
  const linhas = await db
    .select({
      contatoId: contatos.id,
      nome: contatos.nome,
      telefone: contatos.telefone,
      em: sql<Date>`(select m.criada_em from mensagens m where m.conversa_id = "conversas"."id" order by m.criada_em desc limit 1)`.mapWith((v) => new Date(v)),
      origem: sql<string>`(select m.origem from mensagens m where m.conversa_id = "conversas"."id" order by m.criada_em desc limit 1)`,
    })
    .from(conversas)
    .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
    .where(and(eq(conversas.clinicaId, clinicaId), eq(conversas.status, "aberta"), sql`${contatos.telefone} not like '%@g.us'`));
  return linhas
    .filter((l) => l.origem === "paciente" && (!desde || l.em >= desde) && agora.getTime() - l.em.getTime() >= minutos * 60_000 && agora.getTime() - l.em.getTime() <= DIAS_ANTIGA * 86_400_000)
    .sort((a, b) => a.em.getTime() - b.em.getTime());
}
