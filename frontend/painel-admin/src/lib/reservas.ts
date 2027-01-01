import { randomInt } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, contatos, conversas, enviosIa, eventos, preferencias, reservas } from "@/db/schema";
import { fusoMs, lerInicio } from "./agenda-ia";
import { avisarTelaMudou } from "./ao-vivo";
import { pedirAvisosAgora } from "./avisos-agora";
import { registrarAuditoria } from "./auditoria";
import { telefone as formatarTelefone } from "./formato";
import { normalizarNumero } from "./regras";
import { espelharReserva } from "./reservas-google";

/**
 * RESERVAS DE MESA (18/12/2026, pedido do Matheus para a Rocks Pizzaria). Sistema próprio (o Google Agenda
 * do cliente, se conectado, só recebe uma cópia para ver: src/lib/reservas-google.ts):
 *  - CONFIGURAÇÃO por cliente (`preferencias` → `reservas:<clinicaId>`): dias e horários que aceitam
 *    reserva, lugares por noite, máximo de pessoas por reserva, antecedência, dias fechados, lembrete.
 *  - A IA reserva DE VERDADE por ferramentas (src/lib/reservas-ferramentas.ts): o painel confere a lotação
 *    e grava ANTES de a IA confirmar. Lotou = a IA não confirma e oferece outro dia.
 *  - A tela Reservas (admin e painel do cliente) e o grupo de reservas ("cancelar 4821", "hoje") usam as
 *    mesmas funções daqui. Toda reserva nova, alterada ou cancelada vira um evento "reserva", e o grupo
 *    de reservas recebe o aviso (src/lib/avisos-grupo.ts, tipo "reserva").
 *  - SEM HORÁRIO (26/12/2026, Matheus: "não precisa mais do horário pra reservar mesa"): a reserva vale para
 *    o DIA. A coluna `inicio` continua no banco, sempre com 12:00 (inicioDoDia); as antigas guardam a hora que
 *    tinham, que não aparece em lugar nenhum. Aqui tudo se compara pelo dia (diaDe), nunca por `inicio`.
 *  - "Não pode errar": a conferência e a gravação acontecem numa trava do banco por cliente, então duas
 *    reservas ao mesmo tempo nunca passam da lotação. Reserva de TESTE (conversa de teste) não ocupa lugar.
 */

export const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;
/** `abre` = quando a casa abre (o lembrete conta a partir dela); `fecha` = até que horas a IA aceita reserva para o próprio dia. */
export type Janela = { abre: string; fecha: string };
export type ConfigReservas = {
  ligado: boolean;
  /** Só teste: a IA reserva na Conversa de teste e no grupo "Fale com a IA", nunca com clientes de verdade. */
  soTeste: boolean;
  /** Um por dia da semana (0 = domingo). null = não aceita reserva nesse dia. */
  dias: (Janela | null)[];
  /** Limite PADRÃO de pessoas por noite. */
  lugares: number;
  /** Limite próprio de cada dia da semana (0 = domingo); null = segue o padrão (22/12/2026). */
  lugaresSemana: (number | null)[];
  /** Limite só de uma data (AAAA-MM-DD). Vence o do dia da semana e o padrão. */
  lugaresData: Record<string, number>;
  maxPorReserva: number;
  /** Quantos minutos antes de `fecha` a IA para de aceitar reserva para o dia. */
  antecedenciaMin: number;
  diasAFrente: number;
  /** Lembrete no WhatsApp do cliente, horas antes de a casa abrir (0 = sem lembrete). */
  lembreteHoras: number;
  lembreteTexto: string;
  /** Dias fechados para reserva (AAAA-MM-DD). */
  fechados: string[];
  /** Restaurante: a aba Agenda some (admin e painel do cliente) e a Reservas fica no lugar dela. */
  semAgenda: boolean;
  /**
   * BISTRÔ, que é a sacada (23/12/2026, Rock's): parte da casa com limite próprio de RESERVAS por noite
   * (não de pessoas; 0 = domingo; null = sem limite próprio) e hora própria até quando a mesa fica guardada. null = a casa não tem.
   */
  bistro: { semana: (number | null)[]; ate: string } | null;
  /** As mesas da casa, como a pessoa escreveu: "1 a 20 (4 lugares), 21 a 30 (6)" (26/12/2026). Vazio = não informado: a IA não sugere número. */
  mesas: string;
  /**
   * SÓ LEITURA (24/12/2026): dias abertos fora do padrão, vindos das Datas especiais do cliente
   * (src/lib/datas-especiais.ts). Nesse dia vale esta janela, e não a do dia da semana. Nunca é salvo aqui.
   */
  extras?: Record<string, Janela>;
  /** SÓ LEITURA (31/12/2026): dias "Fechado neste dia" das Datas especiais. Nunca é salvo aqui. */
  fechadosDatas?: string[];
};

/** Alguém fechou este dia (na aba Reservas ou nas Datas especiais). */
export const fecharamODia = (cfg: Pick<ConfigReservas, "fechados" | "fechadosDatas">, dia: string) => cfg.fechados.includes(dia) || !!cfg.fechadosDatas?.includes(dia);

/** Janela de reservas de um dia (AAAA-MM-DD): a da data especial, senão a do dia da semana; null = não aceita. */
export function janelaDoDia(cfg: Pick<ConfigReservas, "dias" | "extras" | "fechadosDatas">, dia: string): Janela | null {
  if (cfg.fechadosDatas?.includes(dia)) return null;
  return cfg.extras?.[dia] ?? cfg.dias[new Date(`${dia}T12:00:00Z`).getUTCDay()] ?? null;
}

/** Com reservas ligadas e agenda desligada: a regra "você não marca horários" não pode barrar reserva de mesa. */
export const BLOCO_SEM_AGENDA_COM_RESERVA =
  "Agenda: você NÃO marca, remarca, cancela nem confirma horários de atendimento, e não diz que vai agendar; se a pessoa quiser agendar um atendimento, diga que alguém da equipe vai cuidar disso. RESERVA DE MESA é diferente e é permitida: siga o bloco RESERVAS DE MESA.";

export const LEMBRETE_PADRAO = "Oi, {nome}! Passando para lembrar da sua reserva {quando}, mesa para {pessoas}, na {empresa}. Até lá! Se precisar mudar ou cancelar, é só responder aqui.";
export const RESERVAS_PADRAO: ConfigReservas = {
  ligado: false,
  soTeste: false,
  dias: Array.from({ length: 7 }, () => ({ abre: "18:00", fecha: "23:00" })),
  lugares: 60,
  lugaresSemana: Array.from({ length: 7 }, () => null),
  lugaresData: {},
  maxPorReserva: 20,
  antecedenciaMin: 60,
  diasAFrente: 30,
  lembreteHoras: 0, // 23/12/2026 (Matheus): só manda lembrete quem ligar
  lembreteTexto: LEMBRETE_PADRAO,
  fechados: [],
  semAgenda: false,
  bistro: null,
  mesas: "",
};

const chaveCfg = (clinicaId: string) => `reservas:${clinicaId}`;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const LUGARES_MAX = 5000;
const limiteValido = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= LUGARES_MAX;
const minutosDe = (h: string) => +h.slice(0, 2) * 60 + +h.slice(3, 5);

