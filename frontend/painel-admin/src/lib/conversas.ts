import { and, asc, count, desc, eq, max } from "drizzle-orm";
import type { Db } from "@/db";
import { contatos, conversas, mensagens } from "@/db/schema";

/** Conversas mais recentes da clínica, com quem falou e quantas mensagens. */
export async function listarConversas(db: Db, clinicaId: string, limite = 100) {
  const ultima = max(mensagens.criadaEm);
  const linhas = await db
    .select({
      id: conversas.id,
      nome: contatos.nome,
      telefone: contatos.telefone,
      status: conversas.status,
      transferida: conversas.transferida,
      iniciadaEm: conversas.iniciadaEm,
      ultimaMensagem: ultima,
      mensagens: count(mensagens.id),
    })
    .from(conversas)
    .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
    .leftJoin(mensagens, eq(mensagens.conversaId, conversas.id))
    .where(eq(conversas.clinicaId, clinicaId))
    .groupBy(conversas.id, contatos.id)
    .orderBy(desc(ultima), desc(conversas.iniciadaEm))
    .limit(limite);
  return linhas.map((l) => ({ ...l, mensagens: Number(l.mensagens) }));
}

/** Mensagens de uma conversa, só se ela for desta clínica. */
export async function mensagensDaConversa(db: Db, clinicaId: string, conversaId: string) {
  return db
    .select({
      id: mensagens.id,
      direcao: mensagens.direcao,
      origem: mensagens.origem,
      texto: mensagens.texto,
      criadaEm: mensagens.criadaEm,
    })
    .from(mensagens)
    .where(and(eq(mensagens.conversaId, conversaId), eq(mensagens.clinicaId, clinicaId)))
    .orderBy(asc(mensagens.criadaEm));
}
