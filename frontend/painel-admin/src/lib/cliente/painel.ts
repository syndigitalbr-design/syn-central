import { and, count, desc, eq, gte, inArray, isNotNull, lt, or, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicaRegras, clinicas, clinicaWhatsapp, contatos, conversas, mensagens, respostasIa, type Horarios } from "@/db/schema";
import { dataParaDia, diaParaData, somarDias } from "@/lib/agenda-datas";
import { comecoVisivel, desdeConexao } from "./conexao";

/**
 * DADOS DAS TELAS DO PAINEL DO CLIENTE (layout "SYN", 25/11/2026). Todas recebem o `clinicaId` da
 * SESSÃO do cliente. Só leem; o controle fica no admin (menos horário e "responder fora do
 * horário", que o próprio cliente ajusta em Configurações).
 */
/** Mínimo no período anterior para mostrar a variação (com pouco dado, "↓100%" só assusta). */
export const MINIMO_PARA_COMPARAR = 5;
/** A variação (▲/▼ %) só aparece com pelo menos 20 itens no período (04/12/2026). */
export const MINIMO_NO_PERIODO = 20;
const variacao = (agora: number, antes: number) => (agora < MINIMO_NO_PERIODO || antes < MINIMO_PARA_COMPARAR ? null : Math.round(((agora - antes) / antes) * 100));

/** Uma série por dia (dias de Brasília) a partir de linhas { dia, n }. */
function porDia(linhas: { dia: string; n: number }[], de: string, ate: string) {
  const out: { dia: string; n: number }[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) out.push({ dia: d, n: Number(linhas.find((l) => l.dia === d)?.n ?? 0) });
  return out;
}
const diaSql = (col: unknown) => sql<string>`to_char(${col} at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')`;

/** Início: os 4 números do topo (com a variação e a linha de cada um nos últimos 7 dias). */
export async function numerosInicio(db: Db, clinicaId: string, agora = new Date()) {
  const hoje = dataParaDia(agora);
  const de7 = somarDias(hoje, -6);
  // só o WhatsApp atual (04/12/2026): antes da conexão não conta
  const desde = await desdeConexao(db, clinicaId);
  const ini7 = comecoVisivel(diaParaData(de7)!, desde);
  const ini14 = comecoVisivel(diaParaData(somarDias(hoje, -13))!, desde);
  const fim = diaParaData(somarDias(hoje, 1))!;
  const [msgs, novos, respostas] = await Promise.all([
    db
      .select({ dia: diaSql(mensagens.criadaEm), n: count() })
      .from(mensagens)
      .where(and(eq(mensagens.clinicaId, clinicaId), eq(mensagens.origem, "paciente"), gte(mensagens.criadaEm, ini14), lt(mensagens.criadaEm, fim)))
      .groupBy(sql`1`),
    db
      .select({ dia: diaSql(contatos.criadoEm), n: count() })
      .from(contatos)
      .where(and(eq(contatos.clinicaId, clinicaId), gte(contatos.criadoEm, ini14), lt(contatos.criadoEm, fim)))
      .groupBy(sql`1`),
    // tempo de resposta da IA: da mensagem do contato até a resposta enviada
    db
      .select({
        dia: diaSql(respostasIa.criadoEm),
        respondidas: count(),
        segundos: sql<number>`avg(extract(epoch from (r.criada_em - m.criada_em)))`.mapWith(Number),
      })
      .from(respostasIa)
      .innerJoin(sql`mensagens m`, sql`m.id = ${respostasIa.mensagemId}`)
      .innerJoin(sql`mensagens r`, sql`r.id = ${respostasIa.respostaMensagemId}`)
      .where(and(eq(respostasIa.clinicaId, clinicaId), eq(respostasIa.status, "respondida"), gte(respostasIa.criadoEm, ini7), lt(respostasIa.criadoEm, fim)))
      .groupBy(sql`1`),
  ]);
  const ontem = somarDias(hoje, -1);
  const doDia = (l: { dia: string; n: number }[], d: string) => Number(l.find((x) => x.dia === d)?.n ?? 0);
  const soma = (l: { dia: string; n: number }[], de: string, ate: string) => l.filter((x) => x.dia >= de && x.dia <= ate).reduce((t, x) => t + Number(x.n), 0);
  const novos7 = soma(novos, de7, hoje);
  const novosAntes = soma(novos, somarDias(hoje, -13), somarDias(hoje, -7));
  const totalResp = respostas.reduce((t, r) => t + Number(r.respondidas), 0);
  const tempoMedio = totalResp ? respostas.reduce((t, r) => t + r.segundos * Number(r.respondidas), 0) / totalResp : null;
  const recebidas7 = soma(msgs, de7, hoje);
  // respostas agrupadas (várias mensagens numa resposta só) também contam como atendidas
  const [{ atendidas }] = await db
    .select({ atendidas: count() })
    .from(respostasIa)
    .where(and(eq(respostasIa.clinicaId, clinicaId), inArray(respostasIa.status, ["respondida", "agrupada"]), gte(respostasIa.criadoEm, ini7), lt(respostasIa.criadoEm, fim)));
  const taxaResposta = recebidas7 ? Math.min(100, Math.round((Number(atendidas) / recebidas7) * 100)) : null;
  return {
    mensagensHoje: { valor: doDia(msgs, hoje), ontem: doDia(msgs, ontem), variacao: variacao(doDia(msgs, hoje), doDia(msgs, ontem)), serie: porDia(msgs, de7, hoje).map((x) => x.n) },
    contatosNovos: { valor: novos7, variacao: variacao(novos7, novosAntes), serie: porDia(novos, de7, hoje).map((x) => x.n) },
    tempoResposta: { segundos: tempoMedio, serie: porDia(respostas.map((r) => ({ dia: r.dia, n: r.segundos })), de7, hoje).map((x) => x.n) },
    taxaResposta: { valor: taxaResposta, serie: porDia(msgs, de7, hoje).map((x) => x.n) },
  };
}

