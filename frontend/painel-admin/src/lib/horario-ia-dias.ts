import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { preferencias } from "@/db/schema";

/**
 * HORÁRIO DA IA EM DIAS ESPECÍFICOS (31/12/2026, pedido do Breno, para todos os clientes). O horário da
 * semana (clinica_regras.horarios) continua igual; numa data cadastrada aqui, vale SÓ o que está aqui,
 * mais do que o da semana e do que "responder fora do horário":
 *  - "horario": a IA atende das X às Y (dá para pôr mais de um horário na mesma data);
 *  - "dia_todo": atende o dia inteiro;
 *  - "desligada": não atende nessa data.
 * Fica em `preferencias` → `horario-ia-dias:<clinicaId>`. Não confundir com Datas especiais
 * (datas-especiais.ts), que é o que a IA CONTA ao contato sobre a empresa abrir ou ter promoção.
 */
export type DiaIa = { data: string; modo: "horario" | "dia_todo" | "desligada"; de: string; ate: string };

const chave = (clinicaId: string) => `horario-ia-dias:${clinicaId}`;
const FUSO_BRASILIA_MS = 3 * 3600_000; // Brasília, UTC−3 (o mesmo do horário da semana)
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export const MAX_DIAS_IA = 60;

/** Data ("AAAA-MM-DD") e hora ("HH:MM") de Brasília. */
export function agoraEmBrasilia(agora: Date) {
  const iso = new Date(agora.getTime() - FUSO_BRASILIA_MS).toISOString();
  return { data: iso.slice(0, 10), hora: iso.slice(11, 16) };
}

const dataBr = (d: string) => d.split("-").reverse().join("/");
const dataExiste = (d: string) => {
  if (!DATA.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};

/** Confere o que veio da tela, tira as datas que já passaram e põe em ordem. Erro = mensagem para a pessoa. */
export function limparDiasIa(bruto: unknown, hoje: string): DiaIa[] {
  const dias = ((Array.isArray(bruto) ? bruto : []) as Record<string, unknown>[])
    .map((d): DiaIa => {
      const data = String(d?.data ?? "");
      if (!dataExiste(data)) throw new Error("Escolha o dia em todas as linhas (ou tire a linha vazia).");
      const modo = d.modo === "dia_todo" || d.modo === "desligada" ? d.modo : "horario";
      if (modo !== "horario") return { data, modo, de: "", ate: "" };
      return { data, modo, de: String(d.de ?? ""), ate: String(d.ate ?? "") };
    })
    .filter((d) => d.data >= hoje)
    .sort((a, b) => a.data.localeCompare(b.data) || a.de.localeCompare(b.de));
  dias.forEach((d, i) => {
    if (d.modo === "horario") {
      if (!HORA.test(d.de) || !HORA.test(d.ate)) throw new Error(`${dataBr(d.data)}: preencha a hora de começar e a de parar.`);
      if (d.de >= d.ate) throw new Error(`${dataBr(d.data)}: a hora de parar tem que ser depois da de começar. Para passar da meia-noite, use até 23:59 e cadastre o dia seguinte.`);
    }
    const antes = dias[i - 1];
    if (antes?.data !== d.data) return;
    if (antes.modo !== "horario" || d.modo !== "horario") throw new Error(`${dataBr(d.data)} está repetido. Deixe uma linha só para esse dia.`);
    if (d.de < antes.ate) throw new Error(`${dataBr(d.data)}: os dois horários desse dia se misturam. Ajuste ou deixe um só.`);
  });
  if (dias.length > MAX_DIAS_IA) throw new Error(`Dá para cadastrar até ${MAX_DIAS_IA} dias.`);
  return dias;
}

/** A IA atende agora por causa de um dia específico? null = hoje não tem nada cadastrado (vale a semana). */
export function atendePeloDia(dias: DiaIa[], agora: Date): boolean | null {
  const { data, hora } = agoraEmBrasilia(agora);
  const hoje = dias.filter((d) => d.data === data);
  if (!hoje.length) return null;
  // 23:59 = até o fim do dia
  return hoje.some((d) => d.modo === "dia_todo" || (d.modo === "horario" && hora >= d.de && (hora < d.ate || d.ate === "23:59")));
}

export async function lerDiasIa(db: Db, clinicaId: string): Promise<DiaIa[]> {
  const [r] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  const dias = (r?.v as { dias?: DiaIa[] } | undefined)?.dias;
  return Array.isArray(dias) ? dias : [];
}

/** Salva a lista (cliente ou SYN: é a mesma). `adminId` null = foi pelo painel do cliente. */
export async function salvarDiasIa(db: Db, adminId: string | null, clinicaId: string, bruto: unknown, quem: "cliente" | "admin", agora = new Date()) {
  const dias = limparDiasIa(bruto, agoraEmBrasilia(agora).data);
  const antes = await lerDiasIa(db, clinicaId);
  const valor = { dias };
  await db
    .insert(preferencias)
    .values({ chave: chave(clinicaId), valor, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date(), atualizadoPor: adminId } });
  const [{ registrarAuditoria }, { avisarTelaMudou }] = await Promise.all([import("./auditoria"), import("./ao-vivo")]);
  await registrarAuditoria(db, { adminId, acao: "regras.dias-especificos", alvo: clinicaId, antes: { dias: antes }, depois: { quem, dias }, sucesso: true });
  avisarTelaMudou();
  return dias;
}
