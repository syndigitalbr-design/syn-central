import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { preferencias } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { lerComportamento, type Categoria } from "./ia-contexto";

/**
 * Subnichos novos que entram UMA vez no Comportamento já gravado (cada um com a sua marca em
 * `preferencias`). Se o sócio apagar depois, não volta.
 */
export const NICHO_NOME = "syn:uso-do-nome-da-pessoa";
export const SUB_NOME_SAUDACAO: Categoria = {
  id: `${NICHO_NOME}:na-saudacao-e-nos-momentos-importantes`,
  nichoId: NICHO_NOME,
  nome: "Na saudação e nos momentos importantes (se já souber)",
  descricao: "Se o sistema já sabe o nome, cumprimenta pelo nome e volta a usar ao confirmar, dar uma notícia importante e se despedir. Nunca pergunta o nome por causa disso.",
  texto: [
    "Uso do nome: só use o nome se ele já aparece em \"Sobre a pessoa desta conversa\". NUNCA pergunte o nome por causa desta regra.",
    "Use o primeiro nome na saudação (ex.: \"Bom dia, Maria!\") e de novo só nos momentos importantes: ao confirmar horário, valor ou pedido; ao dar uma notícia importante; e ao se despedir.",
    "Fora disso, não repita o nome (no máximo uma vez a cada 4 mensagens). Sem saber o nome, cumprimente sem nome, com naturalidade.",
  ].join("\n"),
  ativo: false,
};

export async function instalarNomeSaudacao(db: Db): Promise<boolean> {
  const feito = await db.transaction(async (tx) => {
    const [p] = await tx.select().from(preferencias).where(eq(preferencias.chave, "ia.comportamento")).for("update");
    const antes = Array.isArray(p?.valor) ? (p.valor as Categoria[]) : await lerComportamento(tx as unknown as Db);
    const [marca] = await tx.insert(preferencias).values({ chave: "ia.comportamento.nome-saudacao", valor: { em: new Date().toISOString() } }).onConflictDoNothing().returning({ chave: preferencias.chave });
    if (!marca || !antes.some((c) => c.id === NICHO_NOME) || antes.some((c) => c.id === SUB_NOME_SAUDACAO.id)) return false;
    // entra logo depois do "Só na saudação" (ou no fim do nicho)
    const ultimoDoNicho = antes.reduce((i, c, j) => (c.nichoId === NICHO_NOME ? j : i), -1);
    const iSaudacao = antes.findIndex((c) => c.nichoId === NICHO_NOME && /sauda/i.test(c.nome));
    const pos = (iSaudacao >= 0 ? iSaudacao : ultimoDoNicho) + 1;
    const valor = [...antes.slice(0, pos), SUB_NOME_SAUDACAO, ...antes.slice(pos)];
    await tx
      .insert(preferencias)
      .values({ chave: "ia.comportamento", valor })
      .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date(), atualizadoPor: null } });
    return true;
  });
  if (feito) avisarTelaMudou();
  return feito;
}
