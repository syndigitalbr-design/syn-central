import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { contatos, crmCliente, ETAPAS_CRM_CLIENTE } from "@/db/schema";
import { avisarTelaMudou } from "@/lib/ao-vivo";
import { reaisParaCentavos } from "@/lib/dinheiro";

export type EtapaCrm = (typeof ETAPAS_CRM_CLIENTE)[number];
export const NOMES_ETAPA: Record<EtapaCrm, string> = {
  novo: "Novos contatos",
  conversando: "Em conversa",
  agendado: "Agendado",
  cliente: "Virou cliente",
  perdido: "Perdido",
};

/**
 * CRM DO CLIENTE (28/11/2026): o funil da clínica com TODOS os contatos que falaram no WhatsApp
 * (grupos ficam de fora). Quem ainda não foi mexido aparece em "Novos contatos". A clínica vem
 * sempre da sessão; um contato de outra clínica nunca entra nem é alterado.
 */
export async function funilCliente(db: Db, clinicaId: string) {
  const linhas = await db
    .select({
      id: contatos.id,
      nome: contatos.nome,
      telefone: contatos.telefone,
      foto: contatos.foto,
      desde: contatos.criadoEm,
      etapa: crmCliente.etapa,
      valorCentavos: crmCliente.valorCentavos,
      notas: crmCliente.notas,
      proximoContato: crmCliente.proximoContato,
      ultimaEm: sql<Date | null>`(select max(m.criada_em) from mensagens m join conversas c on c.id = m.conversa_id where c.contato_id = "contatos"."id")`.mapWith((v) => (v ? new Date(v) : null)),
    })
    .from(contatos)
    .leftJoin(crmCliente, eq(crmCliente.contatoId, contatos.id))
    .where(and(eq(contatos.clinicaId, clinicaId), sql`${contatos.telefone} not like '%@g.us'`));
  const cartoes = linhas
    .map((l) => ({ ...l, etapa: (l.etapa ?? "novo") as EtapaCrm, valorCentavos: l.valorCentavos ?? 0, notas: l.notas ?? "" }))
    .sort((a, b) => (b.ultimaEm?.getTime() ?? b.desde.getTime()) - (a.ultimaEm?.getTime() ?? a.desde.getTime()));
  const colunas = ETAPAS_CRM_CLIENTE.map((etapa) => {
    const c = cartoes.filter((x) => x.etapa === etapa);
    return { etapa, nome: NOMES_ETAPA[etapa], cartoes: c, valorCentavos: c.reduce((s, x) => s + x.valorCentavos, 0) };
  });
  const ganhos = colunas.find((c) => c.etapa === "cliente")!.cartoes.length;
  return {
    colunas,
    total: cartoes.length,
    emAberto: cartoes.filter((x) => x.etapa !== "cliente" && x.etapa !== "perdido").reduce((s, x) => s + x.valorCentavos, 0),
    ganhoCentavos: colunas.find((c) => c.etapa === "cliente")!.valorCentavos,
    /** % dos contatos que viraram clientes (null sem contatos). */
    conversao: cartoes.length ? Math.round((ganhos / cartoes.length) * 100) : null,
  };
}

async function doCliente(db: Db, clinicaId: string, contatoId: string) {
  const [c] = await db.select({ id: contatos.id }).from(contatos).where(and(eq(contatos.id, contatoId), eq(contatos.clinicaId, clinicaId)));
  if (!c) throw new Error("Contato não encontrado.");
}

async function gravar(db: Db, clinicaId: string, contatoId: string, d: Partial<typeof crmCliente.$inferInsert>) {
  await doCliente(db, clinicaId, contatoId);
  await db
    .insert(crmCliente)
    .values({ clinicaId, contatoId, ...d })
    .onConflictDoUpdate({ target: crmCliente.contatoId, set: { ...d, atualizadoEm: new Date() } });
  avisarTelaMudou();
}

/** Muda o contato de etapa (arrastar o cartão ou escolher na lista). */
export async function moverNoCrm(db: Db, clinicaId: string, contatoId: string, etapa: string) {
  if (!ETAPAS_CRM_CLIENTE.includes(etapa as EtapaCrm)) throw new Error("Etapa inválida.");
  await gravar(db, clinicaId, contatoId, { etapa: etapa as EtapaCrm });
}

/** Etapa, valor (texto "1.500,00"), próximo contato (AAAA-MM-DD ou vazio) e anotações. */
export async function salvarNoCrm(db: Db, clinicaId: string, contatoId: string, d: { etapa: string; valor: string; proximoContato: string; notas: string }) {
  if (!ETAPAS_CRM_CLIENTE.includes(d.etapa as EtapaCrm)) throw new Error("Etapa inválida.");
  if (d.proximoContato && !/^\d{4}-\d{2}-\d{2}$/.test(d.proximoContato)) throw new Error("Data do próximo contato inválida.");
  if (d.notas.length > 5000) throw new Error("Anotações longas demais (máx. 5.000 letras).");
  await gravar(db, clinicaId, contatoId, {
    etapa: d.etapa as EtapaCrm,
    valorCentavos: reaisParaCentavos(d.valor),
    proximoContato: d.proximoContato || null,
    notas: d.notas.trim(),
  });
}