/** Atendimentos por dia: conversas em que o contato escreveu naquele dia. */
export async function atendimentosPorDia(db: Db, clinicaId: string, dias: 7 | 30, agora = new Date()) {
  const hoje = dataParaDia(agora);
  const de = somarDias(hoje, -(dias - 1));
  const desde = await desdeConexao(db, clinicaId);
  const linhas = await db
    .select({ dia: diaSql(mensagens.criadaEm), n: sql<number>`count(distinct ${mensagens.conversaId})`.mapWith(Number) })
    .from(mensagens)
    .where(and(eq(mensagens.clinicaId, clinicaId), eq(mensagens.origem, "paciente"), gte(mensagens.criadaEm, comecoVisivel(diaParaData(de)!, desde)), lt(mensagens.criadaEm, diaParaData(somarDias(hoje, 1))!)))
    .groupBy(sql`1`);
  return porDia(linhas, de, hoje);
}

/** Canais (hoje só o WhatsApp está ligado; o Instagram entra quando for integrado). */
export async function canaisCliente(db: Db, clinicaId: string) {
  const [{ n }] = await db.select({ n: count() }).from(mensagens).where(and(eq(mensagens.clinicaId, clinicaId), eq(mensagens.origem, "paciente")));
  return [
    { canal: "WhatsApp", pct: Number(n) ? 100 : 0, ligado: true },
    { canal: "Instagram", pct: 0, ligado: false },
  ];
}

export type StatusConversa = "nova" | "em_atendimento" | "ia" | "resolvida";
export const NOMES_STATUS: Record<StatusConversa, string> = { nova: "Novo", em_atendimento: "Com a equipe", ia: "Com a IA", resolvida: "Resolvido" };
/** Parada há mais que isso (sem resolver): sai de "Esperando" e vai para "Antigas" (04/12/2026). */
export const DIAS_ANTIGA = 7;

/**
 * Conversas (uma linha por contato): a última mensagem, quantas o contato mandou sem resposta
 * ("não lidas") e a situação: Resolvido (conversa encerrada), Em atendimento (alguém da equipe
 * assumiu), Novo (contato de hoje) ou Com a IA.
 *
 * 22/12/2026: o banco devolve só o resumo de cada conversa (antes vinha o texto de todas as mensagens de
 * todas as conversas, a cada atualização) e as fotos são lidas à parte (`fotosDosContatos`).
 */
