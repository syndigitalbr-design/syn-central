import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { clinicaRegras, preferencias, type Horarios } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { agoraEmBrasilia, atendePeloDia, lerDiasIa } from "./horario-ia-dias";

export const DIAS = [
  ["seg", "Segunda"],
  ["ter", "Terça"],
  ["qua", "Quarta"],
  ["qui", "Quinta"],
  ["sex", "Sexta"],
  ["sab", "Sábado"],
  ["dom", "Domingo"],
] as const;
type Dia = (typeof DIAS)[number][0];

/** Telefone em qualquer formato → só dígitos com 55 na frente. null se não parece telefone do Brasil. */
export function normalizarNumero(s: string): string | null {
  const d = s.replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) return `55${d}`;
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return d;
  return null;
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Lê os campos <dia>_abre / <dia>_fecha do formulário. Vazio = fechado. */
export function horariosDoFormulario(f: FormData): Partial<Horarios> {
  const r: Partial<Horarios> = {};
  for (const [dia, nome] of DIAS) {
    const abre = String(f.get(`${dia}_abre`) ?? "").trim();
    const fecha = String(f.get(`${dia}_fecha`) ?? "").trim();
    if (!abre && !fecha) {
      r[dia as Dia] = [];
      continue;
    }
    if (!HORA.test(abre) || !HORA.test(fecha)) {
      throw new Error(`${nome}: preencha abertura e fechamento (ou deixe os dois vazios).`);
    }
    if (abre >= fecha) throw new Error(`${nome}: o fechamento precisa ser depois da abertura.`);
    r[dia as Dia] = [[abre, fecha]];
  }
  return r;
}

const esquema = z.object({
  horarios: z.record(z.string(), z.array(z.tuple([z.string(), z.string()]))),
  /** Sem este campo, a lista fica como está (09/12/2026: os números ignorados agora se editam na aba IA). */
  numerosIgnorados: z.string().optional(),
  pausaHumanaMinutos: z.coerce
    .number({ message: "Pausa precisa ser um número de minutos." })
    .int()
    .min(5, "Pausa mínima: 5 minutos.")
    .max(10_080, "Pausa máxima: 7 dias (10080 minutos)."),
});

export async function salvarRegras(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  dados: z.input<typeof esquema>,
) {
  const d = esquema.parse(dados);
  const [antes] = await db.select().from(clinicaRegras).where(eq(clinicaRegras.clinicaId, clinicaId));
  const numeros: string[] = d.numerosIgnorados === undefined ? [...(antes?.numerosIgnorados ?? [])] : [];
  for (const linha of (d.numerosIgnorados ?? "").split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean)) {
    const n = normalizarNumero(linha);
    if (!n) throw new Error(`Número ignorado inválido: "${linha}". Use DDD + número.`);
    if (!numeros.includes(n)) numeros.push(n);
  }
  const novo = {
    horarios: d.horarios as Partial<Horarios>,
    numerosIgnorados: numeros,
    pausaHumanaMinutos: d.pausaHumanaMinutos,
  };
  await db.update(clinicaRegras).set(novo).where(eq(clinicaRegras.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId, acao: "regras.salvar", alvo: clinicaId,
    antes: antes && { horarios: antes.horarios, numerosIgnorados: antes.numerosIgnorados, pausaHumanaMinutos: antes.pausaHumanaMinutos },
    depois: novo, sucesso: true,
  });
}

const FUSO_BRASILIA_MS = 3 * 3600_000; // Brasília, UTC−3
const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;

/** Dentro do horário de atendimento? Sem horário configurado nenhum = sempre aberto. */
export function dentroDoHorario(
  horarios: Partial<Horarios>,
  agora: Date,
): boolean {
  const configurado = Object.values(horarios).some(
    (faixas) => (faixas ?? []).length > 0,
  );
  if (!configurado) return true;
  const local = new Date(agora.getTime() - FUSO_BRASILIA_MS);
  const dia = DIAS_CURTOS[local.getUTCDay()];
  const hhmm = `${String(local.getUTCHours()).padStart(2, "0")}:${String(local.getUTCMinutes()).padStart(2, "0")}`;
  return (horarios[dia] ?? []).some(
    ([abre, fecha]) => hhmm >= abre && hhmm < fecha,
  );
}

