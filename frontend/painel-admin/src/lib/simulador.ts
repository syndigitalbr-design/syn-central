import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicaRegras, clinicas } from "@/db/schema";
import { lerChave } from "./integracoes/chaves";
import { chamarServico } from "./integracoes/http";

/**
 * Simulador de prompt (item J da lista A–L): manda a conversa de teste para o webhook de
 * simulação do n8n e devolve a resposta. NÃO envia no WhatsApp, NÃO grava conversas: o fluxo
 * do n8n segue docs/specs/contrato-simulacao.md. O histórico fica só na tela.
 */
export const VERSAO_CONTRATO = 1;
export const HISTORICO_MAX = 30;
export const TELEFONE_FICTICIO = "5500000000000";
const TEMPO_MS = 60_000;

export type FalaSimulada = { de: "cliente" | "ia"; texto: string; em: string };
export type PedidoSimulacao = {
  prompt: string;
  versaoPrompt: "rascunho" | "publicado";
  historico: FalaSimulada[];
  mensagem: string;
};
export type RespostaSimulacao =
  | { ok: true; resposta: string; passouParaHumano: boolean; custoCentavos: number | null; observacoes: string[] }
  | { ok: false; erro: string };

const NAO_LIGADO =
  "O simulador ainda não está ligado: falta o fluxo de simulação no n8n (Claude do navegador) e cadastrar em Configurações → APIs o “Webhook do simulador de prompt” e o “Segredo do simulador”.";

/** Monta o corpo do pedido (exatamente o formato do contrato). */
export async function montarCorpo(db: Db, clinicaId: string, p: PedidoSimulacao, agora = new Date()) {
  const [l] = await db
    .select({ fluxo: clinicas.n8nFluxoId, modelo: clinicaIa.modelo, regras: clinicaRegras })
    .from(clinicas)
    .innerJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id))
    .leftJoin(clinicaRegras, eq(clinicaRegras.clinicaId, clinicas.id))
    .where(eq(clinicas.id, clinicaId));
  if (!l) throw new Error("Cliente não encontrado.");
  return {
    versao_contrato: VERSAO_CONTRATO,
    simulacao: true,
    clinica_id: clinicaId,
    n8n_fluxo_id: l.fluxo,
    prompt: p.prompt,
    versao_prompt: p.versaoPrompt,
    modelo: l.modelo,
    regras: {
      horarios: l.regras?.horarios ?? {},
      pausa_humana_minutos: l.regras?.pausaHumanaMinutos ?? 120,
      mensagens: l.regras?.mensagens ?? {},
    },
    historico: p.historico.slice(-HISTORICO_MAX).map((f) => ({ de: f.de, texto: f.texto.slice(0, 4000), em: f.em })),
    mensagem: { texto: p.mensagem.slice(0, 4000), nome: "Contato de teste", telefone: TELEFONE_FICTICIO, em: agora.toISOString() },
  };
}

/** Lê a resposta do n8n com cuidado (campos opcionais, tipos errados viram padrão). */
export function lerResposta(status: number, dados: Record<string, unknown>): RespostaSimulacao {
  if (status === 401 || status === 403) return { ok: false, erro: "O n8n recusou o segredo do simulador. Confira o “Segredo do simulador” em Configurações → APIs." };
  if (status === 404) return { ok: false, erro: "O n8n não achou o webhook do simulador (o fluxo está publicado?)." };
  if (status >= 400) return { ok: false, erro: typeof dados.erro === "string" ? dados.erro : `O n8n respondeu erro ${status}.` };
  if (typeof dados.resposta !== "string") return { ok: false, erro: "O n8n respondeu sem o campo “resposta”." };
  return {
    ok: true,
    resposta: dados.resposta,
    passouParaHumano: dados.passou_para_humano === true,
    custoCentavos: typeof dados.custo_centavos === "number" ? dados.custo_centavos : null,
    observacoes: Array.isArray(dados.observacoes) ? dados.observacoes.filter((o): o is string => typeof o === "string").slice(0, 10) : [],
  };
}

/** Faz a simulação. Nunca lança: erro vira mensagem para mostrar na conversa de teste. */
export async function simular(db: Db, clinicaId: string, p: PedidoSimulacao, buscar?: typeof fetch): Promise<RespostaSimulacao> {
  if (!p.mensagem.trim()) return { ok: false, erro: "Escreva uma mensagem." };
  if (!p.prompt.trim()) return { ok: false, erro: "O prompt está vazio." };
  try {
    const [url, segredo] = await Promise.all([lerChave(db, "N8N_WEBHOOK_SIMULACAO"), lerChave(db, "N8N_SIMULACAO_SEGREDO")]);
    if (!url || !segredo) return { ok: false, erro: NAO_LIGADO };
    const corpo = await montarCorpo(db, clinicaId, p);
    const r = await chamarServico("n8n (simulador)", url, {
      metodo: "POST",
      cabecalhos: { "X-SYN-Simulacao": segredo },
      corpo,
      fetch: buscar,
      timeoutMs: TEMPO_MS,
    });
    return lerResposta(r.status, r.dados);
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Erro desconhecido." };
  }
}