export async function conversasPainel(db: Db, clinicaId: string, filtro: "todas" | "nao_lidas" | "resolvidas", busca = "", agora = new Date()) {
  const desde = await desdeConexao(db, clinicaId);
  const linhas = await db
    .select({
      id: contatos.id,
      nome: contatos.nome,
      telefone: contatos.telefone,
      criadoEm: contatos.criadoEm,
      conversaId: sql<string | null>`(select c.id from conversas c where c.contato_id = "contatos"."id" order by c.iniciada_em desc limit 1)`,
      // 10/12/2026: os grupos que a SYN criou para a empresa entram junto, com o nome do grupo
      grupoSyn: sql<string | null>`(select r.nome from recursos_controle r where r.id = "contatos"."recurso_id")`,
    })
    .from(contatos)
    .where(
      or(
        eq(contatos.clinicaId, clinicaId),
        sql`${contatos.recursoId} in (select r.id from recursos_controle r where r.tipo = 'grupo_whatsapp' and r.excluido_em is null and r.config->>'clinicaId' = ${clinicaId})`,
      ),
    );
  const ids = linhas.map((l) => l.conversaId).filter((x): x is string => !!x);
  if (!ids.length) return { lista: [], totais: { todas: 0, nao_lidas: 0, resolvidas: 0 } };
  // "só o WhatsApp atual" vale para os contatos; os grupos da SYN não dependem do WhatsApp da empresa
  const visivel = (t: "r" | "n" | "s") => (desde ? sql`and (${sql.raw(t)}.criada_em >= ${desde.toISOString()}::timestamptz or ${sql.raw(t)}.recurso_id is not null)` : sql``);
  const [cvs, ultimas] = await Promise.all([
    db.select().from(conversas).where(inArray(conversas.id, ids)),
    db
      .selectDistinctOn([mensagens.conversaId], {
        conversaId: mensagens.conversaId,
        texto: sql<string>`left(${mensagens.texto}, 200)`,
        origem: mensagens.origem,
        criadaEm: mensagens.criadaEm,
        // quem respondeu por último (IA ou equipe)
        resposta: sql<"ia" | "humano" | null>`(select r.origem from mensagens r where r.conversa_id = "mensagens"."conversa_id" and r.origem <> 'paciente' ${visivel("r")} order by r.criada_em desc limit 1)`,
        // quantas o contato mandou depois da última que saiu
        naoLidas: sql<number>`(select count(*) from mensagens n where n.conversa_id = "mensagens"."conversa_id" and n.direcao = 'entrada' ${visivel("n")} and n.criada_em > coalesce((select max(s.criada_em) from mensagens s where s.conversa_id = "mensagens"."conversa_id" and s.direcao <> 'entrada' ${visivel("s")}), '-infinity'::timestamptz))`.mapWith(Number),
      })
      .from(mensagens)
      .where(and(inArray(mensagens.conversaId, ids), desde ? or(gte(mensagens.criadaEm, desde), isNotNull(mensagens.recursoId)) : undefined))
      .orderBy(mensagens.conversaId, desc(mensagens.criadaEm)),
  ]);
  const porConversa = new Map(ultimas.map((m) => [m.conversaId, m]));
  const cvPorId = new Map(cvs.map((c) => [c.id, c]));
  const hoje = dataParaDia(agora);
  const tudo = linhas
    .filter((l) => l.conversaId && porConversa.has(l.conversaId))
    .map((l) => {
      const cv = cvPorId.get(l.conversaId!)!;
      const ultima = porConversa.get(l.conversaId!)!;
      // o selo segue quem respondeu por último (04/12/2026): equipe → "Com a equipe"; IA → "Com a IA"
      const pausada = !!cv.iaPausadaAte && cv.iaPausadaAte > agora;
      const status: StatusConversa =
        cv.status === "encerrada"
          ? "resolvida"
          : pausada || ultima.resposta === "humano"
            ? "em_atendimento"
            : ultima.resposta === "ia"
              ? "ia"
              : cv.transferida
                ? "em_atendimento"
                : dataParaDia(l.criadoEm) === hoje
                  ? "nova"
                  : "ia";
      const antiga = status !== "resolvida" && agora.getTime() - ultima.criadaEm.getTime() > DIAS_ANTIGA * 86_400_000;
      return { ...l, conversaId: l.conversaId!, ultimaEm: ultima.criadaEm, ultimoTexto: ultima.texto, ultimaOrigem: ultima.origem, naoLidas: ultima.naoLidas, status, antiga };
    })
    .sort((a, b) => b.ultimaEm.getTime() - a.ultimaEm.getTime());
  const termo = busca.trim().toLowerCase();
  const buscadas = termo ? tudo.filter((c) => (c.nome ?? "").toLowerCase().includes(termo) || c.telefone.includes(termo.replace(/\D/g, "") || "§")) : tudo;
  const totais = { todas: buscadas.length, nao_lidas: buscadas.filter((c) => c.naoLidas > 0 && !c.antiga).length, resolvidas: buscadas.filter((c) => c.status === "resolvida").length };
  const lista = filtro === "nao_lidas" ? buscadas.filter((c) => c.naoLidas > 0 && !c.antiga) : filtro === "resolvidas" ? buscadas.filter((c) => c.status === "resolvida") : buscadas;
  return { lista, totais };
}

