import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, recursosControle } from "@/db/schema";
import { grupoQuer } from "./avisos-grupo";
import type { Enviar } from "./pausa-humana";
import { pareceReserva, reservaDoGrupo, type LerReserva } from "./reservas-grupo-ia";
import { DIAS_SEMANA, cancelarReserva, diaDe, diaNoGrupo, fecharDia, pessoasTxt, quandoNoGrupo, reservaPorCodigo, somarDia, textoListaDoDia } from "./reservas";

/**
 * COMANDOS NO GRUPO DE RESERVAS (18/12/2026, pedido do Matheus: "facilitar pelo WhatsApp"). A equipe da
 * Rocks escreve no grupo que recebe os avisos de reserva e o número da SYN responde ali mesmo:
 *   hoje · amanhã · 20/12 · sexta       → lista das reservas daquele dia
 *   cancelar 4821                         → cancela a reserva (o aviso de cancelada chega no grupo)
 *   fechar sexta · abrir sexta            → para (ou volta) de aceitar reservas naquele dia
 *   reservas                              → a ajuda com os comandos
 * Qualquer outra mensagem é ignorada (o grupo continua sendo um grupo normal).
 */

export const AJUDA_GRUPO = [
  "🍽️ *Reservas: o que dá para pedir aqui*",
  "*hoje*, *amanhã*, *20/12* ou *sexta*: lista das reservas do dia",
  "*fechar sexta* ou *abrir sexta*: para (ou volta) de aceitar reservas no dia",
  "Para *reservar*, escreva do seu jeito com dia, pessoas e nome (horário e telefone, se tiver). Ex.: *mesa pra 6 sexta 20h, nome Carla, aniversário*",
].join("\n");

const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** "hoje", "amanhã", "20/12", "20/12/2026", "sexta" (a próxima, contando hoje) → AAAA-MM-DD. */
export function lerDia(texto: string, hoje: string): string | null {
  const t = sem(texto).replace(/[.!?]+$/, "");
  if (t === "hoje") return hoje;
  if (t === "amanha") return somarDia(hoje, 1);
  if (t === "depois de amanha") return somarDia(hoje, 2);
  const m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (m) {
    const ano = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : +hoje.slice(0, 4);
    let dia = `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (Number.isNaN(Date.parse(`${dia}T12:00:00Z`)) || new Date(`${dia}T12:00:00Z`).getUTCDate() !== +m[1]) return null;
    // sem ano e já passou: é do ano que vem (ex.: em dezembro, "05/01")
    if (!m[3] && dia < hoje) dia = `${ano + 1}${dia.slice(4)}`;
    return dia;
  }
  const i = DIAS_SEMANA.findIndex((d) => sem(d) === t.replace(/-feira$/, ""));
  if (i >= 0) {
    for (let n = 0; n < 7; n++) if (new Date(`${somarDia(hoje, n)}T12:00:00Z`).getUTCDay() === i) return somarDia(hoje, n);
  }
  return null;
}

/**
 * A resposta para um comando de reserva, ou null se a mensagem não é comando. `teste` = o grupo simulado do
 * painel: só enxerga e cancela reservas de TESTE, e não fecha nem abre dia de verdade.
 */
export async function responderComandoReserva(db: Db, clinicaId: string, texto: string, o: { agora: Date; teste?: boolean }): Promise<string | null> {
  const t = sem(texto);
  if (!t || t.length > 40) return null;
  const teste = !!o.teste;
  const [ia] = await db.select({ fuso: clinicaIa.agendaFuso }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const fuso = ia?.fuso;
  const hoje = diaDe(o.agora, fuso);

  if (t === "reservas" || t === "ajuda") return AJUDA_GRUPO;
  const cancelar = t.match(/^cancelar\s+(\d{4})$/);
  if (cancelar) {
    const r = await reservaPorCodigo(db, clinicaId, cancelar[1], o.agora);
    if (!r || (teste && !r.teste)) return `Não achei reserva ${teste ? "de teste" : "ativa"} com o código ${cancelar[1]}.`;
    await cancelarReserva(db, clinicaId, r.id, "cancelada pela equipe no grupo", { agora: o.agora });
    return `✅ Reserva cancelada: ${quandoNoGrupo(r.inicio, fuso)}, ${pessoasTxt(r.pessoas)}, *${r.nome}*. O lugar voltou a ficar livre.${r.teste ? "" : " Avise o cliente, se precisar."}`;
  }
  const abreFecha = t.match(/^(fechar|abrir)\s+(.+)$/);
  if (abreFecha) {
    const dia = lerDia(abreFecha[2], hoje);
    if (!dia) return null;
    const fechar = abreFecha[1] === "fechar";
    if (!teste) await fecharDia(db, null, clinicaId, dia, fechar);
    const msg = fechar ? `🔒 ${diaNoGrupo(dia)} fechado: a IA não aceita mais reservas nesse dia. As que já existem continuam.` : `🔓 ${diaNoGrupo(dia)} aberto de novo para reservas.`;
    return teste ? `${msg}\n\n🧪 Teste: nada mudou de verdade.` : msg;
  }
  const dia = lerDia(t.replace(/^reservas\s+(de\s+)?/, ""), hoje);
  return dia ? textoListaDoDia(db, clinicaId, dia, teste) : null;
}

/**
 * Trata a mensagem num grupo de reservas: um comando ("hoje", "cancelar 4821") ou, desde 21/12/2026, uma
 * reserva escrita do jeito da equipe (src/lib/reservas-grupo-ia.ts). Devolve true se respondeu.
 */
export async function comandoDeReserva(db: Db, recursoId: string, texto: string, enviar?: Enviar, agora = new Date(), o: { autor?: string | null; ler?: LerReserva } = {}): Promise<boolean> {
  const t = sem(texto);
  if (!t || (t.length > 40 && !pareceReserva(texto))) return false;
  const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, recursoId));
  const cfg = (g?.config ?? {}) as { clinicaId?: string; instancia?: string };
  if (!g || !cfg.clinicaId || !grupoQuer(g, cfg.clinicaId, "reserva")) return false;
  const r = (await responderComandoReserva(db, cfg.clinicaId, texto, { agora })) ?? (await reservaDoGrupo(db, cfg.clinicaId, texto, { agora, autor: o.autor, ler: o.ler }));
  if (r === null) return false;
  if (enviar && cfg.instancia && g.whatsappGrupoId) await enviar(cfg.instancia, g.whatsappGrupoId, r).catch((e) => console.error("[reservas no grupo]", e instanceof Error ? e.message : e));
  return true;
}
