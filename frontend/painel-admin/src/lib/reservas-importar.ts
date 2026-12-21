import { and, eq, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, reservas } from "@/db/schema";
import { lerInicio } from "./agenda-ia";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { criarReserva, diaDe, lerConfigReservas, type ConfigReservas } from "./reservas";

/**
 * COLAR VÁRIAS RESERVAS (21/12/2026, pedido do Matheus: subir as reservas reais da Rock's que estavam
 * soltas no WhatsApp). Uma reserva por linha, as partes separadas por "|" (ou "·" ou ";"), em qualquer ordem
 * depois do dia:
 *    23/12 20:00 | 20 pessoas | Amanda Oliveira | (15) 99791-0244 | lá fora
 *  - o DIA vem primeiro (DD/MM ou DD/MM/AAAA; sem ano = a próxima vez que esse dia chega);
 *  - a HORA é opcional: sem hora, entra no primeiro horário de reserva daquele dia e a observação ganha
 *    "horário a confirmar";
 *  - "20", "20 pessoas" ou "20 lugares" = pessoas; um número com 10+ dígitos = telefone;
 *  - o primeiro texto que sobrar = nome; o resto = observação.
 * Entra como reserva que a equipe JÁ combinou: passa mesmo acima do máximo por reserva ou da lotação.
 * Não manda aviso no grupo (são reservas antigas). Colar de novo não duplica (mesmo nome, dia e hora).
 */
export type LinhaLida = { linha: string; erro?: string; inicio?: Date; pessoas?: number; nome?: string; telefone?: string; obs?: string };

const SEP = /\s*[|·;]\s*/;
const DATA = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\s+(?:às\s+)?(\d{1,2})(?:[:h](\d{2}))?h?)?$/i;
const PESSOAS = /^(\d{1,4})\s*(pessoas?|lugares?|pax|p)?$/i;

export function lerLinhas(texto: string, agora: Date, cfg: Pick<ConfigReservas, "dias">, fuso?: string): LinhaLida[] {
  const hoje = diaDe(agora, fuso);
  return texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .slice(0, 200)
    .map((linha): LinhaLida => {
      const [primeira, ...resto] = linha.split(SEP).map((p) => p.trim()).filter(Boolean);
      const m = DATA.exec(primeira ?? "");
      if (!m) return { linha, erro: "Comece a linha pelo dia (ex.: 23/12 ou 23/12 20:00)." };
      const [dd, mm] = [+m[1], +m[2]];
      if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return { linha, erro: "Dia ou mês inválido." };
      const doisDig = (n: number) => String(n).padStart(2, "0");
      let ano = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : +hoje.slice(0, 4);
      let dia = `${ano}-${doisDig(mm)}-${doisDig(dd)}`;
      if (!m[3] && dia < hoje) dia = `${++ano}-${doisDig(mm)}-${doisDig(dd)}`;
      if (new Date(`${dia}T12:00:00Z`).toISOString().slice(0, 10) !== dia) return { linha, erro: "Esse dia não existe no calendário." };
      const obs: string[] = [];
      let hora = m[4] !== undefined ? `${doisDig(+m[4])}:${m[5] ?? "00"}` : "";
      if (hora && (+hora.slice(0, 2) > 23 || +hora.slice(3) > 59)) return { linha, erro: "Hora inválida (use 20:00)." };
      if (!hora) {
        hora = cfg.dias[new Date(`${dia}T12:00:00Z`).getUTCDay()]?.abre ?? "19:00";
        obs.push("horário a confirmar");
      }
      let pessoas: number | undefined;
      let telefone = "";
      let nome = "";
      for (const p of resto) {
        const pm = PESSOAS.exec(p);
        if (pm && pessoas === undefined) pessoas = +pm[1];
        else if (!telefone && p.replace(/\D/g, "").length >= 10 && /^[\d\s()+.-]+$/.test(p)) telefone = p;
        else if (!nome) nome = p;
        else obs.push(p);
      }
      if (!nome) return { linha, erro: "Falta o nome." };
      if (!pessoas) return { linha, erro: "Falta quantas pessoas (ex.: 10 pessoas)." };
      const inicio = lerInicio(`${dia} ${hora}`, fuso);
      if (!inicio) return { linha, erro: "Não entendi o dia e a hora." };
      return { linha, inicio, pessoas, nome, telefone, obs: obs.join(" · ") };
    });
}

/** Lê e grava. Devolve quantas entraram, quantas já existiam e os erros (linha por linha). */
export async function importarReservas(db: Db, clinicaId: string, texto: string, o: { adminId: string | null; agora: Date; origem: "painel" | "cliente" }) {
  const cfg = await lerConfigReservas(db, clinicaId);
  const [ia] = await db.select({ fuso: clinicaIa.agendaFuso }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const fuso = ia?.fuso ?? undefined;
  const linhas = lerLinhas(texto, o.agora, cfg, fuso);
  if (!linhas.length) throw new Error("Cole pelo menos uma reserva (uma por linha).");
  let criadas = 0;
  let repetidas = 0;
  const erros: string[] = [];
  for (const l of linhas) {
    if (l.erro || !l.inicio || !l.pessoas || !l.nome) {
      erros.push(`"${l.linha.slice(0, 60)}": ${l.erro}`);
      continue;
    }
    const [ja] = await db
      .select({ id: reservas.id })
      .from(reservas)
      .where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.nome, l.nome), eq(reservas.inicio, l.inicio), ne(reservas.status, "cancelada"), eq(reservas.teste, false)));
    if (ja) {
      repetidas++;
      continue;
    }
    try {
      await criarReserva(db, clinicaId, { inicio: l.inicio, pessoas: l.pessoas, nome: l.nome, telefone: l.telefone, obs: l.obs, origem: o.origem, forcar: true, semAviso: true }, { adminId: o.adminId, agora: o.agora });
      criadas++;
    } catch (e) {
      erros.push(`"${l.linha.slice(0, 60)}": ${e instanceof Error ? e.message : "erro"}`);
    }
  }
  await registrarAuditoria(db, { adminId: o.adminId, acao: "reservas.importar", alvo: clinicaId, depois: { criadas, repetidas, erros: erros.length }, sucesso: true });
  avisarTelaMudou();
  return { criadas, repetidas, erros };
}
