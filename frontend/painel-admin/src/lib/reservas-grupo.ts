import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, recursosControle } from "@/db/schema";
import { grupoQuer } from "./avisos-grupo";
import type { Enviar } from "./pausa-humana";
import { quandoLegivel } from "./agenda-ia";
import { DIAS_SEMANA, cancelarReserva, diaDe, diaLegivel, fecharDia, pessoasTxt, reservaPorCodigo, somarDia, textoListaDoDia } from "./reservas";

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
  "*cancelar 4821*: cancela a reserva com esse código",
  "*fechar sexta* ou *abrir sexta*: para (ou volta) de aceitar reservas no dia",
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

/** Trata a mensagem se for um comando de reserva num grupo de reservas. Devolve true se tratou. */
export async function comandoDeReserva(db: Db, recursoId: string, texto: string, enviar?: Enviar, agora = new Date()): Promise<boolean> {
  const t = sem(texto);
  if (!t || t.length > 40) return false;
  const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, recursoId));
  const cfg = (g?.config ?? {}) as { clinicaId?: string; instancia?: string };
  if (!g || !cfg.clinicaId || !grupoQuer(g, cfg.clinicaId, "reserva")) return false;
  const clinicaId = cfg.clinicaId;
  const [ia] = await db.select({ fuso: clinicaIa.agendaFuso }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const fuso = ia?.fuso;
  const hoje = diaDe(agora, fuso);
  const responder = async (msg: string) => {
    if (enviar && cfg.instancia && g.whatsappGrupoId) await enviar(cfg.instancia, g.whatsappGrupoId, msg).catch((e) => console.error("[reservas no grupo]", e instanceof Error ? e.message : e));
  };

  if (t === "reservas" || t === "ajuda") {
    await responder(AJUDA_GRUPO);
    return true;
  }
  const cancelar = t.match(/^cancelar\s+(\d{4})$/);
  if (cancelar) {
    const r = await reservaPorCodigo(db, clinicaId, cancelar[1], agora);
    if (!r) {
      await responder(`Não achei reserva ativa com o código ${cancelar[1]}.`);
      return true;
    }
    await cancelarReserva(db, clinicaId, r.id, "cancelada pela equipe no grupo", { agora });
    await responder(`✅ Reserva ${r.codigo} cancelada: ${quandoLegivel(r.inicio, fuso)}, ${pessoasTxt(r.pessoas)}, *${r.nome}*. O lugar voltou a ficar livre.${r.teste ? "" : " Avise o cliente, se precisar."}`);
    return true;
  }
  const abreFecha = t.match(/^(fechar|abrir)\s+(.+)$/);
  if (abreFecha) {
    const dia = lerDia(abreFecha[2], hoje);
    if (!dia) return false;
    const fechar = abreFecha[1] === "fechar";
    await fecharDia(db, null, clinicaId, dia, fechar);
    await responder(fechar ? `🔒 ${diaLegivel(dia)} fechado: a IA não aceita mais reservas nesse dia. As que já existem continuam.` : `🔓 ${diaLegivel(dia)} aberto de novo para reservas.`);
    return true;
  }
  const dia = lerDia(t.replace(/^reservas\s+(de\s+)?/, ""), hoje);
  if (dia) {
    await responder(await textoListaDoDia(db, clinicaId, dia));
    return true;
  }
  return false;
}
