import { and, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaWhatsapp, contatos, conversas, mensagens } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import type { Evolution } from "./integracoes/evolution";
import { baixarImagem } from "./whatsapp";

/**
 * Foto de perfil dos contatos em Conversas (24/11/2026), espelhada do WhatsApp. De minuto em
 * minuto o painel busca a foto de alguns contatos que falaram nos últimos 7 dias: primeiro os que
 * nunca foram buscados, depois os de mais de 24 h. Sem foto (ou escondida pela privacidade do
 * contato) = mostra a inicial. Grupos e números escondidos (@lid) ficam sem foto.
 */
export const FOTO_CONTATO_VALIDADE_MS = 24 * 3600_000;

export async function atualizarFotosContatos(
  db: Db,
  evo: Evolution,
  opcoes: {
    limite?: number;
    agora?: Date;
    baixar?: (url: string) => Promise<string | null>;
  } = {},
): Promise<number> {
  const agora = opcoes.agora ?? new Date();
  const baixar = opcoes.baixar ?? baixarImagem;
  const recente = new Date(agora.getTime() - 7 * 86_400_000);
  const vencida = new Date(agora.getTime() - FOTO_CONTATO_VALIDADE_MS);
  const lista = await db
    .selectDistinct({
      id: contatos.id,
      telefone: contatos.telefone,
      foto: contatos.foto,
      nunca: sql<boolean>`${contatos.fotoAtualizadaEm} is null`,
      instancia: clinicaWhatsapp.instancia,
    })
    .from(contatos)
    .innerJoin(
      clinicaWhatsapp,
      eq(clinicaWhatsapp.clinicaId, contatos.clinicaId),
    )
    .innerJoin(conversas, eq(conversas.contatoId, contatos.id))
    .innerJoin(mensagens, eq(mensagens.conversaId, conversas.id))
    .where(
      and(
        eq(clinicaWhatsapp.status, "conectado"),
        // as fotos vêm da Evolution; cliente da API oficial fica de fora (03/12/2026)
        eq(clinicaWhatsapp.conexao, "evolution"),
        sql`${contatos.telefone} not like '%@%'`,
        gt(mensagens.criadaEm, recente),
        or(
          isNull(contatos.fotoAtualizadaEm),
          lt(contatos.fotoAtualizadaEm, vencida),
        ),
      ),
    )
    .orderBy(desc(sql`${contatos.fotoAtualizadaEm} is null`))
    .limit(opcoes.limite ?? 10);
  let mudou = 0;
  for (const c of lista) {
    if (!c.instancia) continue;
    let foto: string | null = c.foto;
    try {
      const url = await evo.fotoDoContato(c.instancia, c.telefone);
      foto = url ? await baixar(url) : null;
    } catch {
      // Evolution fora do ar: tenta de novo daqui a 24 h (marca a data mesmo assim)
    }
    await db
      .update(contatos)
      .set({ foto, fotoAtualizadaEm: agora })
      .where(eq(contatos.id, c.id));
    if (foto !== c.foto) mudou++;
  }
  if (mudou) avisarTelaMudou();
  return mudou;
}
