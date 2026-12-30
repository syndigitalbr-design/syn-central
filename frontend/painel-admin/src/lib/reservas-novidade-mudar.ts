import { and, desc, eq, gte, ilike, isNotNull } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, mensagens, preferencias, recursosControle } from "@/db/schema";
import type { Enviar } from "./pausa-humana";
import { diaDe } from "./reservas";
import { anotarReserva, type LerAnotacao } from "./reservas-grupo-ia";

/**
 * UMA VEZ SÓ (30/12/2026, pedido do Matheus): a equipe pediu no grupo para aumentar uma reserva quando a IA
 * ainda ignorava isso. Ao ligar com a versão nova, o painel atende AQUELE pedido sem esperar outra mensagem e
 * conta no mesmo grupo que a função acabou de ser criada. Só no próprio dia do pedido ("para hoje").
 * Pode apagar este arquivo (e a chamada em ia-atendente-loop.ts) depois de 30/12/2026.
 */
const CHAVE = "novidade:mudar-reserva-grupo:2026-12-30";
const DIA = "2026-12-30";
const NOVIDADE =
  "🆕 Um dos desenvolvedores da SYN *acabou de criar essa função*: agora dá para mudar uma reserva escrevendo aqui no grupo. Ex.: *aumenta 5 lugares na reserva da Carla* ou *muda a reserva da Carla para 10 pessoas*.";

/** true = terminou (feito agora, já feito antes ou não há o que fazer); false = não deu, tente de novo. */
export async function atenderPedidoPerdido(db: Db, enviar: Enviar, o: { agora?: Date; ler?: LerAnotacao } = {}): Promise<boolean> {
  const agora = o.agora ?? new Date();
  if (diaDe(agora) !== DIA) return true;
  const [m] = await db
    .select({ texto: mensagens.texto, recursoId: mensagens.recursoId, nome: mensagens.autorNome, numero: mensagens.autorNumero, conversaId: mensagens.conversaId })
    .from(mensagens)
    .where(and(isNotNull(mensagens.recursoId), gte(mensagens.criadaEm, new Date(`${DIA}T00:00:00-03:00`)), ilike(mensagens.texto, "aumentar a reserva%40%lugares%")))
    .orderBy(desc(mensagens.criadaEm))
    .limit(1);
  if (!m) return true;
  const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, m.recursoId!));
  const cfg = (g?.config ?? {}) as { clinicaId?: string; instancia?: string };
  if (!g?.whatsappGrupoId || !cfg.clinicaId || !cfg.instancia) return true;
  const [ia] = await db.select({ fuso: clinicaIa.agendaFuso }).from(clinicaIa).where(eq(clinicaIa.clinicaId, cfg.clinicaId));
  if (diaDe(agora, ia?.fuso) !== DIA) return true;
  // quem grava a marca primeiro é o único que atende (duas cópias do painel no ar durante o Deploy)
  const pegou = await db.insert(preferencias).values({ chave: CHAVE, valor: { em: agora.toISOString() } }).onConflictDoNothing().returning({ c: preferencias.chave });
  if (!pegou.length) return true;
  try {
    const r = await anotarReserva(db, cfg.clinicaId, m.texto, { agora, quem: m.numero ?? "equipe", autor: m.nome, ler: o.ler, conversaId: m.conversaId });
    if (!r || r.startsWith("⚠️ Não consegui ler")) throw new Error("a IA não leu o pedido");
    await enviar(cfg.instancia, g.whatsappGrupoId, `${r}\n\n${NOVIDADE}`);
    return true;
  } catch (e) {
    console.error("[novidade: mudar reserva]", e instanceof Error ? e.message : e);
    await db.delete(preferencias).where(eq(preferencias.chave, CHAVE));
    return false;
  }
}