/** As fotos só dos contatos que vão aparecer (cada foto é uma imagem inteira guardada no banco). */
export async function fotosDosContatos(db: Db, clinicaId: string, ids: string[]) {
  if (!ids.length) return new Map<string, string | null>();
  const l = await db
    .select({ id: contatos.id, foto: contatos.foto })
    .from(contatos)
    .where(and(inArray(contatos.id, ids), or(eq(contatos.clinicaId, clinicaId), sql`${contatos.recursoId} in (select r.id from recursos_controle r where r.config->>'clinicaId' = ${clinicaId})`)));
  return new Map(l.map((x) => [x.id, x.foto]));
}

/** Atendimentos: cada conversa (período), com quem atendeu e quantas mensagens. */
export async function atendimentosPainel(db: Db, clinicaId: string, dias = 30, agora = new Date()) {
  const desde = diaParaData(somarDias(dataParaDia(agora), -(dias - 1)))!;
  const linhas = await db
    .select({
      id: conversas.id,
      contatoId: conversas.contatoId,
      nome: contatos.nome,
      telefone: contatos.telefone,
      foto: contatos.foto,
      status: conversas.status,
      transferida: conversas.transferida,
      iniciadaEm: conversas.iniciadaEm,
      encerradaEm: conversas.encerradaEm,
      recebidas: sql<number>`(select count(*) from mensagens m where m.conversa_id = ${conversas.id} and m.origem = 'paciente')`.mapWith(Number),
      daIa: sql<number>`(select count(*) from mensagens m where m.conversa_id = ${conversas.id} and m.origem = 'ia')`.mapWith(Number),
      daEquipe: sql<number>`(select count(*) from mensagens m where m.conversa_id = ${conversas.id} and m.origem = 'humano')`.mapWith(Number),
    })
    .from(conversas)
    .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
    .where(and(eq(conversas.clinicaId, clinicaId), gte(conversas.iniciadaEm, desde)))
    .orderBy(desc(conversas.iniciadaEm))
    .limit(500);
  return linhas;
}

/** Clientes (os contatos da clínica): desde quando, quantas mensagens e a última conversa. */
export async function clientesPainel(db: Db, clinicaId: string, busca = "") {
  const linhas = await db
    .select({
      id: contatos.id,
      nome: contatos.nome,
      telefone: contatos.telefone,
      foto: contatos.foto,
      criadoEm: contatos.criadoEm,
      mensagens: sql<number>`(select count(*) from mensagens m join conversas c on c.id = m.conversa_id where c.contato_id = "contatos"."id")`.mapWith(Number),
      ultimaEm: sql<Date | null>`(select max(m.criada_em) from mensagens m join conversas c on c.id = m.conversa_id where c.contato_id = "contatos"."id")`.mapWith((v) => (v ? new Date(v) : null)),
    })
    .from(contatos)
    .where(eq(contatos.clinicaId, clinicaId))
    .orderBy(desc(contatos.criadoEm))
    .limit(1000);
  const termo = busca.trim().toLowerCase();
  return termo ? linhas.filter((c) => (c.nome ?? "").toLowerCase().includes(termo) || c.telefone.includes(termo.replace(/\D/g, "") || "§")) : linhas;
}

/**
 * Ficha do contato na tela Conversas (28/11/2026, juntou a antiga tela Clientes): desde quando fala
 * com a empresa, quantas conversas e quantas mensagens de cada lado. null = não é desta clínica.
 */
export async function fichaContato(db: Db, clinicaId: string, contatoId: string) {
  const [c] = await db
    .select({ criadoEm: contatos.criadoEm })
    .from(contatos)
    .where(and(eq(contatos.id, contatoId), eq(contatos.clinicaId, clinicaId)));
  if (!c) return null;
  const linhas = await db
    .select({ origem: mensagens.origem, n: count() })
    .from(mensagens)
    .innerJoin(conversas, eq(conversas.id, mensagens.conversaId))
    .where(and(eq(conversas.contatoId, contatoId), eq(conversas.clinicaId, clinicaId)))
    .groupBy(mensagens.origem);
  const [{ n: atendimentos }] = await db.select({ n: count() }).from(conversas).where(and(eq(conversas.contatoId, contatoId), eq(conversas.clinicaId, clinicaId)));
  const de = (o: string) => linhas.find((l) => l.origem === o)?.n ?? 0;
  return { desde: c.criadoEm, atendimentos, recebidas: de("paciente"), daIa: de("ia"), daEquipe: de("humano") };
}

