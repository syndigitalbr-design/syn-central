import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicaRegras, type BloqueioAgenda, type Horarios } from "@/db/schema";
import { diaFechado, lerConfigAgenda, type ConfigAgenda } from "./agenda-config";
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
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;
const NOMES = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
/** Sem horário de atendimento cadastrado: segunda a sexta, das 8h às 18h. */
const HORARIO_PADRAO: Partial<Horarios> = { seg: [["08:00", "18:00"]], ter: [["08:00", "18:00"]], qua: [["08:00", "18:00"]], qui: [["08:00", "18:00"]], sex: [["08:00", "18:00"]] };

export type Intervalo = { inicio: Date; fim: Date };

const dois = (n: number) => String(n).padStart(2, "0");
const local = (d: Date) => new Date(d.getTime() - FUSO_MS);
const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** "Data e hora agora": a IA entende hoje, amanhã e os dias da semana. */
export const ROTULO_AGORA = "Data e hora agora:";
export function blocoAgora(agora: Date) {
  const l = local(agora);
  return `${ROTULO_AGORA} ${NOMES[l.getUTCDay()]}, ${dois(l.getUTCDate())}/${dois(l.getUTCMonth() + 1)}/${l.getUTCFullYear()}, ${dois(l.getUTCHours())}:${dois(l.getUTCMinutes())} (horário de Brasília). Use isto para entender "hoje", "amanhã" e os dias da semana.`;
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
}): Date[] {
  const temHorario = Object.values(p.horarios).some((f) => (f ?? []).length > 0);
  const horarios = temHorario ? p.horarios : HORARIO_PADRAO;
  const dur = Math.max(5, p.duracaoMin) * 60_000;
  const folga = Math.max(0, p.intervaloMin ?? 0) * 60_000;
  const minimo = p.agora.getTime() + (p.antecedenciaMin ?? 60) * 60_000;
  const hoje = local(p.agora);
  const livres: Date[] = [];
  for (let d = 0; d < (p.dias ?? 7); d++) {
    const meiaNoite = Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate() + d) + FUSO_MS;
    const dataDia = new Date(meiaNoite - FUSO_MS);
    const dia = DIAS[dataDia.getUTCDay()];
    if (p.bloqueios?.length && diaFechado(`${dataDia.getUTCFullYear()}-${dois(dataDia.getUTCMonth() + 1)}-${dois(dataDia.getUTCDate())}`, p.bloqueios)) continue;
    for (const [abre, fecha] of horarios[dia] ?? []) {
      for (let t = meiaNoite + minutos(abre) * 60_000; t + dur <= meiaNoite + minutos(fecha) * 60_000; t += dur + folga) {
        if (t < minimo) continue;
        // a folga vale dos dois lados: não encosta num compromisso que já existe
        if (p.ocupados.some((o) => t < o.fim.getTime() + folga && t + dur + folga > o.inicio.getTime())) continue;
        livres.push(new Date(t));
      }
    }
  }
  return livres;
}

