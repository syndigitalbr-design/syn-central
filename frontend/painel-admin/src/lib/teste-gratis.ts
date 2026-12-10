import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { preferencias } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";

/**
 * TESTE GRÁTIS como plano (09/12/2026, pedido do Matheus): "SYN TESTE GRÁTIS" aparece junto de
 * START, PRO e ELITE. O admin escolhe quantos dias e a HORA em que o dia vira: o teste termina
 * no último dia, nessa hora (horário de Brasília). Ex.: 3 dias, 18:00, salvo na segunda às 10h →
 * termina quinta às 18:00. "Recomeçar" conta de novo a partir de hoje.
 * Fica em `preferencias` (chave `teste-gratis:<clinicaId>`), sem mudar tabelas.
 * Enquanto dura, o painel do cliente fica completo (como o ELITE), para a pessoa ver tudo.
 */
export const PLANO_TESTE = "SYN TESTE GRÁTIS";
export const DIAS_TESTE_PADRAO = 3;
const FUSO_MS = 3 * 3600_000; // Brasília = UTC-3
const DIA_MS = 86_400_000;

export const ehTeste = (plano: string | null | undefined) => /teste/i.test(plano ?? "");

/**
 * O NOME muda com os dias (09/12/2026, pedido do Matheus): 7 dias → "SYN TESTE GRÁTIS DE 7 DIAS".
 * No banco o plano continua "SYN TESTE GRÁTIS"; só o que aparece na tela muda.
 */
export const nomeDoTeste = (dias: number) => `${PLANO_TESTE} DE ${dias} ${dias === 1 ? "DIA" : "DIAS"}`;
/** O nome do plano para mostrar: o do teste com os dias; os outros, como estão. */
export const nomeDoPlano = (plano: string | null | undefined, diasTeste: number) => (ehTeste(plano) ? nomeDoTeste(diasTeste) : (plano ?? ""));

const CHAVE_PADRAO = "teste-gratis.padrao";
/** Quantos dias o teste grátis tem ao ligar num cliente (Configurações → Planos e limites). */
export async function lerDiasTestePadrao(db: Db): Promise<number> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, CHAVE_PADRAO));
  const d = (p?.v as { dias?: number } | undefined)?.dias;
  return Number.isInteger(d) && d! >= 1 && d! <= 365 ? d! : DIAS_TESTE_PADRAO;
}
export async function salvarDiasTestePadrao(db: Db, adminId: string | null, dias: number) {
  if (!Number.isInteger(dias) || dias < 1 || dias > 365) throw new Error("Os dias do teste grátis vão de 1 a 365.");
  const valor = { dias };
  await db
    .insert(preferencias)
    .values({ chave: CHAVE_PADRAO, valor, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date(), atualizadoPor: adminId } });
  await registrarAuditoria(db, { adminId, acao: "planos.teste_dias", alvo: null, depois: valor, sucesso: true });
}

export type Teste = { ate: Date; dias: number; hora: string; inicio: Date };
const chave = (clinicaId: string) => `teste-gratis:${clinicaId}`;

/** Quando termina: hoje (Brasília) + `dias`, na `hora` ("HH:MM"). */
export function fimDoTeste(dias: number, hora: string, agora = new Date()): Date {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hora.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error("Digite a hora assim: 18:00.");
  if (!Number.isInteger(dias) || dias < 1 || dias > 365) throw new Error("Os dias do teste vão de 1 a 365.");
  const hojeBr = new Date(agora.getTime() - FUSO_MS); // relógio de Brasília, lido em UTC
  const meiaNoiteBr = Date.UTC(hojeBr.getUTCFullYear(), hojeBr.getUTCMonth(), hojeBr.getUTCDate());
  return new Date(meiaNoiteBr + dias * DIA_MS + (Number(m[1]) * 60 + Number(m[2])) * 60_000 + FUSO_MS);
}

/** Quanto falta, em português. */
export function situacaoTeste(t: Pick<Teste, "ate">, agora = new Date()) {
  const falta = t.ate.getTime() - agora.getTime();
  if (falta <= 0) return { terminou: true, dias: 0, texto: "Teste terminado" };
  const dias = Math.ceil(falta / DIA_MS);
  const horas = Math.ceil(falta / 3600_000);
  const texto = falta < DIA_MS ? `Termina em ${horas} ${horas === 1 ? "hora" : "horas"}` : `${dias} ${dias === 1 ? "dia restante" : "dias restantes"}`;
  return { terminou: false, dias, texto };
}

export async function lerTeste(db: Db, clinicaId: string): Promise<Teste | null> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  const v = p?.v as { ate?: string; dias?: number; hora?: string; inicio?: string } | undefined;
  if (!v?.ate) return null;
  return { ate: new Date(v.ate), dias: v.dias ?? DIAS_TESTE_PADRAO, hora: v.hora ?? "18:00", inicio: new Date(v.inicio ?? v.ate) };
}

/** Começa (ou recomeça) o teste: conta a partir de hoje. */
export async function salvarTeste(db: Db, adminId: string | null, clinicaId: string, dias: number, hora: string, agora = new Date()) {
  const ate = fimDoTeste(dias, hora, agora);
  const valor = { ate: ate.toISOString(), dias, hora: hora.trim().padStart(5, "0"), inicio: agora.toISOString() };
  await db
    .insert(preferencias)
    .values({ chave: chave(clinicaId), valor, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date(), atualizadoPor: adminId } });
  await registrarAuditoria(db, { adminId, acao: "clinica.teste_gratis", alvo: clinicaId, depois: valor, sucesso: true });
  return ate;
}

/** Ao escolher o plano de teste: se ainda não tem teste marcado, começa um com o padrão. */
export async function garantirTeste(db: Db, adminId: string | null, clinicaId: string, agora = new Date()) {
  if (await lerTeste(db, clinicaId)) return;
  const h = new Date(agora.getTime() - FUSO_MS);
  const hora = `${String(h.getUTCHours()).padStart(2, "0")}:${String(h.getUTCMinutes()).padStart(2, "0")}`;
  await salvarTeste(db, adminId, clinicaId, await lerDiasTestePadrao(db), hora, agora);
}