export type MesaDaCasa = { numero: number; lugares: number | null };
/** "1 a 20 (4 lugares), 21, 22 (6)" → a lista de mesas. Erro em português se um pedaço não der para entender. */
export function lerListaMesas(texto: string): MesaDaCasa[] {
  const l = new Map<number, MesaDaCasa>();
  for (const p of texto.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)) {
    const m = /^(?:mesas?\s*)?(\d{1,3})(?:\s*(?:a|até|ate|-)\s*(\d{1,3}))?(?:\s*\(\s*(\d{1,3})\s*(?:lugar(?:es)?|pessoas?)?\s*\))?$/i.exec(p);
    const [de, ate] = m ? [+m[1], +(m[2] ?? m[1])] : [1, 0];
    if (!m || ate < de) throw new Error(`Mesas da casa: não entendi "${p.slice(0, 40)}". Escreva assim: 1 a 20 (4 lugares), 21 a 30 (6 lugares).`);
    for (let n = de; n <= ate; n++) l.set(n, { numero: n, lugares: m[3] ? +m[3] : null });
  }
  return [...l.values()].sort((a, b) => a.numero - b.numero);
}

/** Confere e arruma a configuração (erro em português se algo não serve). */
export function validarConfig(c: Partial<ConfigReservas>): ConfigReservas {
  const n = (v: unknown, padrao: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : padrao);
  const cfg: ConfigReservas = {
    ligado: c.ligado === true,
    soTeste: c.soTeste === true && c.ligado !== true,
    dias: Array.from({ length: 7 }, (_, i) => {
      const d = c.dias?.[i];
      if (!d) return null;
      if (!HORA.test(d.abre) || !HORA.test(d.fecha)) throw new Error(`Horário inválido na ${DIAS_SEMANA[i]}: use HH:MM (ex.: 19:00).`);
      if (minutosDe(d.fecha) <= minutosDe(d.abre)) throw new Error(`Na ${DIAS_SEMANA[i]}, a hora de parar de aceitar reserva precisa ser depois da hora de abrir.`);
      return { abre: d.abre, fecha: d.fecha };
    }),
    lugares: n(c.lugares, RESERVAS_PADRAO.lugares),
    lugaresSemana: Array.from({ length: 7 }, (_, i) => {
      const v = c.lugaresSemana?.[i] ?? null;
      if (v !== null && !limiteValido(v)) throw new Error(`Limite de ${DIAS_SEMANA[i]}: um número de 1 a 5.000, ou vazio para seguir o padrão.`);
      return v;
    }),
    lugaresData: Object.fromEntries(
      Object.entries(c.lugaresData ?? {})
        .filter(([d]) => DIA.test(d))
        .map(([d, v]) => {
          if (!limiteValido(v)) throw new Error("Limite do dia: um número de 1 a 5.000, ou vazio para seguir o padrão.");
          return [d, v] as const;
        })
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-200),
    ),
    maxPorReserva: n(c.maxPorReserva, RESERVAS_PADRAO.maxPorReserva),
    antecedenciaMin: n(c.antecedenciaMin, RESERVAS_PADRAO.antecedenciaMin),
    diasAFrente: n(c.diasAFrente, RESERVAS_PADRAO.diasAFrente),
    lembreteHoras: n(c.lembreteHoras, RESERVAS_PADRAO.lembreteHoras),
    lembreteTexto: (c.lembreteTexto ?? LEMBRETE_PADRAO).trim().slice(0, 600) || LEMBRETE_PADRAO,
    fechados: [...new Set((c.fechados ?? []).filter((d) => DIA.test(d)))].sort().slice(-200),
    semAgenda: c.semAgenda === true,
    bistro: null,
    mesas: (typeof c.mesas === "string" ? c.mesas : "").replace(/\s+/g, " ").trim().slice(0, 1000),
  };
  lerListaMesas(cfg.mesas);
  if (c.bistro?.semana?.some((v) => v !== null)) {
    const semana = Array.from({ length: 7 }, (_, i) => c.bistro!.semana[i] ?? null);
    semana.forEach((v, i) => {
      if (v !== null && !limiteValido(v)) throw new Error(`Bistrô, ${DIAS_SEMANA[i]}: um número de 1 a 5.000, ou vazio para não ter limite próprio.`);
    });
    if (!HORA.test(c.bistro.ate)) throw new Error("Bistrô: diga até que horas a mesa fica guardada (ex.: 18:30).");
    cfg.bistro = { semana, ate: c.bistro.ate };
  }
  if (cfg.lugares < 1 || cfg.lugares > LUGARES_MAX) throw new Error("Lugares por noite (padrão): de 1 a 5.000.");
  if (cfg.maxPorReserva < 1 || cfg.maxPorReserva > LUGARES_MAX) throw new Error("Diga até quantas pessoas a IA reserva sozinha: um número de 1 a 5.000 (não pode ficar vazio).");
  if (cfg.antecedenciaMin < 0 || cfg.antecedenciaMin > 7 * 24 * 60) throw new Error("A antecedência vai de 0 a 7 dias.");
  if (cfg.diasAFrente < 1 || cfg.diasAFrente > 365) throw new Error("Aceitar reservas de 1 a 365 dias à frente.");
  if (cfg.lembreteHoras < 0 || cfg.lembreteHoras > 72) throw new Error("O lembrete vai de 0 (sem lembrete) a 72 horas antes.");
  if ((cfg.ligado || cfg.soTeste) && !cfg.dias.some(Boolean)) throw new Error("Marque pelo menos um dia que aceita reserva.");
  return cfg;
}

/**
 * Quem está pedindo: false = cliente de verdade; true = teste pelo WhatsApp ou pela aba IA (vale no "Só
 * teste"); "sempre" = o teste da aba Reservas, que funciona até com tudo desligado.
 */
export type Simulacao = boolean | "sempre";
export const iaReserva = (cfg: ConfigReservas, simulacao: Simulacao = false) => cfg.ligado || simulacao === "sempre" || (simulacao && cfg.soTeste);

export async function lerConfigReservas(db: Db, clinicaId: string): Promise<ConfigReservas> {
  const cfg = await lerConfigReservasSalva(db, clinicaId);
  const { janelasDeReserva, lerDatasEspeciais } = await import("./datas-especiais");
  const datas = await lerDatasEspeciais(db, clinicaId);
  const extras = janelasDeReserva(datas, cfg.dias);
  const fechadosDatas = datas.filter((d) => d.tipo === "fechado").map((d) => d.data);
  return { ...cfg, ...(Object.keys(extras).length ? { extras } : {}), ...(fechadosDatas.length ? { fechadosDatas } : {}) };
}

async function lerConfigReservasSalva(db: Db, clinicaId: string): Promise<ConfigReservas> {
  const [r] = await db.select({ valor: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chaveCfg(clinicaId)));
  if (!r) return { ...RESERVAS_PADRAO, dias: [...RESERVAS_PADRAO.dias] };
  try {
    return validarConfig({ ...RESERVAS_PADRAO, ...(r.valor as Partial<ConfigReservas>) });
  } catch {
    return { ...RESERVAS_PADRAO, ...(r.valor as Partial<ConfigReservas>) } as ConfigReservas;
  }
}

export async function salvarConfigReservas(db: Db, adminId: string | null, clinicaId: string, c: Partial<ConfigReservas>) {
  const cfg = validarConfig(c);
  await db
    .insert(preferencias)
    .values({ chave: chaveCfg(clinicaId), valor: cfg, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: cfg, atualizadoEm: new Date(), atualizadoPor: adminId } });
  await registrarAuditoria(db, { adminId, acao: "reservas.config", alvo: clinicaId, depois: cfg, sucesso: true });
  avisarTelaMudou();
  return cfg;
}

/**
 * Troca a Agenda pela Reservas neste cliente (ou volta). Ao trocar, a IA também para de marcar horários
 * comuns: a aba que liga e desliga isso some. Nada é apagado (Google conectado, serviços, horários).
 */
