import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaAgenda, clinicaIa, type BloqueioAgenda, type Horarios } from "@/db/schema";
import { diaFechado, lerConfigAgenda, type ConfigAgenda } from "./agenda-config";
import { minutosDoBloco } from "./agenda-resumo";
import { aberturasDoDia, bloqueiosDaAgenda } from "./datas-especiais";

const QUINZE_MIN = 15 * 60_000;
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { contaAgendaDoCliente } from "./agenda-conta";
import type { ContaAgenda } from "./integracoes/google";

/**
 * AGENDA REAL PARA A IA (02/12/2026). O sistema consulta a agenda do Google do cliente, calcula os
 * horários livres dentro do horário de atendimento e entrega à IA só esses. A IA não lê a agenda
 * sozinha: ela recebe a lista pronta a cada resposta. Quando a pessoa confirma, o horário vira
 * evento na mesma agenda (ia-atendente → registrarSinais).
 */
export const FUSO_MS = 3 * 3600_000; // Brasília, UTC−3 (sem horário de verão)

/**
 * Fusos do Brasil (03/12/2026). O Brasil não tem horário de verão desde 2019, então cada fuso é um
 * deslocamento fixo. Fuso desconhecido = Brasília.
 */
export const FUSO_PADRAO = "America/Sao_Paulo";
export const FUSOS_BR: Record<string, { nome: string; horas: number }> = {
  "America/Noronha": { nome: "Fernando de Noronha (UTC−2)", horas: -2 },
  "America/Sao_Paulo": { nome: "Brasília (UTC−3) — maioria dos estados", horas: -3 },
  "America/Manaus": { nome: "Amazonas, Roraima, Rondônia, Mato Grosso, Mato Grosso do Sul (UTC−4)", horas: -4 },
  "America/Rio_Branco": { nome: "Acre e oeste do Amazonas (UTC−5)", horas: -5 },
};
export const fusoMs = (fuso?: string) => -(FUSOS_BR[fuso ?? ""] ?? FUSOS_BR[FUSO_PADRAO]).horas * 3600_000;
export const fusoValido = (fuso?: string) => (fuso && FUSOS_BR[fuso] ? fuso : FUSO_PADRAO);
/** O fuso da agenda deste cliente (aba Agenda do admin). */
export async function fusoDoCliente(db: Db, clinicaId: string): Promise<string> {
  const [r] = await db.select({ fuso: clinicaIa.agendaFuso }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  return fusoValido(r?.fuso);
}
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;
const NOMES = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
/** Sem horário de atendimento cadastrado: segunda a sexta, das 8h às 18h. */
const HORARIO_PADRAO: Partial<Horarios> = { seg: [["08:00", "18:00"]], ter: [["08:00", "18:00"]], qua: [["08:00", "18:00"]], qui: [["08:00", "18:00"]], sex: [["08:00", "18:00"]] };

export type Intervalo = { inicio: Date; fim: Date };

const dois = (n: number) => String(n).padStart(2, "0");
const local = (d: Date, fuso?: string) => new Date(d.getTime() - fusoMs(fuso));
const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** "Data e hora agora": a IA entende hoje, amanhã e os dias da semana. */
export const ROTULO_AGORA = "Data e hora agora:";
export function blocoAgora(agora: Date, fuso?: string) {
  const l = local(agora, fuso);
  const onde = fusoValido(fuso) === FUSO_PADRAO ? "horário de Brasília" : `horário local: ${FUSOS_BR[fusoValido(fuso)].nome}`;
  const dia = (d: Date) => `${NOMES[d.getUTCDay()]}, ${dois(d.getUTCDate())}/${dois(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  // o dia da semana de cada data vai pronto: a IA errava a conta ("sexta-feira, 02/01", 31/12/2026)
  const proximos = Array.from({ length: 14 }, (_, i) => dia(new Date(l.getTime() + (i + 1) * 86_400_000))).join("; ");
  return `${ROTULO_AGORA} ${dia(l)}, ${dois(l.getUTCHours())}:${dois(l.getUTCMinutes())} (${onde}). Use isto para entender "hoje", "amanhã" e os dias da semana. Próximos dias: amanhã = ${proximos}. Ao falar de uma data, copie o dia da semana desta lista, sem calcular de cabeça, mesmo que uma mensagem antiga da conversa diga outro.`;
}

/** Horários livres (início de cada atendimento) nos próximos dias, dentro do horário de atendimento. */
export function horariosLivres(p: {
  ocupados: Intervalo[];
  horarios: Partial<Horarios>;
  agora: Date;
  duracaoMin: number;
  dias?: number;
  antecedenciaMin?: number;
  /** Folga entre um atendimento e outro (03/12/2026). */
  intervaloMin?: number;
  /** Dias fechados (feriado, férias…). */
  bloqueios?: BloqueioAgenda[];
  /** Datas especiais "abre" (24/12/2026): nesse dia vale este horário, e não o do dia da semana. */
  aberturas?: Record<string, [string, string][]>;
  /** Fuso do cliente (padrão Brasília). */
  fuso?: string;
}): Date[] {
  const FUSO = fusoMs(p.fuso);
  const temHorario = Object.values(p.horarios).some((f) => (f ?? []).length > 0);
  const horarios = temHorario ? p.horarios : HORARIO_PADRAO;
  const dur = Math.max(5, p.duracaoMin) * 60_000;
  const folga = Math.max(0, p.intervaloMin ?? 0) * 60_000;
  const minimo = p.agora.getTime() + (p.antecedenciaMin ?? 60) * 60_000;
  const hoje = local(p.agora, p.fuso);
  const livres: Date[] = [];
  for (let d = 0; d < (p.dias ?? 7); d++) {
    const meiaNoite = Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate() + d) + FUSO;
    const dataDia = new Date(meiaNoite - FUSO);
    const dia = DIAS[dataDia.getUTCDay()];
    const dataTexto = `${dataDia.getUTCFullYear()}-${dois(dataDia.getUTCMonth() + 1)}-${dois(dataDia.getUTCDate())}`;
    if (p.bloqueios?.length && diaFechado(dataTexto, p.bloqueios)) continue;
    const faixas = p.aberturas?.[dataTexto] ?? horarios[dia] ?? [];
    // em blocos (05/12/2026, "marcou 8h, dura 20 min, intervalo de 40: o próximo livre é 9h"): cada
    // horário livre começa depois do anterior + atendimento + intervalo (arredondado para 15 min). Se um
    // compromisso do Google atrapalha, o próximo começa logo depois dele + intervalo. Assim aparecem
    // TODOS os horários que cabem, e não só os que caíam numa grade fixa.
    const bloco = minutosDoBloco(dur / 60_000, folga / 60_000) * 60_000;
    const redondo = (t: number) => meiaNoite + Math.ceil((t - meiaNoite) / QUINZE_MIN) * QUINZE_MIN;
    for (const [abre, fecha] of faixas) {
      const inicioDia = meiaNoite + minutos(abre) * 60_000;
      const fimDia = meiaNoite + minutos(fecha) * 60_000;
      // antecedência: pula para o primeiro bloco depois do mínimo (mantém 8h, 9h, 10h…)
      let t = inicioDia < minimo ? inicioDia + Math.ceil((minimo - inicioDia) / bloco) * bloco : inicioDia;
      while (t + dur <= fimDia) {
        // a folga vale dos dois lados: não encosta num compromisso que já existe
        const choques = p.ocupados.filter((o) => t < o.fim.getTime() + folga && t + dur + folga > o.inicio.getTime());
        if (choques.length) {
          t = redondo(Math.max(...choques.map((o) => o.fim.getTime() + folga)));
          continue;
        }
        livres.push(new Date(t));
        t += bloco;
      }
    }
  }
  return livres;
}

/** "segunda-feira 07/12 (2026-12-07)" (dia local do cliente). */
function rotuloDia(l: Date) {
  return `${NOMES[l.getUTCDay()]} ${dois(l.getUTCDate())}/${dois(l.getUTCMonth() + 1)} (${l.getUTCFullYear()}-${dois(l.getUTCMonth() + 1)}-${dois(l.getUTCDate())})`;
}
export type DiaDaJanela = { rotulo: string; data: string; fechado: boolean };
/** Todos os dias do prazo (hoje + os próximos), para a IA ver também os dias SEM vaga (04/12/2026). */
export function janelaDeDias(agora: Date, dias: number, fuso?: string, bloqueios?: BloqueioAgenda[]): DiaDaJanela[] {
  const hoje = local(agora, fuso);
  return Array.from({ length: Math.max(1, dias) }, (_, i) => {
    const l = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate() + i));
    const data = `${l.getUTCFullYear()}-${dois(l.getUTCMonth() + 1)}-${dois(l.getUTCDate())}`;
    return { rotulo: rotuloDia(l), data, fechado: !!bloqueios?.length && diaFechado(data, bloqueios) };
  });
}
const MAX_POR_DIA = 40;
function linhasPorDia(livres: Date[], fuso?: string, janela?: DiaDaJanela[]) {
  const porDia = new Map<string, string[]>();
  for (const h of livres) {
    const l = local(h, fuso);
    const dia = rotuloDia(l);
    const lista = porDia.get(dia) ?? [];
    if (lista.length < MAX_POR_DIA) lista.push(`${dois(l.getUTCHours())}:${dois(l.getUTCMinutes())}`);
    porDia.set(dia, lista);
  }
  if (!janela) return porDia.size ? [...porDia].map(([dia, hs]) => `- ${dia}: ${hs.join(", ")}`) : ["- nenhum horário livre nos próximos dias"];
  return janela.map((d) => `- ${d.rotulo}: ${porDia.get(d.rotulo)?.join(", ") ?? (d.fechado ? "FECHADO (sem atendimento)" : "sem horário livre")}`);
}

export const FIM_LISTA_LIVRES =
  "Esta é a agenda INTEIRA do prazo, lida agora: todo horário livre está nesta lista, dia por dia. Horário que não está aqui NÃO está livre (ocupado, fora do expediente, fechado ou fora do prazo): nunca invente, nunca diga \"acho que tem\" e nunca aceite outro horário. Se a pessoa pedir um que não está livre, diga isso e ofereça os mais próximos da lista.";

/** Texto para a IA: TODOS os dias do prazo e TODOS os horários livres de cada um (04/12/2026: antes eram 8 por dia e os dias cheios sumiam). */
export function textoLivres(livres: Date[], duracaoMin: number, outras: { nomes: string; duracaoMin: number; livres: Date[] }[] = [], fuso?: string, janela?: DiaDaJanela[]) {
  const extras = outras.flatMap((o) => [`Para ${o.nomes} (${o.duracaoMin} minutos), use estes horários LIVRES:`, ...linhasPorDia(o.livres, fuso, janela)]);
  return [`Agenda consultada agora no sistema. Horários LIVRES para um atendimento de ${duracaoMin} minutos:`, ...linhasPorDia(livres, fuso, janela), ...extras, FIM_LISTA_LIVRES].join("\n");
}

export const AGENDA_FORA =
  "Agenda consultada agora no sistema: não foi possível ler a agenda neste momento. Não confirme nenhum horário: anote o dia e o período que a pessoa prefere e diga que a equipe vai confirmar.";

/**
 * A IA pode agendar, mas o cliente ainda não tem agenda real (Google não conectado), 03/12/2026: sem a
 * lista de horários livres ela poderia inventar um horário. Então anota a preferência e passa para a equipe.
 */
export const SEM_AGENDA_REAL =
  "Agenda consultada agora no sistema: este cliente ainda não tem a agenda real ligada. Não confirme nenhum horário e não escreva a marca de agendamento: pergunte o serviço, o dia e o período que a pessoa prefere, anote e diga que a equipe vai confirmar o horário com ela.";

/** Quem lê a agenda do Google (trocável nos testes). */
export type LerAgenda = (db: Db, conta: ContaAgenda, de: Date, ate: Date) => Promise<Intervalo[]>;

/** Horário da AGENDA (05/12/2026; separado do das Regras, que vale para a IA responder). */
const horariosAgenda = async (db: Db, clinicaId: string): Promise<Partial<Horarios>> =>
  (await db.select({ h: clinicaAgenda.horarios }).from(clinicaAgenda).where(eq(clinicaAgenda.clinicaId, clinicaId)))[0]?.h ?? {};

const cache = new Map<string, { em: number; ocupados: Intervalo[] }>();
const CACHE_MS = 60_000;
/**
 * Lista de eventos que o calendário do painel mostra (04/12/2026, "a agenda trava para entrar"): guarda
 * por 30 s, por cliente e período, para abrir e voltar à semana sem esperar o Google de novo. Toda mudança
 * (painel, IA, horário) passa por esquecerAgenda, que apaga as duas memórias.
 */
const cacheEventos = new Map<string, { em: number; valor: Promise<unknown> }>();
const EVENTOS_MS = 30_000;
export function lembrarEventos<T>(clinicaId: string, de: Date, ate: Date, ler: () => Promise<T>): Promise<T> {
  const chave = `${clinicaId}|${de.getTime()}|${ate.getTime()}`;
  const guardado = cacheEventos.get(chave);
  if (guardado && Date.now() - guardado.em < EVENTOS_MS) return guardado.valor as Promise<T>;
  const valor = ler();
  cacheEventos.set(chave, { em: Date.now(), valor });
  valor.catch(() => cacheEventos.delete(chave));
  if (cacheEventos.size > 500) cacheEventos.delete(cacheEventos.keys().next().value!);
  return valor;
}
/** Depois de criar um evento, a próxima resposta e o calendário do painel leem a agenda de novo. */
export function esquecerAgenda(clinicaId: string) {
  cache.delete(clinicaId);
  for (const k of cacheEventos.keys()) if (k.startsWith(`${clinicaId}|`)) cacheEventos.delete(k);
}

async function lerAgendaGoogle(db: Db, conta: ContaAgenda, de: Date, ate: Date) {
  const { ocupadosDaAgenda } = await import("./integracoes/google");
  return ocupadosDaAgenda(db, conta, de, ate);
}

/** O que a IA deste cliente recebe da agenda agora ("" = sem agenda real configurada). */
export async function blocoAgendaLivre(db: Db, clinicaId: string, agora: Date, ler: LerAgenda = lerAgendaGoogle): Promise<string> {
  const [ia] = await db
    .select({ ligada: clinicaIa.agendaLigada, duracao: clinicaIa.agendaDuracaoMin, fuso: clinicaIa.agendaFuso })
    .from(clinicaIa)
    .where(eq(clinicaIa.clinicaId, clinicaId));
  if (!ia?.ligada) return "";
  const conta = await contaAgendaDoCliente(db, clinicaId);
  if (!conta) return SEM_AGENDA_REAL;
  const r = { horarios: await horariosAgenda(db, clinicaId) };
  const cfg = await lerConfigAgenda(db, clinicaId);
  try {
    const guardado = cache.get(clinicaId);
    let ocupados = guardado && agora.getTime() - guardado.em < CACHE_MS ? guardado.ocupados : null;
    if (!ocupados) {
      ocupados = await ler(db, conta, agora, new Date(agora.getTime() + (cfg.diasAFrente + 1) * 86_400_000));
      cache.set(clinicaId, { em: agora.getTime(), ocupados });
    }
    return livresComConfig(ocupados, r?.horarios ?? {}, agora, ia.duracao, cfg, ia.fuso);
  } catch (e) {
    console.error("[agenda da IA]", e instanceof Error ? e.message : e);
    return AGENDA_FORA;
  }
}

/**
 * Horários livres com a base da agenda (03/12/2026): antecedência, dias à frente, folga, dias
 * fechados e, para serviços com outra duração (até 3 durações diferentes), uma lista própria.
 */
export function livresComConfig(ocupados: Intervalo[], horarios: Partial<Horarios>, agora: Date, duracaoMin: number, cfg: ConfigAgenda, fuso?: string) {
  const base = { ocupados, horarios, agora, dias: cfg.diasAFrente, antecedenciaMin: cfg.antecedenciaMin, intervaloMin: cfg.intervaloMin, bloqueios: bloqueiosDaAgenda(cfg), aberturas: aberturasDoDia(cfg.datasEspeciais), fuso };
  const porDuracao = new Map<number, string[]>();
  for (const s of cfg.servicos) if (s.duracaoMin !== duracaoMin) porDuracao.set(s.duracaoMin, [...(porDuracao.get(s.duracaoMin) ?? []), s.nome]);
  const outras = [...porDuracao].slice(0, 3).map(([d, nomes]) => ({ nomes: nomes.join(", "), duracaoMin: d, livres: horariosLivres({ ...base, duracaoMin: d }) }));
  return textoLivres(horariosLivres({ ...base, duracaoMin }), duracaoMin, outras, fuso, janelaDeDias(agora, cfg.diasAFrente, fuso, base.bloqueios));
}

/** "2026-12-03 09:00" (horário do cliente; padrão Brasília) → Date. null se não for uma data válida. */
export function lerInicio(texto: string, fuso?: string): Date | null {
  const m = texto.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) + fusoMs(fuso));
  return Number.isNaN(d.getTime()) || local(d, fuso).getUTCDate() !== +m[3] ? null : d;
}

/** Para os avisos: "qui 03/12 às 09:00" (no horário do cliente). */
export function quandoLegivel(d: Date, fuso?: string) {
  const l = local(d, fuso);
  return `${NOMES[l.getUTCDay()].slice(0, 3)} ${dois(l.getUTCDate())}/${dois(l.getUTCMonth() + 1)} às ${dois(l.getUTCHours())}:${dois(l.getUTCMinutes())}`;
}

/** Salva qual agenda do Google o cliente usa e quanto dura um atendimento. */
export async function salvarAgendaGoogle(db: Db, adminId: string | null, clinicaId: string, d: { calendario: string; duracaoMin: number; fuso?: string }) {
  const calendario = d.calendario.trim();
  if (calendario.length > 300 || /\s/.test(calendario)) throw new Error("O ID da agenda não pode ter espaços. Copie em Google Agenda → Configurações da agenda → Integrar agenda.");
  if (!Number.isInteger(d.duracaoMin) || d.duracaoMin < 10 || d.duracaoMin > 480) throw new Error("A duração vai de 10 a 480 minutos.");
  if (d.fuso !== undefined && !FUSOS_BR[d.fuso]) throw new Error("Fuso horário inválido.");
  await db
    .update(clinicaIa)
    .set({ agendaCalendario: calendario, agendaDuracaoMin: d.duracaoMin, ...(d.fuso ? { agendaFuso: d.fuso } : {}) })
    .where(eq(clinicaIa.clinicaId, clinicaId));
  esquecerAgenda(clinicaId);
  await registrarAuditoria(db, { adminId, acao: "ia.agenda.google", alvo: clinicaId, depois: { calendario, duracaoMin: d.duracaoMin, fuso: d.fuso }, sucesso: true });
  avisarTelaMudou();
}

/** Para a tela: os próximos horários livres de verdade, ou o motivo de não conseguir ler. */
export async function previaAgenda(db: Db, clinicaId: string, agora = new Date()): Promise<{ ok: true; texto: string } | { ok: false; erro: string }> {
  const [ia] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const conta = await contaAgendaDoCliente(db, clinicaId);
  if (!ia || !conta) return { ok: false, erro: "Nenhuma agenda ligada ainda." };
  const r = { horarios: await horariosAgenda(db, clinicaId) };
  try {
    const cfg = await lerConfigAgenda(db, clinicaId);
    const ocupados = await lerAgendaGoogle(db, conta, agora, new Date(agora.getTime() + (cfg.diasAFrente + 1) * 86_400_000));
    return { ok: true, texto: livresComConfig(ocupados, r?.horarios ?? {}, agora, ia.agendaDuracaoMin, cfg, ia.agendaFuso).split("\n").slice(1, -1).join("\n") };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Não consegui ler a agenda." };
  }
}
