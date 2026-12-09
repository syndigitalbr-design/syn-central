import { and, asc, gte, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, crmContatos, crmInteracoes, ETAPAS_CRM, RESULTADOS_INTERACAO, RESULTADOS_RESPOSTA, TIPOS_INTERACAO } from "@/db/schema";
import { NOMES_ETAPA } from "./crm";
import { dataParaDia, somarDias } from "./agenda-datas";

/**
 * OPERAÇÃO, ETAPA 7 (25/11/2026): RELATÓRIOS da prospecção/vendas da SYN num período, no geral
 * ou de uma pessoa. Conta a partir da linha do tempo dos leads (crm_interacoes):
 *  - contato feito = qualquer registro que não seja anotação (ligação, WhatsApp, e-mail, DM, reunião);
 *  - resposta = resultado "respondeu", "interessado", "agendou" ou "pediu para retornar";
 *  - ligação atendida = ligação com resultado que não seja "não atendeu", "caixa postal" ou "número indisponível";
 *  - reunião marcada = resultado "agendou";
 *  - fechado/perdido = a anotação automática "Mudou para “Fechado”/“Perdido”" (data em que mudou).
 */
type Tipo = (typeof TIPOS_INTERACAO)[number];
const RESPOSTAS = new Set<string>(RESULTADOS_RESPOSTA);
/** Ligação que não chegou a ninguém. */
const NAO_ATENDIDA = new Set(["nao_atendeu", "caixa_postal", "numero_invalido"]);
const MUDOU = (etapa: "fechado" | "perdido") => `Mudou para “${NOMES_ETAPA[etapa]}”.`;

export type Periodo = { de: string; ate: string }; // dias "AAAA-MM-DD" (Brasília), ate incluído

/** Períodos prontos: semana (segunda a hoje), mês (dia 1 a hoje), 30 dias, ou de/até. */
export function periodoPronto(nome: string, hoje: string, de?: string, ate?: string): Periodo & { nome: string } {
  const ok = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (nome === "personalizado" && ok(de) && ok(ate)) return de! <= ate! ? { nome, de: de!, ate: ate! } : { nome, de: ate!, ate: de! };
  if (nome === "30dias") return { nome, de: somarDias(hoje, -29), ate: hoje };
  if (nome === "mes") return { nome, de: `${hoje.slice(0, 8)}01`, ate: hoje };
  const dow = new Date(`${hoje}T12:00:00Z`).getUTCDay();
  return { nome: "semana", de: somarDias(hoje, -((dow + 6) % 7)), ate: hoje };
}

const inicio = (dia: string) => new Date(`${dia}T03:00:00Z`);