export async function trocarAgendaPorReservas(db: Db, adminId: string | null, clinicaId: string, trocar: boolean) {
  const cfg = await lerConfigReservas(db, clinicaId);
  if (trocar) await db.update(clinicaIa).set({ agendaLigada: false }).where(eq(clinicaIa.clinicaId, clinicaId));
  return salvarConfigReservas(db, adminId, clinicaId, { ...cfg, semAgenda: trocar });
}

/** Até que horas a IA aceita reserva para o próprio dia (já tirando a antecedência); null = só até a véspera. */
export function limiteNoDia(cfg: { antecedenciaMin?: number }, j: Janela): string | null {
  const m = minutosDe(j.fecha) - (cfg.antecedenciaMin ?? 0);
  return m < 0 ? null : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "segunda a domingo (no próprio dia, até as 20:00)" (junta os dias seguidos iguais; começa na segunda). */
export function resumoDiasReserva(cfg: Pick<ConfigReservas, "dias"> & { antecedenciaMin?: number }): string {
  const grupos: { de: number; ate: number; hora: string }[] = [];
  [1, 2, 3, 4, 5, 6, 0].forEach((d, i) => {
    const j = cfg.dias[d];
    if (!j) return;
    const ate = limiteNoDia(cfg, j);
    const hora = ate ? `no próprio dia, até as ${ate}` : "só até a véspera";
    const g = grupos[grupos.length - 1];
    if (g && g.hora === hora && g.ate === i - 1) g.ate = i;
    else grupos.push({ de: i, ate: i, hora });
  });
  const nome = (i: number) => DIAS_SEMANA[(i + 1) % 7];
  return grupos.map((g) => `${nome(g.de)}${g.ate === g.de ? "" : `${g.ate === g.de + 1 ? " e" : " a"} ${nome(g.ate)}`} (${g.hora})`).join(" · ") || "Nenhum dia aceita reserva";
}

/**
 * Os campos da tela como texto (23/12/2026). Vão junto, escondidos, no envio: assim o servidor sabe o que
 * a pessoa MUDOU de verdade e não desfaz, com uma tela velha, o que o outro painel salvou.
 */
export function camposDaConfig(cfg: ConfigReservas): Record<string, string> {
  const t = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  const c: Record<string, string> = {
    maxPorReserva: t(cfg.maxPorReserva),
    antecedenciaH: t(cfg.antecedenciaMin / 60),
    diasAFrente: t(cfg.diasAFrente),
    lembreteHoras: t(cfg.lembreteHoras),
    lembreteTexto: cfg.lembreteTexto,
    lugares: t(cfg.lugares),
    bistro_ate: t(cfg.bistro?.ate ?? "18:30"),
    mesas: cfg.mesas,
  };
  for (let i = 0; i < 7; i++) {
    c[`d${i}_abre`] = t(cfg.dias[i]?.abre);
    c[`d${i}_fecha`] = t(cfg.dias[i]?.fecha);
    c[`limite_${i}`] = t(cfg.lugaresSemana[i]);
    c[`bistro_${i}`] = t(cfg.bistro?.semana[i]);
  }
  return c;
}

/** Fecha (ou reabre) um dia para reservas: tela e grupo ("fechar sexta"). */
export async function fecharDia(db: Db, adminId: string | null, clinicaId: string, dia: string, fechar: boolean) {
  if (!DIA.test(dia)) throw new Error("Dia inválido.");
  const cfg = await lerConfigReservas(db, clinicaId);
  const fechados = fechar ? [...cfg.fechados, dia] : cfg.fechados.filter((d) => d !== dia);
  return salvarConfigReservas(db, adminId, clinicaId, { ...cfg, fechados });
}

/** Limite só desta data (null = volta a seguir o dia da semana ou o padrão). */
export async function definirLimiteDoDia(db: Db, adminId: string | null, clinicaId: string, dia: string, limite: number | null) {
  if (!DIA.test(dia)) throw new Error("Dia inválido.");
  const cfg = await lerConfigReservas(db, clinicaId);
  const lugaresData = { ...cfg.lugaresData };
  if (limite === null) delete lugaresData[dia];
  else lugaresData[dia] = limite;
  return salvarConfigReservas(db, adminId, clinicaId, { ...cfg, lugaresData });
}

// ── datas no horário do cliente ──

const local = (d: Date, fuso?: string) => new Date(d.getTime() - fusoMs(fuso));
export const diaDe = (d: Date, fuso?: string) => local(d, fuso).toISOString().slice(0, 10);
/** O dia da reserva (AAAA-MM-DD) como vai para a coluna `inicio`: sempre 12:00, uma hora só interna. */
export const inicioDoDia = (dia: string, fuso?: string) => lerInicio(`${dia} 12:00`, fuso);
const semanaDe = (dia: string) => new Date(`${dia}T12:00:00Z`).getUTCDay();
export const somarDia = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Quantas pessoas cabem neste dia: o limite da data, senão o do dia da semana, senão o padrão. */
export const lugaresDoDia = (cfg: Pick<ConfigReservas, "lugares" | "lugaresSemana" | "lugaresData">, dia: string) => cfg.lugaresData[dia] ?? cfg.lugaresSemana[semanaDe(dia)] ?? cfg.lugares;
/** "sex 19/12" */
export const diaLegivel = (dia: string) => `${DIAS_SEMANA[semanaDe(dia)].slice(0, 3)} ${dia.slice(8)}/${dia.slice(5, 7)}`;
export const pessoasTxt = (n: number) => `${n} ${n === 1 ? "pessoa" : "pessoas"}`;

// ── conferência (pura, testada em reservas.test.ts) ──

/** A noite não comporta mais estas pessoas: dia cheio = resposta do limite; poucos lugares = responsável (23/12/2026). */
export class SemLugar extends Error {
  constructor(
    mensagem: string,
    readonly ocupados: number,
    readonly limite: number,
  ) {
    super(mensagem);
  }
}

/** A reserva é no bistrô (sacada)? Fica escrito na observação ("Bistrô"); "não quer sacada" não conta. */
export const ehBistro = (obs: string | null | undefined) => {
  const t = (obs ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return /bistro|sacada/.test(t) && !/\b(nao|sem|exceto|menos|fora d[ao])\b[^.,;]{0,20}(bistro|sacada)/.test(t);
};
export const limiteBistro = (cfg: Pick<ConfigReservas, "bistro">, dia: string) => cfg.bistro?.semana[semanaDe(dia)] ?? null;
/** Quantas RESERVAS ativas são no bistrô (o limite é de reservas, não de pessoas). */
export const reservasNoBistro = (l: Reserva[], exceto?: string) => l.filter((r) => r.id !== exceto && (r.status === "confirmada" || r.status === "chegou") && ehBistro(r.obs)).length;

/**
 * NÚMERO DA MESA (26/12/2026, caso real da Rock's: "reserve a mesa 31"). Fica escrito na observação
 * ("Mesa 31 · aniversário"), então aparece na tela, nos avisos e no Google. "Mesa para 4", "mesa 4 pessoas",
 * "mesa 20h" e "não quero a mesa 31" não são número de mesa.
 */
const MESA_NA_OBS = /(?<!(?:^|[^\p{L}])(?:não|nao|sem|exceto|menos)(?=[^\p{L}])[^.,;·]{0,20})(?<!\p{L})(?:mesa\s*(?:n[uú]mero|n[ºo°]?\.?|#)?\s*(\d{1,3})|mesas\s*(?:n[uú]meros?|n[ºo°]?\.?|#)?\s*(\d{1,3}(?:\s*(?:,|e)\s*\d{1,3})*))(?![\d\p{L}:/])(?!\s*(?:pessoas?|pess|pax|lugares|cadeiras|adultos?|crianças?|criancas?)(?!\p{L}))/giu;
/** Os números de mesa escritos na observação, sem repetir. */
export const mesasDe = (obs: string | null | undefined) => [...new Set([...(obs ?? "").matchAll(MESA_NA_OBS)].flatMap((m) => (m[1] ?? m[2]).match(/\d+/g)!.map((n) => String(+n))))];
export const mesasTxt = (l: string[]) => (l.length > 1 ? `mesas ${l.slice(0, -1).join(", ")} e ${l.at(-1)}` : `mesa ${l[0]}`);
/** A observação com estes números de mesa na frente (troca os que já estavam; lista vazia = tira o número). */
export function comMesas(mesas: string[], obs: string) {
  const resto = semHoraAConfirmar(obs).replace(MESA_NA_OBS, "").replace(/\s{2,}/g, " ").replace(/^[\s·,;.-]+|[\s·,;-]+$/g, "");
  const m = mesas.length ? mesasTxt(mesas) : "";
  return [m && m[0].toUpperCase() + m.slice(1), resto].filter(Boolean).join(" · ");
}
/** As mesas pedidas nesta observação que outra reserva ativa do mesmo dia já tem. */
export const mesasOcupadas = (l: Reserva[], obs: string, exceto?: string) => {
  const dadas = new Set(l.filter((r) => r.id !== exceto && (r.status === "confirmada" || r.status === "chegou")).flatMap((r) => mesasDe(r.obs)));
  return mesasDe(obs).filter((n) => dadas.has(n));
};
/** Mesma mesa, ou uma das duas sem número. Números diferentes = são duas reservas ("mais uma mesa, a 32"). */
export const mesmaMesa = (a: string, b: string) => !mesasDe(a).length || !mesasDe(b).length || mesasDe(a).join() === mesasDe(b).join();
/**
 * Só para a IA: ela não dá a mesma mesa a duas pessoas (a equipe pode: sabe quem sai e quem chega) nem uma
 * mesa que a casa não tem. O erro já traz até 3 mesas livres perto da pedida, em que o grupo cabe.
 */
async function erroDaMesa(db: Db, clinicaId: string, cfg: ConfigReservas, d: { dia: string; obs: string; pessoas: number; teste: boolean }, fuso: string | undefined, exceto?: string) {
  const pedidas = mesasDe(d.obs);
  if (!pedidas.length) return null;
  const l = await reservasDoDia(db, clinicaId, d.dia, fuso);
  if (d.teste) l.push(...(await reservasDoDia(db, clinicaId, d.dia, fuso, true)));
  const casa = lerListaMesas(cfg.mesas);
  const dadas = mesasOcupadas(l, d.obs, exceto);
  const semEssa = casa.length ? pedidas.filter((n) => !casa.some((m) => m.numero === +n)) : [];
  if (!dadas.length && !semEssa.length) return null;
  const motivo = dadas.length ? `${mesasTxt(dadas).replace(/^m/, "M")}: já reservada para outra pessoa em ${diaLegivel(d.dia)}, não pode ser dada de novo.` : `${mesasTxt(semEssa).replace(/^m/, "M")}: esse número não existe na casa.`;
  const livres = casa
    .filter((m) => !pedidas.includes(String(m.numero)) && (m.lugares === null || m.lugares >= d.pessoas) && !mesasOcupadas(l, `mesa ${m.numero}`, exceto).length)
    .sort((a, b) => (a.lugares ?? 0) - (b.lugares ?? 0) || Math.abs(a.numero - +pedidas[0]) - Math.abs(b.numero - +pedidas[0]))
    .slice(0, 3)
    .map((m) => m.numero);
  return `${motivo} ${livres.length ? `Sugira à pessoa uma destas mesas livres nesse dia: ${livres.join(", ")}.` : "Pergunte se ela quer outro número ou se a equipe escolhe a mesa."}`;
}

/** Limite do bistrô: null = pode. "Mesa guardada até" é só um aviso que a IA dá ao cliente (26/12/2026). */
export function conferirBistro(cfg: ConfigReservas, dia: string, feitas: number): string | null {
  if (!cfg.bistro) return null;
  const limite = limiteBistro(cfg, dia);
  if (limite === null || feitas < limite) return null;
  return `As reservas do bistrô (sacada) já estão completas em ${diaLegivel(dia)}. Ofereça outro lugar do salão.`;
}
async function erroDoBistro(db: Db, clinicaId: string, cfg: ConfigReservas, d: { inicio: Date; obs: string }, fuso: string | undefined, exceto?: string) {
  if (!cfg.bistro || !ehBistro(d.obs)) return null;
  const dia = diaDe(d.inicio, fuso);
  return conferirBistro(cfg, dia, reservasNoBistro(await reservasDoDia(db, clinicaId, dia, fuso), exceto));
}

/** Só a lotação: a frase do erro, ou null se cabe. */
function faltaLugar(cfg: ConfigReservas, dia: string, pessoas: number, ocupados: number): string | null {
  const livres = lugaresDoDia(cfg, dia) - ocupados;
  if (pessoas <= livres) return null;
  return livres <= 0 ? `${diaLegivel(dia)} está lotado.` : `${diaLegivel(dia)} só tem ${pessoasTxt(livres)} livres (pediram ${pessoas}).`;
}
/** O erro certo para lançar: SemLugar quando o motivo é a lotação. */
const erroDaReserva = (erro: string, cfg: ConfigReservas, dia: string, pessoas: number, ocupados: number) =>
  erro === faltaLugar(cfg, dia, pessoas, ocupados) ? new SemLugar(erro, ocupados, lugaresDoDia(cfg, dia)) : new Error(erro);

/** Já passou da hora de a IA aceitar reserva para este dia (`fecha` menos a antecedência)? */
export function encerrou(cfg: Pick<ConfigReservas, "dias" | "extras" | "antecedenciaMin">, dia: string, agora: Date, fuso?: string) {
  const j = janelaDoDia(cfg, dia);
  return !!j && agora.getTime() + cfg.antecedenciaMin * 60_000 > lerInicio(`${dia} ${j.fecha}`, fuso)!.getTime();
}

/**
 * Erro em português se a reserva não pode ser feita; null se pode. Só o DIA de `inicio` importa. `ocupados` =
 * pessoas já reservadas no dia (sem esta). `equipe` = quem reserva é a casa: a hora de encerrar é só para a IA.
 */
export function conferirReserva(cfg: ConfigReservas, inicio: Date, pessoas: number, ocupados: number, agora: Date, fuso?: string, equipe = false): string | null {
  if (!cfg.ligado) return "As reservas estão desligadas para esta empresa.";
  if (!Number.isInteger(pessoas) || pessoas < 1) return "Diga quantas pessoas (um número de 1 para cima).";
  if (pessoas > cfg.maxPorReserva) return `Reserva pelo sistema vai até ${pessoasTxt(cfg.maxPorReserva)}. Para mais, a equipe precisa combinar direto.`;
  const dia = diaDe(inicio, fuso);
  if (dia < diaDe(agora, fuso)) return "Esse dia já passou.";
  if (dia > somarDia(diaDe(agora, fuso), cfg.diasAFrente)) return `Só dá para reservar até ${cfg.diasAFrente} dias à frente.`;
  if (fecharamODia(cfg, dia)) return `${diaLegivel(dia)} está fechado para reservas.`;
  const j = janelaDoDia(cfg, dia);
  if (!j) return `Não aceitamos reserva na ${DIAS_SEMANA[semanaDe(dia)]}.`;
  if (!equipe && encerrou(cfg, dia, agora, fuso)) return `As reservas para ${diaLegivel(dia)} já encerraram.`;
  return faltaLugar(cfg, dia, pessoas, ocupados);
}

// ── leitura ──

const ATIVAS = ["confirmada", "chegou"] as const;
export type Reserva = typeof reservas.$inferSelect;

/** Pessoas reservadas por dia (só reservas de verdade e ativas), de `de` até `ate`. */
export async function ocupacaoPorDia(db: Db, clinicaId: string, de: Date, ate: Date, fuso?: string, exceto?: string) {
  const l = await db
    .select({ inicio: reservas.inicio, pessoas: reservas.pessoas })
    .from(reservas)
    .where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.teste, false), inArray(reservas.status, [...ATIVAS]), gte(reservas.inicio, de), lt(reservas.inicio, ate), exceto ? ne(reservas.id, exceto) : undefined));
  const m = new Map<string, number>();
  for (const r of l) m.set(diaDe(r.inicio, fuso), (m.get(diaDe(r.inicio, fuso)) ?? 0) + r.pessoas);
  return m;
}

/** Limites (em UTC) de um dia no horário do cliente. */
export function limitesDoDia(dia: string, fuso?: string) {
  const de = lerInicio(`${dia} 00:00`, fuso)!;
  return { de, ate: new Date(de.getTime() + 86_400_000) };
}

/** O que a importação escrevia quando a linha vinha sem hora: sem horário na reserva, não quer dizer mais nada. */
export const semHoraAConfirmar = (obs: string) => obs.replace(/^horário a confirmar( · )?/, "");

/** As reservas DE VERDADE do dia, na ordem em que foram feitas (22/12/2026: as de teste ficam só no teste, nunca na lista da tela). */
export async function reservasDoDia(db: Db, clinicaId: string, dia: string, fuso?: string, teste = false): Promise<Reserva[]> {
  const { de, ate } = limitesDoDia(dia, fuso);
  const l = await db.select().from(reservas).where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.teste, teste), gte(reservas.inicio, de), lt(reservas.inicio, ate))).orderBy(asc(reservas.criadoEm));
  return l.map((r) => ({ ...r, obs: semHoraAConfirmar(r.obs) }));
}

