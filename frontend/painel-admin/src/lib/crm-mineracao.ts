import { and, asc, count, eq, gte, ilike, inArray, isNull, lte, ne, notInArray, or, type SQL } from "drizzle-orm";
import type { Db } from "@/db";
import { crmContatos, crmInteracoes, RESULTADOS_INTERACAO, TIPOS_INTERACAO } from "@/db/schema";
import { dataParaDia, diaParaData, somarDias } from "./agenda-datas";
import { moverEtapa } from "./crm";
import { registrarInteracao } from "./crm-interacoes";

/**
 * OPERAÇÃO, ETAPA 8 (25/11/2026): MINERAÇÃO DE LEADS.
 * "Sessão de prospecção": um lead frio por vez (filtrado por nicho, cidade e origem). Para cada um,
 * a pessoa faz o contato (ligação, WhatsApp, DM, e-mail, visita…) e clica no resultado. O resultado
 * vira uma interação na linha do tempo e já marca o próximo passo; o lead some da fila e vem o próximo.
 *  - não atendeu / sem resposta / caixa postal → tenta de novo amanhã às 9h;
 *  - respondeu / interessado / pediu retorno → retorno amanhã às 9h ou no dia pedido (sobe para "Respondeu");
 *  - atendeu / falou com a recepção / visualizou / número indisponível → tenta de novo amanhã às 9h;
 *  - agendou → reunião no dia e hora escolhidos (sobe para "Reunião marcada");
 *  - não tem interesse → vai para "Perdido" com o motivo "Sem interesse".
 */
export type FiltroSessao = { nicho?: string; cidade?: string; origem?: string };
export const CANAIS_SESSAO = TIPOS_INTERACAO.filter((t) => t !== "nota" && t !== "reuniao");
type Resultado = (typeof RESULTADOS_INTERACAO)[number];

function condicoes(f: FiltroSessao, pular: string[], agora: Date): SQL[] {
  const fimDeHoje = diaParaData(somarDias(dataParaDia(agora), 1))!;
  const c: (SQL | undefined)[] = [
    inArray(crmContatos.etapa, ["lead_frio", "primeiro_contato", "nao_respondeu"]),
    // ainda não tem contato marcado para depois de hoje
    or(isNull(crmContatos.proximoFollowupEm), lte(crmContatos.proximoFollowupEm, fimDeHoje)),
    f.nicho?.trim() ? ilike(crmContatos.nicho, `%${f.nicho.trim()}%`) : undefined,
    f.cidade?.trim() ? ilike(crmContatos.cidade, `%${f.cidade.trim()}%`) : undefined,
    f.origem?.trim() ? eq(crmContatos.canalOrigem, f.origem.trim() as never) : undefined,
    pular.length ? notInArray(crmContatos.id, pular) : undefined,
  ];
  return c.filter((x): x is SQL => !!x);
}

/** O próximo lead da sessão e quantos ainda faltam (com os mesmos filtros). */
export async function proximoDaSessao(db: Db, f: FiltroSessao, pular: string[] = [], agora = new Date()) {
  const onde = and(...condicoes(f, pular, agora));
  const [[lead], [{ n }]] = await Promise.all([
    db.select().from(crmContatos).where(onde).orderBy(asc(crmContatos.criadoEm)).limit(1),
    db.select({ n: count() }).from(crmContatos).where(onde),
  ]);
  return { lead: lead ?? null, restantes: Number(n) };
}

/** Amanhã às 9h (Brasília), no formato do campo de data e hora. */
const amanha9h = (agora: Date) => `${somarDias(dataParaDia(agora), 1)}T09:00`;

export async function registrarNaSessao(
  db: Db,
  adminId: string | null,
  contatoId: string,
  d: { tipo: string; resultado: string; observacao?: string; quando?: string },
  agora = new Date(),
) {
  if (!(CANAIS_SESSAO as readonly string[]).includes(d.tipo)) throw new Error("Escolha como foi o contato.");
  if (!(RESULTADOS_INTERACAO as readonly string[]).includes(d.resultado)) throw new Error("Escolha o resultado.");
  const resultado = d.resultado as Resultado;
  const tipo = d.tipo as (typeof CANAIS_SESSAO)[number];
  const conteudo = d.observacao?.trim() || undefined;

  if (resultado === "nao_interessado") {
    // perdido com motivo; sem próximo passo
    await db
      .update(crmContatos)
      .set({ motivoPerda: "Sem interesse", proximoFollowupEm: null, proximoContato: null, atualizadoEm: agora })
      .where(eq(crmContatos.id, contatoId));
    await moverEtapa(db, adminId, contatoId, "perdido");
    await registrarInteracao(db, adminId, contatoId, { tipo, resultado, conteudo }, agora);
    return { etapa: "perdido" as const };
  }
  let quando = amanha9h(agora);
  if (resultado === "pediu_retorno" && d.quando && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.quando)) quando = d.quando;
  if (resultado === "agendou") {
    if (!d.quando || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.quando)) throw new Error("Escolha o dia e a hora da reunião.");
    quando = d.quando;
  }
  return registrarInteracao(db, adminId, contatoId, { tipo, resultado, conteudo, proximoPasso: quando, proximoTipo: tipo === "ligacao" ? "ligacao" : "followup" }, agora);
}

/** Quantos leads cada pessoa trabalhou hoje na sessão (para o contador do topo). */
export async function feitosHojeNaSessao(db: Db, adminId: string, agora = new Date()) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(crmInteracoes)
    .where(and(eq(crmInteracoes.usuarioId, adminId), ne(crmInteracoes.tipo, "nota"), gte(crmInteracoes.data, diaParaData(dataParaDia(agora))!)));
  return Number(n);
}
