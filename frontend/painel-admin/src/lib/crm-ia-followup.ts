import { desc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { crmContatos, crmInteracoes, preferencias } from "@/db/schema";
import { NOMES_CANAL, NOMES_ETAPA, NOMES_TEMPERATURA } from "./crm";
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

/**
 * MODELO DA MENSAGEM (07/12/2026, pedido do Matheus): o jeito padrão de abordar, que vocês podem trocar
 * na aba Prospectar. A IA segue o modelo e adapta ao segmento do lead (estética não fala de "cortar").
 */
export const MODELO_PADRAO_MENSAGEM = `Bom dia, tudo bem? Aqui é o Matheus, da SYN Group.
Quando chega mensagem no WhatsApp enquanto vocês estão cortando, quem responde?`;
const CHAVE_MODELO = "crm.modelo_mensagem_ia";

export async function lerModeloMensagem(db: Db): Promise<string> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, CHAVE_MODELO));
  return typeof p?.v === "string" && p.v.trim() ? p.v : MODELO_PADRAO_MENSAGEM;
}

export async function salvarModeloMensagem(db: Db, adminId: string | null, texto: string) {
  const t = texto.trim().slice(0, 2000);
  await db
    .insert(preferencias)
    .values({ chave: CHAVE_MODELO, valor: t, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: t, atualizadoEm: new Date(), atualizadoPor: adminId } });
}

/** Bom dia de 0h até 12h; boa tarde de 12h01 até 18h59; boa noite das 19h até meia-noite (Brasília). */
export function saudacao(agora = new Date()) {
  const [h, m] = agora
    .toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false })
    .split(":")
    .map(Number);
  const min = (h % 24) * 60 + m;
  return min <= 12 * 60 ? "Bom dia" : min < 19 * 60 ? "Boa tarde" : "Boa noite";
}

/** Garante a saudação certa no começo, mesmo se a IA errar. */
export function corrigirSaudacao(texto: string, agora = new Date()) {
  return texto.replace(/^(\s*)(bom dia|boa tarde|boa noite)/i, (_, esp: string) => `${esp}${saudacao(agora)}`);
}

export async function escreverFollowup(
  db: Db,
  cliente: ClienteIa,
  contatoId: string,
  canal: string,
  instrucao = "",
  o: { quem?: string; agora?: Date } = {},
) {
  const agora = o.agora ?? new Date();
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
    lead.cidade && `Cidade: ${lead.cidade}${lead.bairro ? ` (bairro ${lead.bairro})` : ""}`,
    `Etapa no funil: ${NOMES_ETAPA[lead.etapa]}`,
    `Temperatura: ${NOMES_TEMPERATURA[lead.temperatura]}`,
    lead.canalOrigem && `Origem: ${NOMES_CANAL[lead.canalOrigem]}`,
    lead.origem && `Grupo/lista: ${lead.origem}`,
    lead.porque && `Por que é um bom lead: ${lead.porque.slice(0, 400)}`,
    lead.instagram && `Instagram: ${lead.instagram}`,
    lead.site && `Site: ${lead.site}`,
    lead.tags?.length && `Etiquetas: ${lead.tags.join(", ")}`,
    lead.observacoes && `Observações: ${lead.observacoes.slice(0, 1200)}`,
  ]
    .filter(Boolean)
    .join("\n");
  const modelo = await lerModeloMensagem(db);
  const pedido = `Canal: ${NOMES_TIPO[canal as CanalFollowup]}
${ficha}

Linha do tempo (mais antigo primeiro):
${historico || "- nenhum contato registrado ainda (é o primeiro contato)"}
${instrucao.trim() ? `\nPedido extra de quem vai enviar: ${instrucao.trim().slice(0, 500)}` : ""}

Modelo de mensagem da SYN (siga a estrutura e o tom dele):
"""
${modelo}
"""
Como usar o modelo:
- A saudação certa agora é "${saudacao(agora)}" (horário de Brasília). Use exatamente ela no começo.
- Quem vai enviar se chama ${o.quem?.trim() || "Matheus"}: use esse nome no lugar do nome que estiver no modelo.
- Leia a ficha inteira (segmento, observações, por que é um bom lead) e ADAPTE o modelo ao negócio do lead: troque o que for de outro ramo pelo equivalente do ramo dele (ex.: o modelo fala de "cortando" porque foi escrito para barbearia; numa clínica de estética vira algo como "atendendo uma cliente", numa clínica odontológica "atendendo um paciente"). Nunca fale de algo que não existe no negócio do lead.
- ${historico ? "Já houve contato antes: não repita a primeira abordagem; retome de onde parou, mantendo o estilo do modelo." : "É o primeiro contato: siga o modelo bem de perto."}

Escreva a mensagem.`;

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
  return corrigirSaudacao(texto, agora);
}