/** Reservas ativas de hoje em diante de um contato (a próxima primeiro). A de hoje vale até o fim do dia. */
export async function reservasDoContato(db: Db, clinicaId: string, contatoId: string, agora: Date) {
  const { fuso } = await fusoEEmpresa(db, clinicaId);
  return db
    .select()
    .from(reservas)
    .where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.contatoId, contatoId), eq(reservas.status, "confirmada"), gte(reservas.inicio, limitesDoDia(diaDe(agora, fuso), fuso).de)))
    .orderBy(asc(reservas.inicio), asc(reservas.criadoEm));
}

/** Uma reserva ativa pelo código (a mais próxima, se houver mais de uma com o mesmo). */
export async function reservaPorCodigo(db: Db, clinicaId: string, codigo: string, agora: Date) {
  const [r] = await db
    .select()
    .from(reservas)
    .where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.codigo, codigo), inArray(reservas.status, [...ATIVAS]), gte(reservas.inicio, new Date(agora.getTime() - 24 * 3600_000))))
    .orderBy(asc(reservas.inicio))
    .limit(1);
  return r ?? null;
}

async function fusoEEmpresa(db: Db, clinicaId: string) {
  const [x] = await db.select({ fuso: clinicaIa.agendaFuso, nome: clinicas.nome }).from(clinicas).leftJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id)).where(eq(clinicas.id, clinicaId));
  return { fuso: x?.fuso ?? undefined, empresa: x?.nome ?? "" };
}

