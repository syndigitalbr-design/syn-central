import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { reservas } from "@/db/schema";
import { contaAgendaDoCliente } from "./agenda-conta";
import { fusoMs } from "./agenda-ia";
import { telefone as formatarTelefone } from "./formato";
import { apagarEventoNaAgenda, criarEventoNaAgenda, moverEventoNaAgenda } from "./integracoes/google";

/**
 * RESERVAS NO GOOGLE AGENDA (21/12/2026, pedido do Matheus para a Rock's): toda reserva de verdade
 * aparece também no Google Agenda do cliente, só para ver de bater o olho. Quem manda continua sendo o
 * painel (lotação, regras, grupo); o Google é só o espelho:
 *  - reserva nova → cria o evento de DIA INTEIRO ("🍽️ João · 4 pessoas"; a reserva não tem hora, 26/12/2026);
 *  - alterada → move/renomeia o evento (se não tinha, cria);
 *  - cancelada → apaga o evento.
 * Sem Google conectado, reserva de teste ou erro do Google: a reserva vale do mesmo jeito (nunca trava).
 */
const diaDe = (d: Date, fuso?: string) => new Date(d.getTime() - fusoMs(fuso)).toISOString().slice(0, 10);

type R = typeof reservas.$inferSelect;
export type DepsGoogleReserva = {
  conta: typeof contaAgendaDoCliente;
  criar: typeof criarEventoNaAgenda;
  mover: typeof moverEventoNaAgenda;
  apagar: typeof apagarEventoNaAgenda;
};
const PADRAO: DepsGoogleReserva = { conta: contaAgendaDoCliente, criar: criarEventoNaAgenda, mover: moverEventoNaAgenda, apagar: apagarEventoNaAgenda };

const ORIGEM: Record<R["origem"], string> = { ia: "pela IA da SYN, no WhatsApp", painel: "pelo painel da SYN", cliente: "pelo painel da empresa", grupo: "pelo grupo de reservas" };

export const tituloReserva = (r: Pick<R, "nome" | "pessoas">) => `🍽️ ${r.nome} · ${r.pessoas} ${r.pessoas === 1 ? "pessoa" : "pessoas"}`;
export function descricaoReserva(r: Pick<R, "telefone" | "obs" | "origem">) {
  return [r.telefone ? `📞 ${formatarTelefone(r.telefone)}` : "", r.obs ? `📝 ${r.obs}` : "", `Reserva feita ${ORIGEM[r.origem]}.`, "Para mudar ou cancelar, use a aba Reservas do painel (mexer aqui no Google não muda a reserva)."]
    .filter(Boolean)
    .join("\n");
}

/** Deixa o Google igual à reserva. Nunca lança erro: devolve o que fez (para os testes e o log). */
export async function espelharReserva(db: Db, r: R, fuso?: string, deps: DepsGoogleReserva = PADRAO): Promise<"criado" | "movido" | "apagado" | "nada" | "erro"> {
  if (r.teste) return "nada";
  try {
    const conta = await deps.conta(db, r.clinicaId);
    if (!conta) return "nada";
    const ativa = r.status !== "cancelada";
    if (!ativa) {
      if (!r.googleEventoId) return "nada";
      await deps.apagar(db, conta, r.googleEventoId);
      await db.update(reservas).set({ googleEventoId: null }).where(eq(reservas.id, r.id));
      return "apagado";
    }
    const e = { titulo: tituloReserva(r), inicio: r.inicio, fim: r.inicio, diaInteiro: diaDe(r.inicio, fuso), descricao: descricaoReserva(r) };
    if (r.googleEventoId) {
      await deps.mover(db, conta, r.googleEventoId, e, fuso);
      return "movido";
    }
    const id = await deps.criar(db, conta, e, fuso);
    if (id) await db.update(reservas).set({ googleEventoId: id }).where(eq(reservas.id, r.id));
    return "criado";
  } catch (e) {
    console.error("[reservas] não deu para atualizar o Google Agenda:", e instanceof Error ? e.message : e);
    return "erro";
  }
}