/** Texto para a IA: os horários livres por dia (no máximo 8 por dia). */
export function textoLivres(livres: Date[], duracaoMin: number, outras: { nomes: string; duracaoMin: number; livres: Date[] }[] = []) {
  const porDia = new Map<string, string[]>();
  for (const h of livres) {
    const l = local(h);
    const dia = `${NOMES[l.getUTCDay()]} ${dois(l.getUTCDate())}/${dois(l.getUTCMonth() + 1)} (${l.getUTCFullYear()}-${dois(l.getUTCMonth() + 1)}-${dois(l.getUTCDate())})`;
    const lista = porDia.get(dia) ?? [];
    if (lista.length < 8) lista.push(`${dois(l.getUTCHours())}:${dois(l.getUTCMinutes())}`);
    porDia.set(dia, lista);
  }
  const linhas = [...porDia].map(([dia, hs]) => `- ${dia}: ${hs.join(", ")}`);
  // serviços com outra duração (03/12/2026): a lista própria deles, mais curta
  const extras = outras.flatMap((o) => {
    const dias = new Map<string, string[]>();
    for (const h of o.livres) {
      const l = local(h);
      const dia = `${NOMES[l.getUTCDay()]} ${dois(l.getUTCDate())}/${dois(l.getUTCMonth() + 1)} (${l.getUTCFullYear()}-${dois(l.getUTCMonth() + 1)}-${dois(l.getUTCDate())})`;
      const lista = dias.get(dia) ?? [];
      if (lista.length < 6) lista.push(`${dois(l.getUTCHours())}:${dois(l.getUTCMinutes())}`);
      dias.set(dia, lista);
    }
    return [`Para ${o.nomes} (${o.duracaoMin} minutos), use estes horários LIVRES:`, ...(dias.size ? [...dias].map(([d, hs]) => `- ${d}: ${hs.join(", ")}`) : ["- nenhum horário livre nos próximos dias"])];
  });
  return [
    `Agenda consultada agora no sistema. Horários LIVRES para um atendimento de ${duracaoMin} minutos:`,
    ...(linhas.length ? linhas : ["- nenhum horário livre nos próximos dias"]),
    ...extras,
    "Ofereça e confirme SOMENTE horários desta lista. Nunca invente nem aceite outro horário: se nenhum servir, anote a preferência da pessoa e diga que a equipe vai verificar.",
  ].join("\n");
}

export const AGENDA_FORA =
  "Agenda consultada agora no sistema: não foi possível ler a agenda neste momento. Não confirme nenhum horário: anote o dia e o período que a pessoa prefere e diga que a equipe vai confirmar.";

/** Quem lê a agenda do Google (trocável nos testes). */
export type LerAgenda = (db: Db, conta: ContaAgenda, de: Date, ate: Date) => Promise<Intervalo[]>;

const cache = new Map<string, { em: number; ocupados: Intervalo[] }>();
const CACHE_MS = 60_000;
/** Depois de criar um evento, a próxima resposta lê a agenda de novo. */
export const esquecerAgenda = (clinicaId: string) => cache.delete(clinicaId);

async function lerAgendaGoogle(db: Db, conta: ContaAgenda, de: Date, ate: Date) {
  const { ocupadosDaAgenda } = await import("./integracoes/google");
  return ocupadosDaAgenda(db, conta, de, ate);
}

/** O que a IA deste cliente recebe da agenda agora ("" = sem agenda real configurada). */
export async function blocoAgendaLivre(db: Db, clinicaId: string, agora: Date, ler: LerAgenda = lerAgendaGoogle): Promise<string> {
  const [ia] = await db
    .select({ ligada: clinicaIa.agendaLigada, duracao: clinicaIa.agendaDuracaoMin })
    .from(clinicaIa)
    .where(eq(clinicaIa.clinicaId, clinicaId));
  if (!ia?.ligada) return "";
  const conta = await contaAgendaDoCliente(db, clinicaId);
  if (!conta) return "";
  const [r] = await db.select({ horarios: clinicaRegras.horarios }).from(clinicaRegras).where(eq(clinicaRegras.clinicaId, clinicaId));
  const cfg = await lerConfigAgenda(db, clinicaId);
  try {
    const guardado = cache.get(clinicaId);
    let ocupados = guardado && agora.getTime() - guardado.em < CACHE_MS ? guardado.ocupados : null;
    if (!ocupados) {
      ocupados = await ler(db, conta, agora, new Date(agora.getTime() + (cfg.diasAFrente + 1) * 86_400_000));
      cache.set(clinicaId, { em: agora.getTime(), ocupados });
    }
    return livresComConfig(ocupados, r?.horarios ?? {}, agora, ia.duracao, cfg);
  } catch (e) {
    console.error("[agenda da IA]", e instanceof Error ? e.message : e);
    return AGENDA_FORA;
  }
}