/** Disponibilidade dos próximos dias, em texto (para a IA e para o grupo). */
export async function textoDisponibilidade(db: Db, clinicaId: string, agora: Date, dias = 14, soDia?: string) {
  const cfg = await lerConfigReservas(db, clinicaId);
  const { fuso } = await fusoEEmpresa(db, clinicaId);
  const hoje = diaDe(agora, fuso);
  const lista = soDia ? [soDia] : Array.from({ length: Math.min(dias, cfg.diasAFrente + 1) }, (_, i) => somarDia(hoje, i));
  const { de } = limitesDoDia(lista[0], fuso);
  const { ate } = limitesDoDia(lista.at(-1)!, fuso);
  const ocup = await ocupacaoPorDia(db, clinicaId, de, ate, fuso);
  const noBistro = new Map<string, number>();
  if (cfg.bistro)
    for (const r of await db.select().from(reservas).where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.teste, false), gte(reservas.inicio, de), lt(reservas.inicio, ate))))
      noBistro.set(diaDe(r.inicio, fuso), (noBistro.get(diaDe(r.inicio, fuso)) ?? 0) + reservasNoBistro([r]));
  return lista.map((dia) => {
    if (cfg.fechados.includes(dia) || !janelaDoDia(cfg, dia)) return `${diaLegivel(dia)}: fechado para reservas`;
    if (encerrou(cfg, dia, agora, fuso)) return `${diaLegivel(dia)} (${dia}): encerrado, não aceita mais reserva para este dia`;
    const livres = Math.max(0, lugaresDoDia(cfg, dia) - (ocup.get(dia) ?? 0));
    const lim = limiteBistro(cfg, dia);
    const bistro = lim === null ? null : Math.max(0, lim - (noBistro.get(dia) ?? 0));
    return `${diaLegivel(dia)} (${dia}): ${livres > 0 ? `${pessoasTxt(livres)} livres` : "LOTADO"}${bistro === null ? "" : bistro > 0 && livres > 0 ? ` (bistrô: mais ${bistro === 1 ? "1 reserva" : `${bistro} reservas`})` : " (bistrô completo)"}`;
  });
}

// ── escrita ──

export type DadosReserva = {
  acao: "nova" | "alterada" | "cancelada";
  reservaId: string;
  codigo: string;
  inicio: string;
  pessoas: number;
  nome: string;
  telefone: string;
  obs: string;
  teste: boolean;
  origem: Reserva["origem"];
  motivo?: string;
  antes?: { inicio: string; pessoas: number };
  anotadaPor?: string;
  /** Quem pediu a mudança no grupo (30/12/2026). */
  mudadaPor?: string;
  /** Quem mudou ou cancelou foi o cliente, falando com a IA (`origem` é de quem CRIOU a reserva). */
  porIa?: boolean;
};

export const dadosDe = (r: Reserva, acao: DadosReserva["acao"], extra: Partial<DadosReserva> = {}): DadosReserva => ({
  acao,
  reservaId: r.id,
  codigo: r.codigo,
  inicio: r.inicio.toISOString(),
  pessoas: r.pessoas,
  nome: r.nome,
  telefone: r.telefone,
  obs: semHoraAConfirmar(r.obs),
  teste: r.teste,
  origem: r.origem,
  ...extra,
});

