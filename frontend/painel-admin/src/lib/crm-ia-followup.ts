import { desc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { crmContatos, crmInteracoes } from "@/db/schema";
import { NOMES_ETAPA } from "./crm";
import { NOMES_RESULTADO, NOMES_TIPO } from "./crm-interacoes";
import type { ClienteIa } from "./simulador";

/**
 * FOLLOW-UP COM IA PARA OS LEADS DA SYN (25/11/2026). A IA lê a ficha e a linha do tempo do lead
 * e escreve UMA mensagem de follow-up pronta para o canal escolhido. Ela NÃO é enviada sozinha:
 * aparece na tela com os botões "WhatsApp com texto" / "Copiar" (o número da SYN não corre risco
 * de bloqueio por disparo automático). Usa o modelo mais barato (Haiku).
 */
export const MODELO_FOLLOWUP = "claude-haiku-5-5";
const CANAIS = ["whatsapp", "dm_instagram", "email", "msg_linkedin"] as const;
export type CanalFollowup = (typeof CANAIS)[number];

const SISTEMA = `Você escreve mensagens de follow-up de vendas para a SYN, empresa que coloca uma atendente com IA no WhatsApp de clínicas e pequenas empresas (tira dúvidas, agenda e chama um humano quando precisa).
Regras:
- Português do Brasil, tom humano e simpático, como uma pessoa real escrevendo, sem parecer robô nem propaganda.
- Curta: no máximo 3 frases para WhatsApp/DM/LinkedIn; e-mail pode ter um parágrafo a mais.
- Use o que já aconteceu com o lead (a linha do tempo) para não repetir a mesma abordagem e retomar de onde parou.
- Termine com UMA pergunta simples que facilite responder (ex.: um horário, sim/não).
- No máximo 1 emoji. Nada de colchetes, campos para preencher ou assinatura inventada.
- Responda SÓ com o texto da mensagem, sem explicações.`;

export async function escreverFollowup(db: Db, cliente: ClienteIa, contatoId: string, canal: string, instrucao = "") {
  if (!(CANAIS as readonly string[]).includes(canal)) throw new Error("Escolha o canal da mensagem.");
  const [lead] = await db.select().from(crmContatos).where(eq(crmContatos.id, contatoId));
  if (!lead) throw new Error("Lead não encontrado.");
  const linhas = await db
    .select({ tipo: crmInteracoes.tipo, resultado: crmInteracoes.resultado, conteudo: crmInteracoes.conteudo, data: crmInteracoes.data })
    .from(crmInteracoes)
    .where(eq(crmInteracoes.contatoId, contatoId))
    .orderBy(desc(crmInteracoes.data))
    .limit(12);
  const dia = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
  const historico = linhas
    .reverse()
    .map((l) => `- ${dia(l.data)}: ${NOMES_TIPO[l.tipo]}${l.resultado ? ` (${NOMES_RESULTADO[l.resultado]})` : ""}${l.conteudo ? `: ${l.conteudo.slice(0, 300)}` : ""}`)
    .join("\n");
  const ficha = [
    `Empresa: ${lead.empresa}`,
    lead.responsavel && `Pessoa de contato: ${lead.responsavel}${lead.cargo ? ` (${lead.cargo})` : ""}`,
    lead.nicho && `Segmento: ${lead.nicho}`,
    lead.cidade && `Cidade: ${lead.cidade}`,
    `Etapa no funil: ${NOMES_ETAPA[lead.etapa]}`,
    lead.observacoes && `Observações: ${lead.observacoes.slice(0, 600)}`,
  ]
    .filter(Boolean)
    .join("\n");
  const pedido = `Canal: ${NOMES_TIPO[canal as CanalFollowup]}
${ficha}

Linha do tempo (mais antigo primeiro):
${historico || "- nenhum contato registrado ainda (é o primeiro contato)"}
${instrucao.trim() ? `\nPedido extra de quem vai enviar: ${instrucao.trim().slice(0, 500)}` : ""}

Escreva a mensagem de follow-up.`;

  const r = await cliente.beta.messages.create({
    model: MODELO_FOLLOWUP,
    max_tokens: 500,
    system: SISTEMA,
    messages: [{ role: "user", content: pedido }],
  });
  if (r.stop_reason === "refusal") throw new Error("A IA não quis escrever essa mensagem. Tente outro pedido.");
  const texto = r.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("")
    .trim();
  if (!texto) throw new Error("A IA não escreveu nada. Tente de novo.");
  return texto;
}