/**
 * A IA pode falar agora? Primeiro o dia específico (horario-ia-dias.ts), que vale mais que tudo; sem ele,
 * "responder fora do horário" e o horário da semana. É a regra única do WhatsApp, do follow-up e do teste.
 */
export async function iaAtendeAgora(
  db: Db,
  clinicaId: string,
  regras: { horarios: Partial<Horarios> | null; responderForaHorario: boolean } | null | undefined,
  agora: Date,
): Promise<boolean> {
  const peloDia = atendePeloDia(await lerDiasIa(db, clinicaId), agora);
  if (peloDia !== null) return peloDia;
  return !!regras?.responderForaHorario || dentroDoHorario(regras?.horarios ?? {}, agora);
}

/**
 * HORÁRIO DA IA TAMBÉM NA CONVERSA DE TESTE (21/12/2026, pedido do Matheus: "pra gente testar sem
 * precisar entrar no WhatsApp"). Ligado em Horário da IA: as conversas simuladas (aba IA, Reservas e
 * painel do cliente) seguem o mesmo horário do WhatsApp; fora dele a IA não responde, igual lá.
 * Fica em `preferencias` → `horario-no-teste:<clinicaId>`. Desligado (padrão) = o teste responde sempre.
 */
const chaveHorarioNoTeste = (clinicaId: string) => `horario-no-teste:${clinicaId}`;

export async function horarioValeNoTeste(db: Db, clinicaId: string): Promise<boolean> {
  const [r] = await db.select({ valor: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chaveHorarioNoTeste(clinicaId)));
  return (r?.valor as { ligado?: boolean } | undefined)?.ligado === true;
}

export async function salvarHorarioNoTeste(db: Db, adminId: string | null, clinicaId: string, ligado: boolean) {
  const valor = { ligado };
  await db
    .insert(preferencias)
    .values({ chave: chaveHorarioNoTeste(clinicaId), valor, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date(), atualizadoPor: adminId } });
  await registrarAuditoria(db, { adminId, acao: "regras.horario-no-teste", alvo: clinicaId, depois: valor, sucesso: true });
}

/** O teste deve ficar quieto agora? Devolve o aviso para mostrar na conversa, ou null se pode responder. */
export async function avisoForaDoHorarioNoTeste(db: Db, clinicaId: string, agora: Date): Promise<string | null> {
  if (!(await horarioValeNoTeste(db, clinicaId))) return null;
  const [r] = await db
    .select({ horarios: clinicaRegras.horarios, responderForaHorario: clinicaRegras.responderForaHorario })
    .from(clinicaRegras)
    .where(eq(clinicaRegras.clinicaId, clinicaId));
  if (await iaAtendeAgora(db, clinicaId, r, agora)) return null;
  const local = new Date(agora.getTime() - FUSO_BRASILIA_MS);
  const doDia = (await lerDiasIa(db, clinicaId)).filter((d) => d.data === agoraEmBrasilia(agora).data);
  const hoje = doDia.length
    ? doDia.filter((d) => d.modo === "horario").map((d) => [d.de, d.ate])
    : ((r?.horarios ?? {})[DIAS_CURTOS[local.getUTCDay()]] ?? []);
  const faixa = hoje.length ? `hoje ela atende das ${hoje.map(([a, f]) => `${a} às ${f}`).join(" e das ")}` : "hoje ela não atende";
  return `🕒 Fora do horário da IA (${faixa}). No WhatsApp ela não responderia esta mensagem agora. Para o teste responder sempre, desligue “Valer também na conversa de teste” em Horário da IA.`;
}