/** Uma reserva de cada vez por cliente: a conferência da lotação e a gravação não se atropelam. */
async function comTrava<T>(db: Db, clinicaId: string, fazer: (tx: Db) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`reservas:${clinicaId}`}))`);
    return fazer(tx as unknown as Db);
  });
}

async function codigoLivre(db: Db, clinicaId: string, agora: Date) {
  const usados = new Set(
    (await db.select({ c: reservas.codigo }).from(reservas).where(and(eq(reservas.clinicaId, clinicaId), gte(reservas.inicio, new Date(agora.getTime() - 2 * 86_400_000))))).map((x) => x.c),
  );
  for (let i = 0; i < 50; i++) {
    const c = String(randomInt(1000, 10000));
    if (!usados.has(c)) return c;
  }
  return String(randomInt(1000, 10000));
}

/** A conversa do WhatsApp deste telefone neste cliente (para o lembrete de reserva feita na tela). */
async function conversaDoTelefone(db: Db, clinicaId: string, telefone: string) {
  if (!telefone) return null;
  const [c] = await db
    .select({ id: conversas.id, contatoId: contatos.id })
    .from(conversas)
    .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
    .where(and(eq(conversas.clinicaId, clinicaId), eq(contatos.telefone, telefone)))
    .orderBy(desc(conversas.iniciadaEm))
    .limit(1);
  return c ?? null;
}

export function textoDoLembreteReserva(modelo: string, r: Pick<Reserva, "nome" | "inicio" | "pessoas">, empresa: string, fuso?: string) {
  const primeiro = r.nome.trim().split(/\s+/)[0] || "tudo bem";
  return modelo
    .replaceAll("{nome}", primeiro)
    .replaceAll("{quando}", quandoNoGrupo(r.inicio, fuso))
    .replaceAll("{pessoas}", pessoasTxt(r.pessoas))
    .replaceAll("{empresa}", empresa || "nossa casa");
}

async function agendarLembreteReserva(db: Db, cfg: ConfigReservas, r: Reserva, agora: Date) {
  if (r.teste || !cfg.lembreteHoras || !r.conversaId || r.status !== "confirmada") return null;
  const { fuso, empresa } = await fusoEEmpresa(db, r.clinicaId);
  // a reserva não tem hora: o lembrete conta a partir da hora em que a casa abre nesse dia
  const dia = diaDe(r.inicio, fuso);
  const abre = lerInicio(`${dia} ${janelaDoDia(cfg, dia)?.abre ?? "18:00"}`, fuso)!;
  const quando = new Date(abre.getTime() - cfg.lembreteHoras * 3600_000);
  if (quando.getTime() < agora.getTime() + 30 * 60_000) return null; // feita em cima da hora: sem lembrete
  const [e] = await db
    .insert(enviosIa)
    .values({
      clinicaId: r.clinicaId,
      conversaId: r.conversaId,
      mensagemId: null,
      ordem: 0,
      texto: textoDoLembreteReserva(cfg.lembreteTexto, r, empresa, fuso),
      iniciarEm: quando,
      digitarMs: 2_500,
      modelo: { tipo: "lembrete", variaveis: [r.nome.trim().split(/\s+/)[0] || "tudo bem", `reserva de mesa para ${pessoasTxt(r.pessoas)}`, quandoNoGrupo(r.inicio, fuso), empresa || "nossa empresa"] },
    })
    .returning({ id: enviosIa.id });
  return e?.id ?? null;
}

/** Este envio da fila é o lembrete de uma reserva e a empresa desligou o lembrete depois? Então não sai (23/12/2026). */
export async function lembreteFoiDesligado(db: Db, clinicaId: string, envioId: string) {
  const [r] = await db.select({ id: reservas.id }).from(reservas).where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.lembreteId, envioId))).limit(1);
  return !!r && (await lerConfigReservas(db, clinicaId)).lembreteHoras === 0;
}

async function tirarLembrete(db: Db, id: string | null, motivo: string) {
  if (id) await db.update(enviosIa).set({ status: "cancelada", motivo }).where(and(eq(enviosIa.id, id), eq(enviosIa.status, "pendente")));
}

async function registrarEvento(db: Db, r: Reserva, d: DadosReserva) {
  await db.insert(eventos).values({ clinicaId: r.clinicaId, conversaId: r.conversaId, tipo: "reserva", dados: d });
  pedirAvisosAgora();
}

export type NovaReserva = {
  /** Qualquer momento do dia: só o DIA vale (é gravado com inicioDoDia). */
  inicio: Date;
  pessoas: number;
  nome: string;
  telefone?: string;
  obs?: string;
  contatoId?: string | null;
  conversaId?: string | null;
  origem: Reserva["origem"];
  teste?: boolean;
  /**
   * Reserva que a equipe JÁ combinou com o cliente (ex.: importar as reservas antigas, 21/12/2026): entra
   * mesmo passando do máximo por reserva, da lotação ou fora dos dias. Só não aceita dia que já passou.
   */
  forcar?: boolean;
  /** Sem aviso no grupo de reservas (reservas antigas importadas: a equipe já sabe delas). */
  semAviso?: boolean;
  /** Quem anotou no grupo "Anotar reservas" (22/12/2026): vai no aviso, "✍️ Anotada por: Flávio". */
  anotadaPor?: string;
};

/** Cria a reserva (conferindo as regras e a lotação). Erro em português se não der. */
export async function criarReserva(db: Db, clinicaId: string, d: NovaReserva, o: { adminId?: string | null; agora: Date }): Promise<Reserva> {
  const nome = d.nome.replace(/[\r\n*_~`]+/g, " ").trim().slice(0, 80);
  if (!nome) throw new Error("Falta o nome de quem reserva.");
  const telefone = d.telefone ? (normalizarNumero(d.telefone) ?? d.telefone.replace(/\D/g, "")).slice(0, 20) : "";
  const obs = (d.obs ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 300);
  const cfg = await lerConfigReservas(db, clinicaId);
  const { fuso } = await fusoEEmpresa(db, clinicaId);
  const dia = diaDe(d.inicio, fuso);
  const inicio = inicioDoDia(dia, fuso)!;
  const r = await comTrava(db, clinicaId, async (tx) => {
    const { de, ate } = limitesDoDia(dia, fuso);
    const ocup = (await ocupacaoPorDia(tx, clinicaId, de, ate, fuso)).get(dia) ?? 0;
    const erro = d.forcar
      ? !Number.isInteger(d.pessoas) || d.pessoas < 1
        ? "Diga quantas pessoas (um número de 1 para cima)."
        : dia < diaDe(o.agora, fuso)
          ? "Esse dia já passou."
          : null
      : // o máximo por reserva é só para a IA (21/12/2026): mesa grande quem confirma é a equipe, pelo painel ou pelo grupo
        conferirReserva({ ...cfg, ligado: cfg.ligado || !!d.teste, maxPorReserva: d.origem === "ia" ? cfg.maxPorReserva : LUGARES_MAX }, inicio, d.pessoas, ocup, o.agora, fuso, d.origem !== "ia");
    if (erro) throw d.forcar ? new Error(erro) : erroDaReserva(erro, cfg, dia, d.pessoas, ocup);
    const semBistro = d.forcar ? null : await erroDoBistro(tx, clinicaId, cfg, { inicio, obs }, fuso);
    // mesmo contato, dia, nome e número de pessoas: é a mesma reserva (a IA repetiu), não cria outra
    if (d.contatoId) {
      const igual = (await reservasDoDia(tx, clinicaId, dia, fuso, !!d.teste)).find((x) => x.contatoId === d.contatoId && x.status === "confirmada" && x.pessoas === d.pessoas && mesmoNome(x.nome, nome) && mesmaMesa(x.obs, obs));
      if (igual) return { r: igual, nova: false };
    }
    if (semBistro) throw new Error(semBistro);
    const semMesa = d.origem === "ia" ? await erroDaMesa(tx, clinicaId, cfg, { dia, obs, pessoas: d.pessoas, teste: !!d.teste }, fuso) : null;
    if (semMesa) throw new Error(semMesa);
    const conversa = d.conversaId ? { id: d.conversaId, contatoId: d.contatoId ?? null } : d.teste ? null : await conversaDoTelefone(tx, clinicaId, telefone);
    const [nova] = await tx
      .insert(reservas)
      .values({
        clinicaId,
        contatoId: d.contatoId ?? conversa?.contatoId ?? null,
        conversaId: conversa?.id ?? null,
        inicio,
        pessoas: d.pessoas,
        nome,
        telefone,
        obs,
        origem: d.origem,
        codigo: await codigoLivre(tx, clinicaId, o.agora),
        teste: !!d.teste,
      })
      .returning();
    return { r: nova, nova: true };
  });
  if (!r.nova) return r.r;
  const lembreteId = await agendarLembreteReserva(db, cfg, r.r, o.agora).catch(() => null);
  if (lembreteId) await db.update(reservas).set({ lembreteId }).where(eq(reservas.id, r.r.id));
  if (!d.semAviso) await registrarEvento(db, r.r, dadosDe(r.r, "nova", d.anotadaPor ? { anotadaPor: d.anotadaPor } : {}));
  await registrarAuditoria(db, { adminId: o.adminId ?? null, acao: "reservas.criar", alvo: r.r.id, depois: { ...dadosDe(r.r, "nova") }, sucesso: true });
  await espelharReserva(db, r.r, fuso);
  avisarTelaMudou();
  return { ...r.r, lembreteId };
}

