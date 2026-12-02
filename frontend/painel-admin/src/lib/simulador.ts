import { extrairSinais } from "./sinais-ia";
import Anthropic from "@anthropic-ai/sdk";
import { ROTULO_AGORA } from "./agenda-ia";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa } from "@/db/schema";
import {
  custoDoUso,
  modeloDaTabela,
  tokensEscritos,
  tokensLidos,
} from "./ia-modelos";
import { lerChave } from "./integracoes/chaves";

/**
 * Simulador de prompt (aba IA): o painel pergunta direto à Claude (API da Anthropic, chave em
 * Configurações → APIs) o que a IA responderia. NÃO envia no WhatsApp, NÃO grava conversas, NÃO
 * soma no gasto do mês. O histórico fica só na tela.
 *
 * O pedido é montado por `montarPedidoIa`, que é exatamente o que o motor do n8n deve mandar no
 * WhatsApp (docs/specs/contrato-n8n.md → "Pedido para a IA"): o prompt vai como instrução de
 * sistema SEM NADA acrescentado, para a IA obedecer só ao que vocês escreveram.
 */
export const HISTORICO_MAX = 30;
export const MAX_TOKENS = 2048;

export type FalaSimulada = { de: "cliente" | "ia"; texto: string; em: string };
export type PedidoSimulacao = {
  prompt: string;
  versaoPrompt: "rascunho" | "publicado";
  historico: FalaSimulada[];
  mensagem: string;
};
export type RespostaSimulacao =
  | {
      ok: true;
      resposta: string;
      partes?: string[];
      modelo: string;
      custoUsd: number | null;
      tokensEntrada: number;
      tokensSaida: number;
    }
  | { ok: false; erro: string };

/** O mínimo do cliente da Anthropic que o simulador usa (nos testes, uma versão de mentira). */
export type ClienteIa = Pick<Anthropic, "beta">;
export const criarClienteIa = (apiKey: string): ClienteIa =>
  new Anthropic({ apiKey, maxRetries: 1, timeout: 60_000 });

/**
 * Monta o pedido para a IA (o mesmo formato para o simulador e para o motor do n8n):
 * - `system` = o prompt, exatamente como foi escrito (sozinho), ou blocos antes dele (comportamento,
 *   agenda, base de dados — ver ia-contexto.ts) com o prompt intacto por último;
 * - mensagens = as últimas falas (contato → "user", IA → "assistant") + a mensagem nova;
 * - começa sempre por uma fala do contato e junta falas seguidas do mesmo lado.
 */
const dinamico = (t: string) =>
  t.startsWith(ROTULO_AGORA) || t.startsWith("Agenda consultada agora");
function ultimoFixo(blocos: string[]) {
  for (let i = blocos.length - 1; i >= 0; i--)
    if (!dinamico(blocos[i])) return i;
  return blocos.length - 1;
}

function montarSystem(sistema: string | string[]) {
  if (typeof sistema === "string")
    return sistema.trim() ? { system: sistema } : {};
  const blocos = sistema.filter((t) => t.trim());
  if (!blocos.length) return {};
  return {
    // a marca de cache vai no último bloco FIXO: data, hora e agenda (no fim) mudam a cada resposta
    system: blocos.map((text, i) => ({
      type: "text" as const,
      text,
      ...(i === ultimoFixo(blocos)
        ? { cache_control: { type: "ephemeral" as const } }
        : {}),
    })),
  };
}

/** Modelos que aceitam a troca automática de modelo quando um filtro recusa (documentação da Anthropic). */
export const aceitaFallback = (modelo: string) =>
  /^claude-(opus-5-5|sonnet-5-5|opus-5|fable-5)/.test(modelo);

export function montarPedidoIa(
  modelo: string,
  sistema: string | string[],
  historico: FalaSimulada[],
  mensagem: string,
) {
  const falas = [
    ...historico.slice(-HISTORICO_MAX),
    { de: "cliente" as const, texto: mensagem, em: "" },
  ]
    .map((f) => ({
      role: f.de === "cliente" ? ("user" as const) : ("assistant" as const),
      content: f.texto.trim().slice(0, 4000),
    }))
    .filter((f) => f.content);
  while (falas.length && falas[0].role !== "user") falas.shift();
  const messages: { role: "user" | "assistant"; content: string }[] = [];
  for (const f of falas) {
    const ultima = messages.at(-1);
    if (ultima && ultima.role === f.role) ultima.content += `\n${f.content}`;
    else messages.push({ ...f });
  }
  return {
    model: modelo,
    max_tokens: MAX_TOKENS,
    // blocos: o último leva a marca de cache (as próximas respostas leem o mesmo texto mais barato).
    // Prompt vazio (IA "crua") e nada mais: vai sem `system`.
    ...montarSystem(sistema),
    messages,
    // conversa de atendimento: esforço baixo já responde bem e sai mais barato e rápido
    output_config: { effort: "low" as const },
    // se a IA recusar por um filtro de segurança, a Anthropic tenta outro modelo sozinha. SÓ nos
    // modelos que aceitam (03/12/2026): o Haiku 5.5 não tem essa troca e o pedido com ela falhava
    ...(aceitaFallback(modelo)
      ? {
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default" as const,
        }
      : {}),
  };
}

