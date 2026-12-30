import { and, eq, gte, isNull, like } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, mensagens, preferencias, recursosControle } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { grupoQuer } from "./avisos-grupo";
import { ehClienteSyn, temExclusiva } from "./exclusivos";
import { definirModo } from "./ia";
import type { Enviar } from "./pausa-humana";
import { ehTeste, lerTeste } from "./teste-gratis";

/**
 * FIM DO TESTE GRÁTIS (30/12/2026, pedido do Matheus para a Rock's): faltando 4, 3, 2 e 1 hora, avisa nos
 * grupos ✍️ Anotar reservas e 🍽️ Reservas; na hora de acabar, os avisos param e a IA do cliente fica
 * desligada no painel. Vale só para quem tem esses grupos (a Rock's), nunca para a própria SYN.
 * SÓ o teste que acaba na noite de 30/12/2026 (Matheus: "é só hoje, deu meia-noite, já era"): um teste novo,
 * mesmo da Rock's, não avisa nem desliga nada. Dá para apagar este arquivo depois disso.
 * Trocou o plano ou recomeçou o teste antes do fim: nada disso acontece. Desliga uma vez só por teste: se
 * alguém religar a IA depois, ela continua ligada.
 */
const HORA_MS = 3600_000;
const HORAS = 4;
/** 31/12/2026 às 00:30 de Brasília: teste que acaba depois disto fica de fora. */
const SO_ATE = Date.parse("2026-12-31T00:30:00-03:00");
/** Painel parado por muito tempo: não desliga por causa de um teste que acabou há mais de um dia. */
const ATRASO_MAX_MS = 24 * HORA_MS;

const titulo = (h: number) => `Teste grátis: ${h === 1 ? "falta 1 hora" : `faltam ${h} horas`}`;
/** Começa com ⚠️ de propósito: a IA do grupo Anotar nunca lê as mensagens do próprio sistema. */
export function textoFimDoTeste(h: number, hora: string) {
  return [
    `⚠️ *${titulo(h)}*`,
    `O teste grátis da SYN será encerrado em *${h === 1 ? "1 hora" : `${h} horas`}* (${hora === "00:00" ? "hoje, à meia-noite" : `às ${hora}`}).`,
    "Para continuar usando a IA, entre em contato com a equipe da SYN.",
  ].join("\n\n");
}

/** Marca que fez (true) ou descobre que já estava feito (false), mesmo com dois painéis no ar. */
async function marcar(db: Db, chave: string, agora: Date) {
  return (await db.insert(preferencias).values({ chave, valor: { em: agora.toISOString() } }).onConflictDoNothing().returning({ c: preferencias.chave })).length > 0;
}

export async function rodarFimDosTestes(db: Db, enviar: Enviar, agora = new Date()) {
  const clientes = await db.select({ id: clinicas.id, nome: clinicas.nome, plano: clinicas.plano }).from(clinicas).where(isNull(clinicas.excluidaEm));
  for (const c of clientes) {
    if (!ehTeste(c.plano) || !temExclusiva(c.nome, "reservas") || ehClienteSyn(c.nome)) continue;
    const t = await lerTeste(db, c.id);
    if (!t || t.ate.getTime() > SO_ATE) continue;
    const falta = t.ate.getTime() - agora.getTime();
    if (falta > HORAS * HORA_MS || falta < -ATRASO_MAX_MS) continue;
    const base = `teste-fim:${c.id}:${t.ate.toISOString()}`;
    if (falta <= 0) {
      const chave = `${base}:desligada`;
      if (!(await marcar(db, chave, agora))) continue;
      try {
        await definirModo(db, null, c.id, "desligado");
        avisarTelaMudou();
      } catch (e) {
        await db.delete(preferencias).where(eq(preferencias.chave, chave));
        console.error("[fim do teste] desligar", e instanceof Error ? e.message : e);
      }
      continue;
    }
    // a hora em que estamos: de 4h até 3h antes = "faltam 4 horas". Passou de 20 min dela, não manda atrasado
    const h = Math.ceil(falta / HORA_MS);
    if (h * HORA_MS - falta > 20 * 60_000) continue;
    const grupos = (await db.select().from(recursosControle).where(isNull(recursosControle.excluidoEm))).filter((g) => {
      const x = (g.config ?? {}) as { clinicaId?: string; modelo?: string; instancia?: string };
      return x.clinicaId === c.id && (x.modelo === "anotar" || x.modelo === "reservas" || grupoQuer(g, c.id, "reserva")) && !!x.instancia && !!g.whatsappGrupoId;
    });
    for (const g of grupos) {
      const chave = `${base}:${h}:${g.id}`;
      if (!(await marcar(db, chave, agora))) continue;
      // já chegou ao grupo por fora do painel (30/12/2026, com o GitHub em pane, saiu pelo PC): não repete
      const [ja] = await db
        .select({ id: mensagens.id })
        .from(mensagens)
        .where(and(eq(mensagens.recursoId, g.id), eq(mensagens.direcao, "saida"), gte(mensagens.criadaEm, new Date(agora.getTime() - HORA_MS)), like(mensagens.texto, `%${titulo(h)}%`)))
        .limit(1);
      if (ja) continue;
      try {
        await enviar((g.config as { instancia: string }).instancia, g.whatsappGrupoId!, textoFimDoTeste(h, t.hora));
      } catch (e) {
        await db.delete(preferencias).where(eq(preferencias.chave, chave)); // tenta de novo na próxima rodada
        console.error("[fim do teste] aviso", e instanceof Error ? e.message : e);
      }
    }
  }
}