export async function relatorio(db: Db, p: Periodo, pessoa: string | null = null) {
  const de = inicio(p.de);
  const ate = inicio(somarDias(p.ate, 1));
  const [linhas, novos, equipe, todos] = await Promise.all([
    db
      .select({ contatoId: crmInteracoes.contatoId, usuarioId: crmInteracoes.usuarioId, tipo: crmInteracoes.tipo, resultado: crmInteracoes.resultado, conteudo: crmInteracoes.conteudo, data: crmInteracoes.data })
      .from(crmInteracoes)
      .where(and(gte(crmInteracoes.data, de), lt(crmInteracoes.data, ate)))
      .orderBy(asc(crmInteracoes.data)),
    db
      .select({ id: crmContatos.id, criadoPor: crmContatos.criadoPor })
      .from(crmContatos)
      .where(and(gte(crmContatos.criadoEm, de), lt(crmContatos.criadoEm, ate))),
    db.select({ id: admins.id, nome: admins.nome }).from(admins).orderBy(asc(admins.nome)),
    db.select({ id: crmContatos.id, etapa: crmContatos.etapa, valor: crmContatos.valorMensalCentavos, motivo: crmContatos.motivoPerda, nicho: crmContatos.nicho }).from(crmContatos),
  ]);
  const doPeriodo = pessoa ? linhas.filter((l) => l.usuarioId === pessoa) : linhas;
  const contatos = doPeriodo.filter((l) => l.tipo !== "nota");
  const respostas = contatos.filter((l) => l.resultado && RESPOSTAS.has(l.resultado));
  const reunioes = contatos.filter((l) => l.resultado === "agendou");
  const leadsCom = (etapa: "fechado" | "perdido") => [...new Set(doPeriodo.filter((l) => l.tipo === "nota" && l.conteudo === MUDOU(etapa)).map((l) => l.contatoId))];
  const fechadosIds = leadsCom("fechado");
  const perdidosIds = leadsCom("perdido");
  const porId = new Map(todos.map((t) => [t.id, t]));
  // só conta como fechado/perdido quem continua assim hoje (mudou e voltou não conta)
  const fechados = fechadosIds.filter((id) => porId.get(id)?.etapa === "fechado");
  const perdidos = perdidosIds.filter((id) => porId.get(id)?.etapa === "perdido");

  const porCanal = TIPOS_INTERACAO.filter((t) => t !== "nota")
    .map((tipo) => {
      const doCanal = contatos.filter((l) => l.tipo === tipo);
      // quantos de cada resultado (sem resultado anotado = "sem_resultado")
      const resultados: Record<string, number> = {};
      for (const l of doCanal) resultados[l.resultado ?? "sem_resultado"] = (resultados[l.resultado ?? "sem_resultado"] ?? 0) + 1;
      return {
        tipo: tipo as Tipo,
        contatos: doCanal.length,
        respostas: doCanal.filter((l) => l.resultado && RESPOSTAS.has(l.resultado)).length,
        resultados,
      };
    })
    .filter((c) => c.contatos > 0);
  // resultados que apareceram no período, na ordem da lista
  const resultadosUsados = [...RESULTADOS_INTERACAO, "sem_resultado" as const].filter((r) => porCanal.some((c) => c.resultados[r]));
  const ligacoes = contatos.filter((l) => l.tipo === "ligacao");
  const atendidas = ligacoes.filter((l) => !l.resultado || !NAO_ATENDIDA.has(l.resultado));
  const whats = contatos.filter((l) => l.tipo === "whatsapp");

  const porPessoa = equipe
    .map((a) => {
      const meus = linhas.filter((l) => l.usuarioId === a.id);
      const c = meus.filter((l) => l.tipo !== "nota");
      return {
        id: a.id,
        nome: a.nome,
        contatos: c.length,
        respostas: c.filter((l) => l.resultado && RESPOSTAS.has(l.resultado)).length,
        ligacoes: c.filter((l) => l.tipo === "ligacao").length,
        atendidas: c.filter((l) => l.tipo === "ligacao" && (!l.resultado || !NAO_ATENDIDA.has(l.resultado))).length,
        whatsapp: c.filter((l) => l.tipo === "whatsapp").length,
        reunioes: c.filter((l) => l.resultado === "agendou").length,
        fechados: new Set(meus.filter((l) => l.tipo === "nota" && l.conteudo === MUDOU("fechado") && porId.get(l.contatoId)?.etapa === "fechado").map((l) => l.contatoId)).size,
      };
    })
    .filter((x) => x.contatos || x.fechados);

  // contatos por dia (todos os dias do período, até 92)
  const porDia: { dia: string; n: number }[] = [];
  for (let d = p.de, i = 0; d <= p.ate && i < 92; d = somarDias(d, 1), i++) porDia.push({ dia: d, n: 0 });
  const indice = new Map(porDia.map((x, i) => [x.dia, i]));
  for (const l of contatos) {
    const i = indice.get(dataParaDia(l.data));
    if (i !== undefined) porDia[i].n++;
  }

  // por nicho (09/12/2026): em que ramo a gente mais fala e mais tem resposta
  const nichos = new Map<string, { leads: Set<string>; contatos: number; respostas: number; reunioes: number }>();
  for (const l of contatos) {
    const nome = porId.get(l.contatoId)?.nicho?.trim() || "Sem nicho";
    const x = nichos.get(nome) ?? { leads: new Set<string>(), contatos: 0, respostas: 0, reunioes: 0 };
    x.leads.add(l.contatoId);
    x.contatos++;
    if (l.resultado && RESPOSTAS.has(l.resultado)) x.respostas++;
    if (l.resultado === "agendou") x.reunioes++;
    nichos.set(nome, x);
  }
  const porNicho = [...nichos]
    .map(([nicho, x]) => ({ nicho, leads: x.leads.size, contatos: x.contatos, respostas: x.respostas, reunioes: x.reunioes }))
    .sort((a, b) => b.contatos - a.contatos);

  const motivos = new Map<string, number>();
  for (const id of perdidos) {
    const m = porId.get(id)?.motivo?.trim() || "Sem motivo anotado";
    motivos.set(m, (motivos.get(m) ?? 0) + 1);
  }

  return {
    totais: {
      contatos: contatos.length,
      leadsContatados: new Set(contatos.map((l) => l.contatoId)).size,
      respostas: respostas.length,
      taxaResposta: contatos.length ? Math.round((respostas.length / contatos.length) * 100) : null,
      reunioes: reunioes.length,
      novos: (pessoa ? novos.filter((n) => n.criadoPor === pessoa) : novos).length,
      fechados: fechados.length,
      perdidos: perdidos.length,
      valorFechadoCentavos: fechados.reduce((t, id) => t + (porId.get(id)?.valor ?? 0), 0),
      ligacoes: ligacoes.length,
      atendidas: atendidas.length,
      whatsapp: whats.length,
      whatsRespondidos: whats.filter((l) => l.resultado && RESPOSTAS.has(l.resultado)).length,
      numerosInvalidos: contatos.filter((l) => l.resultado === "numero_invalido").length,
      semResposta: contatos.filter((l) => l.resultado === "sem_resposta" || l.resultado === "visualizou").length,
    },
    resultadosUsados,
    porCanal,
    porPessoa,
    porDia,
    porNicho,
    motivosPerda: [...motivos].map(([motivo, n]) => ({ motivo, n })).sort((a, b) => b.n - a.n),
    // funil de agora (não depende do período)
    funil: ETAPAS_CRM.map((etapa) => ({ etapa, n: todos.filter((t) => t.etapa === etapa).length })),
    equipe,
  };
}

