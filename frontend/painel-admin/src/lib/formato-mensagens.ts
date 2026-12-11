import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, preferencias } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { categoriasDoCliente, lerComportamento, type Categoria } from "./ia-contexto";

/**
 * FORMATO DAS MENSAGENS: TUDO JUNTO OU PICOTADA (10/12/2026, pedido do Matheus). Um nicho do
 * Comportamento da IA, ligado ao sistema de envio:
 *  - IA: o prompt do subnicho ensina ONDE quebrar (uma ideia por mensagem, linha em branco entre elas);
 *  - SISTEMA: quebra nas linhas em branco e manda cada parte com o "digitando" do tamanho dela (o mesmo
 *    envio do modo Realista do Ritmo), mesmo com o Ritmo no padrão. "Tudo junto" manda uma mensagem só,
 *    mesmo com o Ritmo no Realista. Sem escolha neste nicho, vale o Ritmo das respostas, como antes.
 */
export const NICHO_FORMATO = "syn:mensagens-picotadas";
export const SUB_FORMATO = {
  junto: `${NICHO_FORMATO}:tudo-junto`,
  pouco: `${NICHO_FORMATO}:pouco-picotada`,
  picotada: `${NICHO_FORMATO}:picotada`,
} as const;
export type Formato = keyof typeof SUB_FORMATO;

const REGRAS_QUEBRA = "Nunca quebre no meio de uma frase, de um valor, de um endereço ou de uma lista. Uma frase curta sozinha fica numa mensagem só. Não use marcadores nem numeração para separar as mensagens: só a linha em branco.";

export const CATALOGO_FORMATO: Categoria[] = [
  { id: NICHO_FORMATO, nome: "Mensagens picotadas (tudo junto ou em partes)", texto: "", ativo: true, escolha: "uma" },
  {
    id: SUB_FORMATO.junto,
    nichoId: NICHO_FORMATO,
    nome: "Tudo numa mensagem só",
    descricao: "Uma mensagem por resposta, em parágrafos curtos. Mesmo com o Ritmo no Realista.",
    texto: "Formato das mensagens: responda tudo numa mensagem só. Se a resposta for longa, use parágrafos curtos dentro da mesma mensagem.",
    ativo: false,
  },
  {
    id: SUB_FORMATO.pouco,
    nichoId: NICHO_FORMATO,
    nome: "Pouco picotada (2 a 3 mensagens)",
    descricao: "Quebra em poucas mensagens, juntando o que é do mesmo assunto. Cada uma com o seu 'digitando'.",
    texto: [
      "Formato das mensagens: escreva como uma pessoa no WhatsApp, em 2 ou 3 mensagens curtas, separando cada mensagem com UMA LINHA EM BRANCO.",
      "Junte na mesma mensagem o que é do mesmo assunto (ex.: cumprimento + resposta curta; endereço + horário).",
      REGRAS_QUEBRA,
    ].join("\n"),
    ativo: false,
  },
  {
    id: SUB_FORMATO.picotada,
    nichoId: NICHO_FORMATO,
    nome: "Picotada (como gente digitando)",
    descricao: "Uma ideia por mensagem, até 6 mensagens, cada uma com o seu 'digitando'. O jeito mais humano.",
    texto: [
      "Formato das mensagens: escreva como uma pessoa digitando no WhatsApp, UMA IDEIA POR MENSAGEM, separando cada mensagem com UMA LINHA EM BRANCO (até 6 mensagens).",
      "Ordem natural: o cumprimento; a resposta direta (sim/não, valor); cada informação importante na sua mensagem (endereço numa, horários noutra, cada opção numa); e a pergunta final sozinha na última.",
      "Exemplo do jeito (não copie o conteúdo):",
      "Bom dia! Tudo bem sim.",
      "",
      "Pode trazer sim. Fica R$ 50 o serviço.",
      "",
      "Se preferir vir aqui, é na Rua das Flores, 100, Centro",
      "",
      "de segunda a sexta das 9h às 18h",
      "",
      "Se quiser que a gente busque, a taxa é R$ 10.",
      "",
      "Qual dos dois fica melhor pra você?",
      REGRAS_QUEBRA,
    ].join("\n"),
    ativo: false,
  },
];

/** O formato escolhido para o cliente (pelo Comportamento dele ou o padrão da SYN). null = segue o Ritmo. */
export async function formatoDoCliente(db: Db, clinicaId: string): Promise<Formato | null> {
  const [ia] = await db.select({ ids: clinicaIa.comportamentoIds }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const valem = categoriasDoCliente(await lerComportamento(db), ia?.ids ?? null);
  for (const [f, id] of Object.entries(SUB_FORMATO) as [Formato, string][]) if (valem.some((c) => c.id === id)) return f;
  return null;
}

/**
 * SISTEMA: quebrar ou não, em até quantas partes, e se vai a instrução antiga do Realista (BLOCO_PARTES;
 * só quando ninguém escolheu o formato, para não brigar com o prompt do subnicho).
 */
export function decidirPartes(ritmoModo: string, formato: Formato | null, maxRitmo: number) {
  if (formato === "junto") return { quebrar: false, maxPartes: 1, blocoPartes: false };
  if (formato === "pouco") return { quebrar: true, maxPartes: 3, blocoPartes: false };
  if (formato === "picotada") return { quebrar: true, maxPartes: Math.max(6, maxRitmo), blocoPartes: false };
  const realista = ritmoModo === "realista";
  return { quebrar: realista, maxPartes: maxRitmo, blocoPartes: realista };
}

/** Põe o nicho no Comportamento UMA vez (quando o painel sobe). Se já existe (ou foi apagado depois), não mexe. */
export async function instalarFormatoMensagens(db: Db): Promise<boolean> {
  const feito = await db.transaction(async (tx) => {
    const [p] = await tx.select().from(preferencias).where(eq(preferencias.chave, "ia.comportamento")).for("update");
    // sem lista gravada ainda: parte do catálogo padrão (o mesmo que a tela mostra)
    const antes = Array.isArray(p?.valor) ? (p.valor as Categoria[]) : await lerComportamento(tx as unknown as Db);
    const [marca] = await tx.insert(preferencias).values({ chave: "ia.comportamento.formato", valor: { em: new Date().toISOString() } }).onConflictDoNothing().returning({ chave: preferencias.chave });
    if (!marca || antes.some((c) => c.id === NICHO_FORMATO)) return false;
    const valor = [...antes, ...CATALOGO_FORMATO];
    await tx
      .insert(preferencias)
      .values({ chave: "ia.comportamento", valor })
      .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date(), atualizadoPor: null } });
    return true;
  });
  if (feito) avisarTelaMudou();
  return feito;
}