async function reservaDoCliente(db: Db, clinicaId: string, id: string) {
  const [r] = await db.select().from(reservas).where(and(eq(reservas.id, id), eq(reservas.clinicaId, clinicaId)));
  if (!r) throw new Error("Reserva não encontrada.");
  return r;
}

/** Muda o dia, pessoas, nome, telefone ou observação (confere a lotação de novo). */
export async function alterarReserva(
  db: Db,
  clinicaId: string,
  id: string,
  m: { inicio?: Date; pessoas?: number; nome?: string; telefone?: string; obs?: string },
  /** `forcar` = a equipe já combinou (pedido no grupo): vale mesmo passando da lotação, como ao lançar. */
  o: { adminId?: string | null; agora: Date; ia?: boolean; forcar?: boolean; mudadaPor?: string },
): Promise<Reserva> {
  const cfg = await lerConfigReservas(db, clinicaId);
  const { fuso } = await fusoEEmpresa(db, clinicaId);
  const res = await comTrava(db, clinicaId, async (tx) => {
    const atual = await reservaDoCliente(tx, clinicaId, id);
    if (atual.status === "cancelada") throw new Error("Essa reserva foi cancelada. Faça uma nova.");
    // o mesmo dia não é mudança (a reserva antiga fica com a hora que tinha, sem aviso no grupo)
    const inicio = m.inicio && diaDe(m.inicio, fuso) !== diaDe(atual.inicio, fuso) ? inicioDoDia(diaDe(m.inicio, fuso), fuso)! : atual.inicio;
    const pessoas = m.pessoas ?? atual.pessoas;
    const mudouLugar = inicio.getTime() !== atual.inicio.getTime() || pessoas !== atual.pessoas;
    if (mudouLugar) {
      const { de, ate } = limitesDoDia(diaDe(inicio, fuso), fuso);
      const ocup = (await ocupacaoPorDia(tx, clinicaId, de, ate, fuso, atual.id)).get(diaDe(inicio, fuso)) ?? 0;
      // sem o máximo por reserva: a IA confere antes (mesa grande vai para o responsável); a equipe pode tudo
      if (!Number.isInteger(pessoas) || pessoas < 1 || pessoas > LUGARES_MAX) throw new Error(`Diga quantas pessoas (de 1 a ${LUGARES_MAX}).`);
      const erro = o.forcar ? null : conferirReserva({ ...cfg, ligado: cfg.ligado || atual.teste, maxPorReserva: LUGARES_MAX }, inicio, pessoas, ocup, o.agora, fuso, !o.ia);
      if (erro) throw erroDaReserva(erro, cfg, diaDe(inicio, fuso), pessoas, ocup);
    }
    const obsNova = m.obs ?? atual.obs;
    if (!o.forcar && (inicio.getTime() !== atual.inicio.getTime() || !ehBistro(atual.obs))) {
      const erro = await erroDoBistro(tx, clinicaId, cfg, { inicio, obs: obsNova }, fuso, atual.id);
      if (erro) throw new Error(erro);
    }
    if (o.ia && (inicio.getTime() !== atual.inicio.getTime() || mesasDe(obsNova).join() !== mesasDe(atual.obs).join())) {
      const erro = await erroDaMesa(tx, clinicaId, cfg, { dia: diaDe(inicio, fuso), obs: obsNova, pessoas, teste: atual.teste }, fuso, atual.id);
      if (erro) throw new Error(erro);
    }
    const [r] = await tx
      .update(reservas)
      .set({
        inicio,
        pessoas,
        ...(m.nome !== undefined && m.nome.trim() ? { nome: m.nome.replace(/[\r\n*_~`]+/g, " ").trim().slice(0, 80) } : {}),
        ...(m.telefone !== undefined ? { telefone: (normalizarNumero(m.telefone) ?? m.telefone.replace(/\D/g, "")).slice(0, 20) } : {}),
        ...(m.obs !== undefined ? { obs: m.obs.replace(/[\r\n]+/g, " ").trim().slice(0, 300) } : {}),
        atualizadoEm: o.agora,
      })
      .where(eq(reservas.id, id))
      .returning();
    return { atual, r, mudouLugar };
  });
  const { atual, r, mudouLugar } = res;
  let final = r;
  if (r.inicio.getTime() !== atual.inicio.getTime() || r.pessoas !== atual.pessoas) {
    await tirarLembrete(db, atual.lembreteId, "reserva alterada");
    const lembreteId = await agendarLembreteReserva(db, cfg, r, o.agora).catch(() => null);
    [final] = await db.update(reservas).set({ lembreteId }).where(eq(reservas.id, id)).returning();
  }
  const mudouAlgo = mudouLugar || r.nome !== atual.nome || r.obs !== atual.obs || r.telefone !== atual.telefone;
  if (mudouAlgo) {
    await registrarEvento(db, final, dadosDe(final, "alterada", { antes: { inicio: atual.inicio.toISOString(), pessoas: atual.pessoas }, ...(o.ia ? { porIa: true } : {}), ...(o.mudadaPor ? { mudadaPor: o.mudadaPor } : {}) }));
    await registrarAuditoria(db, { adminId: o.adminId ?? null, acao: "reservas.alterar", alvo: id, antes: { inicio: atual.inicio, pessoas: atual.pessoas }, depois: { inicio: final.inicio, pessoas: final.pessoas }, sucesso: true });
    await espelharReserva(db, final, fuso);
    avisarTelaMudou();
  }
  return final;
}

export async function cancelarReserva(db: Db, clinicaId: string, id: string, motivo: string, o: { adminId?: string | null; agora: Date; ia?: boolean }): Promise<Reserva> {
  const atual = await reservaDoCliente(db, clinicaId, id);
  if (atual.status === "cancelada") return atual;
  const [r] = await db.update(reservas).set({ status: "cancelada", motivo: motivo.trim().slice(0, 200) || null, atualizadoEm: o.agora }).where(eq(reservas.id, id)).returning();
  await tirarLembrete(db, atual.lembreteId, "reserva cancelada");
  await registrarEvento(db, r, dadosDe(r, "cancelada", { motivo: r.motivo ?? "", ...(o.ia ? { porIa: true } : {}) }));
  await registrarAuditoria(db, { adminId: o.adminId ?? null, acao: "reservas.cancelar", alvo: id, depois: { motivo }, sucesso: true });
  await espelharReserva(db, r, (await fusoEEmpresa(db, clinicaId)).fuso);
  avisarTelaMudou();
  return r;
}

/** Na noite: chegou, não veio ou volta a confirmada (sem aviso no grupo). */
export async function marcarPresenca(db: Db, clinicaId: string, id: string, status: "chegou" | "nao_veio" | "confirmada", o: { adminId?: string | null; agora: Date }) {
  const atual = await reservaDoCliente(db, clinicaId, id);
  if (atual.status === "cancelada") throw new Error("Essa reserva foi cancelada.");
  await db.update(reservas).set({ status, atualizadoEm: o.agora }).where(eq(reservas.id, id));
  if (status !== "confirmada") await tirarLembrete(db, atual.lembreteId, status === "chegou" ? "cliente chegou" : "cliente não veio");
  await registrarAuditoria(db, { adminId: o.adminId ?? null, acao: "reservas.presenca", alvo: id, depois: { status }, sucesso: true });
  avisarTelaMudou();
}

// ── textos para o grupo ──

/** O aviso no grupo de reservas (nova, alterada, cancelada). */
/**
 * No grupo (21/12/2026, pedido do Matheus): dia da semana por extenso, sem "-feira" ("terça, 22/12").
 */
const EXTENSO: Record<string, string> = { dom: "domingo", seg: "segunda", ter: "terça", qua: "quarta", qui: "quinta", sex: "sexta", "sáb": "sábado" };
const porExtenso = (t: string) => t.replace(/^(dom|seg|ter|qua|qui|sex|sáb) /, (_, d: string) => `${EXTENSO[d]}, `);
export const diaNoGrupo = (dia: string) => porExtenso(diaLegivel(dia));
export const quandoNoGrupo = (d: Date, fuso?: string) => diaNoGrupo(diaDe(d, fuso));

/**
 * O aviso no grupo de reservas, para os garçons lerem de bater o olho (21/12/2026): sem código (é só
 * interno), "feita pela IA da SYN" e o cancelamento em vermelho, bem diferente de uma reserva nova.
 */
export function textoAvisoReserva(d: DadosReserva, o: { cliente: string; fuso?: string; agora?: Date }): string {
  const quem = {
    ia: "🤖 Feita pela IA da SYN, no WhatsApp",
    painel: "Feita pelo painel da SYN",
    cliente: "Feita pelo painel da empresa",
    // anotada pela equipe no grupo "Anotar reservas" (22/12/2026): quem anotou, de bater o olho
    grupo: d.anotadaPor ? `✍️ Anotada por: *${d.anotadaPor}*` : "✍️ Anotada pela equipe",
  }[d.origem];
  const titulo = {
    nova: `🟢 *Nova reserva de mesa* | ${o.cliente}`,
    alterada: `🟡 *Reserva de mesa ALTERADA* | ${o.cliente}`,
    cancelada: `🔴🔴 *RESERVA CANCELADA* 🔴🔴 | ${o.cliente}\n❌ *Mesa liberada: não esperar este cliente.*`,
  }[d.acao];
  return [
    d.teste ? "🧪 *TESTE* (conversa de teste do painel, não é reserva de verdade e não ocupa lugar)" : null,
    titulo,
    "",
    `📅 Dia: *${quandoNoGrupo(new Date(d.inicio), o.fuso)}*`,
    d.acao === "alterada" && d.antes && (d.antes.inicio !== d.inicio || d.antes.pessoas !== d.pessoas) ? `↩️ Antes era: ${quandoNoGrupo(new Date(d.antes.inicio), o.fuso)}, ${pessoasTxt(d.antes.pessoas)}` : null,
    `👥 Pessoas: *${pessoasTxt(d.pessoas)}*`,
    `🙋 Nome: *${d.nome}*`,
    d.telefone ? `📞 Telefone: ${formatarTelefone(d.telefone)}` : null,
    d.obs ? `📝 Observação: *${d.obs}*` : null,
    d.acao === "cancelada" && d.motivo ? `Motivo: ${d.motivo}` : null,
    d.acao === "cancelada" ? null : quem,
    d.acao === "alterada" && d.mudadaPor ? `✏️ Mudada por: *${d.mudadaPor}*` : null,
  ]
    .filter((l) => l !== null)
    .join("\n");
}

// ── visual das mensagens nos grupos (23/12/2026, Matheus: "na correria do dia a dia"): um dado por linha ──
const situacaoNoGrupo = (r: Pick<Reserva, "status">) => (r.status === "chegou" ? "✅ já chegou" : r.status === "nao_veio" ? "🚫 não veio" : null);
/** Uma reserva sozinha, com o dia. */
export const fichaReserva = (r: Reserva, fuso?: string) =>
  [`📅 ${quandoNoGrupo(r.inicio, fuso)}`, `👥 ${pessoasTxt(r.pessoas)}`, `🙋 *${r.nome}*`, r.telefone ? `📞 ${formatarTelefone(r.telefone)}` : null, semHoraAConfirmar(r.obs) ? `📝 ${semHoraAConfirmar(r.obs)}` : null, situacaoNoGrupo(r)].filter(Boolean).join("\n");
/** Várias do mesmo dia: numeradas, com uma linha em branco entre elas. */
export const listaReservas = (l: Reserva[]) =>
  l
    .map((r, i) => [`*${i + 1}* · 🙋 *${r.nome}*`, `👥 ${pessoasTxt(r.pessoas)}`, r.telefone ? `📞 ${formatarTelefone(r.telefone)}` : null, r.obs ? `📝 ${r.obs}` : null, situacaoNoGrupo(r)].filter(Boolean).join("\n"))
    .join("\n\n");

/** Lista de um dia para o grupo ("hoje", "amanhã", "20/12"). */
export async function textoListaDoDia(db: Db, clinicaId: string, dia: string, teste = false) {
  const cfg = await lerConfigReservas(db, clinicaId);
  const { fuso, empresa } = await fusoEEmpresa(db, clinicaId);
  const l = (await reservasDoDia(db, clinicaId, dia, fuso, teste)).filter((r) => r.status !== "cancelada");
  const total = l.reduce((t, r) => t + r.pessoas, 0);
  const estado = cfg.fechados.includes(dia) || !janelaDoDia(cfg, dia) ? " (fechado para novas reservas)" : "";
  return [
    `${teste ? "🧪 " : ""}📋 *Reservas de ${diaNoGrupo(dia)}* | ${empresa}${estado}`,
    l.length ? listaReservas(l) : "Nenhuma reserva nesse dia.",
    `📊 Total: *${l.length} ${l.length === 1 ? "reserva" : "reservas"}* · *${total} de ${lugaresDoDia(cfg, dia)}* pessoas`,
  ].join("\n\n");
}

/** O cliente usa reservas? (liga as ferramentas da IA e a aba no painel do cliente) */
export async function reservasLigadas(db: Db, clinicaId: string) {
  return (await lerConfigReservas(db, clinicaId)).ligado;
}

/** Tira o ruído antes de gravar o motivo de um cancelamento vindo de fora. */
export const limparTexto = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\r\n*_~`]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

/** O mesmo nome, com ou sem acento e maiúscula. */
export const mesmoNome = (a: string, b: string) => {
  const s = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  return s(a) === s(b);
};

/** Só dígitos do telefone, para comparar. */
export const soDigitos = (t: string) => t.replace(/\D/g, "");

export const NOME_STATUS = { confirmada: "Confirmada", chegou: "Chegou", nao_veio: "Não veio", cancelada: "Cancelada" } as const;