/**
 * Horários livres com a base da agenda (03/12/2026): antecedência, dias à frente, folga, dias
 * fechados e, para serviços com outra duração (até 3 durações diferentes), uma lista própria.
 */
export function livresComConfig(ocupados: Intervalo[], horarios: Partial<Horarios>, agora: Date, duracaoMin: number, cfg: ConfigAgenda) {
  const base = { ocupados, horarios, agora, dias: cfg.diasAFrente, antecedenciaMin: cfg.antecedenciaMin, intervaloMin: cfg.intervaloMin, bloqueios: cfg.bloqueios };
  const porDuracao = new Map<number, string[]>();
  for (const s of cfg.servicos) if (s.duracaoMin !== duracaoMin) porDuracao.set(s.duracaoMin, [...(porDuracao.get(s.duracaoMin) ?? []), s.nome]);
  const outras = [...porDuracao].slice(0, 3).map(([d, nomes]) => ({ nomes: nomes.join(", "), duracaoMin: d, livres: horariosLivres({ ...base, duracaoMin: d }) }));
  return textoLivres(horariosLivres({ ...base, duracaoMin }), duracaoMin, outras);
}

/** "2026-12-03 09:00" (horário de Brasília) → Date. null se não for uma data válida. */
export function lerInicio(texto: string): Date | null {
  const m = texto.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) + FUSO_MS);
  return Number.isNaN(d.getTime()) || local(d).getUTCDate() !== +m[3] ? null : d;
}

/** Para os avisos: "qui 03/12 às 09:00". */
export function quandoLegivel(d: Date) {
  const l = local(d);
  return `${NOMES[l.getUTCDay()].slice(0, 3)} ${dois(l.getUTCDate())}/${dois(l.getUTCMonth() + 1)} às ${dois(l.getUTCHours())}:${dois(l.getUTCMinutes())}`;
}

/** Salva qual agenda do Google o cliente usa e quanto dura um atendimento. */
export async function salvarAgendaGoogle(db: Db, adminId: string | null, clinicaId: string, d: { calendario: string; duracaoMin: number }) {
  const calendario = d.calendario.trim();
  if (calendario.length > 300 || /\s/.test(calendario)) throw new Error("O ID da agenda não pode ter espaços. Copie em Google Agenda → Configurações da agenda → Integrar agenda.");
  if (!Number.isInteger(d.duracaoMin) || d.duracaoMin < 10 || d.duracaoMin > 480) throw new Error("A duração vai de 10 a 480 minutos.");
  await db.update(clinicaIa).set({ agendaCalendario: calendario, agendaDuracaoMin: d.duracaoMin }).where(eq(clinicaIa.clinicaId, clinicaId));
  esquecerAgenda(clinicaId);
  await registrarAuditoria(db, { adminId, acao: "ia.agenda.google", alvo: clinicaId, depois: { calendario, duracaoMin: d.duracaoMin }, sucesso: true });
  avisarTelaMudou();
}

/** Para a tela: os próximos horários livres de verdade, ou o motivo de não conseguir ler. */
export async function previaAgenda(db: Db, clinicaId: string, agora = new Date()): Promise<{ ok: true; texto: string } | { ok: false; erro: string }> {
  const [ia] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const conta = await contaAgendaDoCliente(db, clinicaId);
  if (!ia || !conta) return { ok: false, erro: "Nenhuma agenda ligada ainda." };
  const [r] = await db.select({ horarios: clinicaRegras.horarios }).from(clinicaRegras).where(eq(clinicaRegras.clinicaId, clinicaId));
  try {
    const cfg = await lerConfigAgenda(db, clinicaId);
    const ocupados = await lerAgendaGoogle(db, conta, agora, new Date(agora.getTime() + (cfg.diasAFrente + 1) * 86_400_000));
    return { ok: true, texto: livresComConfig(ocupados, r?.horarios ?? {}, agora, ia.agendaDuracaoMin, cfg).split("\n").slice(1, -1).join("\n") };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Não consegui ler a agenda." };
  }
}