/** Faz a simulação. Nunca lança: erro vira mensagem em português para mostrar na conversa. */
export async function simular(
  db: Db,
  clinicaId: string,
  p: PedidoSimulacao,
  criar: (apiKey: string) => ClienteIa = criarClienteIa,
): Promise<RespostaSimulacao> {
  if (!p.mensagem.trim()) return { ok: false, erro: "Escreva uma mensagem." };
  const [ia] = await db
    .select({
      modelo: clinicaIa.modelo,
      ritmoModo: clinicaIa.ritmoModo,
      ritmo: clinicaIa.ritmo,
    })
    .from(clinicaIa)
    .where(eq(clinicaIa.clinicaId, clinicaId));
  if (!ia) return { ok: false, erro: "Cliente não encontrado." };
  if (!modeloDaTabela(ia.modelo))
    return {
      ok: false,
      erro: "Escolha o modelo da IA (abaixo, em “Modo IA: modelo e limite”) e salve.",
    };
  const chave = await lerChave(db, "ANTHROPIC_API_KEY");
  if (!chave)
    return {
      ok: false,
      erro: "Falta a chave da Anthropic: Configurações → APIs → “Chave da Anthropic (Claude)”.",
    };

  try {
    const { montarSistema } = await import("./ia-contexto");
    // FIEL AO WHATSAPP (03/12/2026): a mesma montagem, inclusive a instrução de quebrar em partes no modo realista
    const realista = ia.ritmoModo === "realista";
    let sistema = await montarSistema(db, clinicaId, p.prompt, new Date());
    const { BLOCO_PARTES, dividirResposta, lerRitmo } =
      await import("./ritmo-ia");
    if (realista) {
      const { ROTULO_AGORA } = await import("./agenda-ia");
      const blocos = typeof sistema === "string" ? [sistema] : [...sistema];
      const i = blocos.findIndex((b) => b.startsWith(ROTULO_AGORA));
      blocos.splice(i < 0 ? blocos.length : i, 0, BLOCO_PARTES);
      sistema = blocos;
    }
    const r = await criar(chave).beta.messages.create(
      montarPedidoIa(ia.modelo, sistema, p.historico, p.mensagem),
    );
    // o gasto do teste também é gasto de verdade: vai para o livro (03/12/2026)
    const { contarCusto } = await import("./ia-atendente");
    // tokens lidos = prompt + comportamento + base + histórico + mensagem, inclusive o que veio do cache
    const usoE = tokensLidos(r.usage);
    const usoS = tokensEscritos(r.usage);
    const custo = custoDoUso(ia.modelo, r.usage);
    await contarCusto(db, clinicaId, Math.round((custo ?? 0) * 1_000_000), {
      tipo: "simulador",
      modelo: r.model,
      entrada: usoE,
      saida: usoS,
    });
    if (r.stop_reason === "refusal") {
      return {
        ok: false,
        erro: "A IA se recusou a responder essa mensagem (filtro de segurança da Anthropic). Reformule o teste ou o prompt.",
      };
    }
    // a marca escondida dos avisos não aparece no teste (igual ao WhatsApp)
    const bruto = extrairSinais(
      r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""),
      true,
    ).texto;
    const partes = realista
      ? dividirResposta(bruto, lerRitmo(ia.ritmo).maxPartes)
      : [
          bruto
            .replace(/\[\[SYN:PARTE\]\]/g, "")
            .replace(/\n{3,}/g, "\n\n")
            .trim(),
        ];
    const resposta = partes.join("\n\n");
    const entrada = usoE;
    const saida = usoS;
    return {
      ok: true,
      resposta: resposta || "(a IA não escreveu nada)",
      partes: partes.filter(Boolean),
      modelo: r.model,
      custoUsd: custo,
      tokensEntrada: entrada,
      tokensSaida: saida,
    };
  } catch (e) {
    return { ok: false, erro: explicarErro(e) };
  }
}

/** Erro da API → frase em português (do mais específico para o mais geral). */
function explicarErro(e: unknown): string {
  if (
    e instanceof Anthropic.AuthenticationError ||
    e instanceof Anthropic.PermissionDeniedError
  ) {
    return "A Anthropic recusou a chave. Confira a “Chave da Anthropic (Claude)” em Configurações → APIs.";
  }
  if (e instanceof Anthropic.NotFoundError)
    return "Esse modelo não está disponível para a chave cadastrada. Escolha outro modelo.";
  if (e instanceof Anthropic.RateLimitError)
    return "Muitos pedidos seguidos (limite da Anthropic). Espere alguns segundos e tente de novo.";
  if (e instanceof Anthropic.BadRequestError)
    return `A Anthropic recusou o pedido: ${e.message.slice(0, 200)}`;
  if (e instanceof Anthropic.APIConnectionError)
    return "Sem conexão com a Anthropic agora. Tente de novo em instantes.";
  if (e instanceof Anthropic.APIError)
    return `A Anthropic respondeu erro ${e.status ?? ""}. Tente de novo em instantes.`.replace(
      "  ",
      " ",
    );
  return e instanceof Error ? e.message : "Erro desconhecido.";
}