/** Empresa, plano, IA, horários e o "responder fora do horário" (Configurações e Automações IA). */
export async function configuracaoCliente(db: Db, clinicaId: string) {
  const [l] = await db
    .select({
      nome: clinicas.nome,
      nicho: clinicas.nicho,
      plano: clinicas.plano,
      vencimentoDia: clinicas.vencimentoDia,
      foto: clinicaWhatsapp.foto,
      whatsapp: clinicaWhatsapp.status,
      numero: clinicaWhatsapp.numero,
      /** evolution (QR Code) ou meta (API oficial, 03/12/2026). */
      conexao: clinicaWhatsapp.conexao,
      /** Já tem conversa gravada: já usou um WhatsApp (o número some ao desconectar). */
      jaUsou: sql<boolean>`exists (select 1 from mensagens m where m.clinica_id = "clinicas"."id")`,
      modo: clinicaIa.modoResposta,
      esperaSegundos: clinicaIa.esperaSegundos,
      agendaLigada: clinicaIa.agendaLigada,
      audioLigado: clinicaIa.audioLigado,
      followupLigado: clinicaIa.followupLigado,
      followupHoras: clinicaIa.followupHoras,
      followupMax: clinicaIa.followupMax,
      horarios: clinicaRegras.horarios,
      responderForaHorario: clinicaRegras.responderForaHorario,
    })
    .from(clinicas)
    .leftJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .leftJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id))
    .leftJoin(clinicaRegras, eq(clinicaRegras.clinicaId, clinicas.id))
    .where(eq(clinicas.id, clinicaId));
  return l ?? null;
}

// ── horário de atendimento (o cliente ajusta) ──
export const DIAS: (keyof Horarios)[] = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"];
export const NOMES_DIA: Record<keyof Horarios, string> = { seg: "Seg", ter: "Ter", qua: "Qua", qui: "Qui", sex: "Sex", sab: "Sáb", dom: "Dom" };

/** "Seg a Sex · 08:00 - 18:00" (dias seguidos com o mesmo horário viram um intervalo). */
export function resumoHorarios(h: Partial<Horarios> | null | undefined): { dias: string; horas: string }[] {
  const grupos: { de: keyof Horarios; ate: keyof Horarios; faixa: string }[] = [];
  for (const d of DIAS) {
    const faixas = h?.[d] ?? [];
    if (!faixas.length) continue;
    const faixa = faixas.map(([a, b]) => `${a} - ${b}`).join(", ");
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo.faixa === faixa && DIAS.indexOf(ultimo.ate) === DIAS.indexOf(d) - 1) ultimo.ate = d;
    else grupos.push({ de: d, ate: d, faixa });
  }
  return grupos.map((g) => ({ dias: g.de === g.ate ? NOMES_DIA[g.de] : `${NOMES_DIA[g.de]} a ${NOMES_DIA[g.ate]}`, horas: g.faixa }));
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Salva o horário: um intervalo por dia (vazio = fechado). */
export async function salvarHorarioCliente(db: Db, clinicaId: string, dias: Partial<Record<keyof Horarios, { de: string; ate: string } | null>>) {
  const horarios: Partial<Horarios> = {};
  for (const d of DIAS) {
    const v = dias[d];
    if (!v) continue;
    if (!HORA.test(v.de) || !HORA.test(v.ate)) throw new Error(`${NOMES_DIA[d]}: use horas como 08:00.`);
    if (v.de >= v.ate) throw new Error(`${NOMES_DIA[d]}: a hora de fechar tem que ser depois da de abrir.`);
    horarios[d] = [[v.de, v.ate]];
  }
  await db.insert(clinicaRegras).values({ clinicaId, horarios }).onConflictDoUpdate({ target: clinicaRegras.clinicaId, set: { horarios } });
}

export async function definirForaDoHorario(db: Db, clinicaId: string, ligado: boolean) {
  await db
    .insert(clinicaRegras)
    .values({ clinicaId, responderForaHorario: ligado })
    .onConflictDoUpdate({ target: clinicaRegras.clinicaId, set: { responderForaHorario: ligado } });
}

/** O nome do plano que aparece no cartão "Plano Atual" do painel do cliente (vazio = "SYN"). Só o admin muda. */
export async function definirPlanoCliente(db: Db, clinicaId: string, plano: string) {
  const p = plano.trim();
  if (p.length > 40) throw new Error("O nome do plano pode ter no máximo 40 letras.");
  await db.update(clinicas).set({ plano: p || null }).where(eq(clinicas.id, clinicaId));
}
