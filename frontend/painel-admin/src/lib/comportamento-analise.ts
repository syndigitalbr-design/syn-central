import type Anthropic from "@anthropic-ai/sdk";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas } from "@/db/schema";
import { arvoreComportamento, ehPrioridade, lerComportamento } from "./ia-contexto";
import { custoDoUso, tokensEscritos, tokensLidos } from "./ia-modelos";
import { entradaDaFerramenta } from "./ia-ferramenta";
import { lerChave } from "./integracoes/chaves";
import { criarClienteIa, type ClienteIa } from "./simulador";

/**
 * COMPORTAMENTO A PARTIR DAS CONVERSAS (10/12/2026, pedido do Matheus). Você manda conversas reais
 * (o arquivo de "Exportar conversas", texto colado ou as últimas do painel); a IA analisa como os
 * CLIENTES escrevem e como o RESPONSÁVEL/equipe responde (mais direto, formal, com emoji…) e escolhe as
 * opções do Comportamento da IA que mais combinam, com o motivo de cada uma.
 *
 * IA = entender o jeito das conversas. SISTEMA = só aceitar opções que existem no catálogo, respeitar
 * "escolha uma" e NÃO salvar sozinho: a tela marca as caixinhas e você clica em Salvar comportamento.
 */
export const MODELO_ANALISE = "claude-sonnet-5-5";
export const MAX_TEXTO_ANALISE = 300_000;

export type EscolhaNicho = { nichoId: string; nicho: string; subIds: string[]; subs: string[]; motivo: string };
export type AnaliseComportamento = { resumo: string; escolhas: EscolhaNicho[] };

const FERRAMENTA: Anthropic.Beta.Messages.BetaTool = {
  name: "comportamento",
  description: "Devolve o resumo do jeito das conversas e, para cada nicho que as conversas permitem decidir, as opções escolhidas com o motivo.",
  input_schema: {
    type: "object",
    properties: {
      resumo: { type: "string", description: "Até 4 frases simples: como os clientes escrevem e como o responsável/equipe responde." },
      escolhas: {
        type: "array",
        items: {
          type: "object",
          properties: {
            nichoId: { type: "string" },
            subIds: { type: "array", items: { type: "string" }, description: "Ids das opções escolhidas. Em nicho 'escolha uma', no máximo 1." },
            motivo: { type: "string", description: "Uma frase simples, com um exemplo tirado das conversas." },
          },
          required: ["nichoId", "subIds", "motivo"],
        },
      },
    },
    required: ["resumo", "escolhas"],
  },
};

const SISTEMA = [
  "Você ajuda a configurar o jeito de uma IA que atende os clientes de uma empresa pelo WhatsApp.",
  "Recebe CONVERSAS REAIS da empresa e um CATÁLOGO de comportamentos (nichos, cada um com opções).",
  "Analise: como os clientes escrevem (curto ou longo, formal ou informal, emojis, pressa, dúvidas comuns) e, principalmente, como o responsável ou a equipe responde quando é uma pessoa (tom, tamanho, se é direto, se usa emoji, como cumprimenta, como fala de preço e de horário).",
  "Escolha, para cada nicho que as conversas permitem decidir, as opções que fariam a IA responder como o melhor atendimento dessas conversas. Use só ids do catálogo. Em nicho 'escolha uma', no máximo uma opção. Nicho sem evidência nas conversas: deixe de fora.",
  "Responda chamando a ferramenta comportamento.",
].join("\n");

export type DepsAnalise = { criar?: (chave: string) => ClienteIa; chave?: (db: Db) => Promise<string | undefined> };

export async function analisarComportamento(db: Db, clinicaId: string, conversas: string, deps: DepsAnalise = {}): Promise<AnaliseComportamento> {
  const texto = conversas.trim().slice(0, MAX_TEXTO_ANALISE);
  if (texto.length < 200) throw new Error("Conversa curta demais para analisar. Mande mais conversas.");
  const nichos = arvoreComportamento(await lerComportamento(db)).filter((n) => !ehPrioridade(n) && n.subs.length);
  if (!nichos.length) throw new Error("Não há opções de comportamento cadastradas (Configurações → Comportamento da IA).");
  const [cli] = await db.select({ nome: clinicas.nome, nicho: clinicas.nicho, limite: clinicaIa.limiteMensalCentavos, gasto: clinicaIa.gastoMesCentavos }).from(clinicas).leftJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id)).where(eq(clinicas.id, clinicaId));
  if (!cli) throw new Error("Cliente não encontrado.");
  const k = await (deps.chave ?? ((b: Db) => lerChave(b, "ANTHROPIC_API_KEY")))(db);
  if (!k) throw new Error("Falta a chave da Anthropic (Configurações → APIs).");
  const catalogo = nichos.map((n) => ({ nichoId: n.id, nicho: n.nome, escolha: n.escolha === "uma" ? "escolha uma" : "pode combinar", opcoes: n.subs.map((s) => ({ id: s.id, nome: s.nome, explica: (s.descricao || s.texto).slice(0, 300) })) }));
  const r = await (deps.criar ?? criarClienteIa)(k).beta.messages.create(
    {
      model: MODELO_ANALISE,
      max_tokens: 4000,
      system: `${SISTEMA}\n\nResponda SEMPRE chamando a ferramenta "comportamento" (nunca só em texto).`,
      tools: [FERRAMENTA],
      // o Sonnet 5.5 não aceita OBRIGAR a ferramenta (erro 400 com type "tool"): pede no sistema
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content: `EMPRESA: ${cli.nome} (${cli.nicho ?? "ramo não informado"})\n\n=== CATÁLOGO (JSON) ===\n${JSON.stringify(catalogo)}\n\n=== CONVERSAS ===\n${texto}` }],
    },
    { timeout: 120_000, maxRetries: 1 },
  );
  const { contarCusto } = await import("./ia-atendente");
  await contarCusto(db, clinicaId, Math.round((custoDoUso(MODELO_ANALISE, r.usage) ?? 0) * 1_000_000), { tipo: "analise", modelo: MODELO_ANALISE, entrada: tokensLidos(r.usage), saida: tokensEscritos(r.usage) });
  const uso = { input: entradaDaFerramenta(r.content) } as { input?: { resumo?: unknown; escolhas?: unknown } };
  return limparAnalise(uso?.input, nichos);
}

/** Só passa o que existe no catálogo; "escolha uma" fica com uma opção; nicho repetido conta uma vez. */
export function limparAnalise(bruto: { resumo?: unknown; escolhas?: unknown } | undefined, nichos: { id: string; nome: string; escolha?: string; subs: { id: string; nome: string }[] }[]): AnaliseComportamento {
  const resumo = typeof bruto?.resumo === "string" ? bruto.resumo.trim().slice(0, 1200) : "";
  const escolhas: EscolhaNicho[] = [];
  for (const e of Array.isArray(bruto?.escolhas) ? bruto.escolhas : []) {
    const x = e as { nichoId?: unknown; subIds?: unknown; motivo?: unknown };
    const n = nichos.find((y) => y.id === x.nichoId);
    if (!n || escolhas.some((y) => y.nichoId === n.id)) continue;
    let subs = n.subs.filter((s) => Array.isArray(x.subIds) && x.subIds.includes(s.id));
    if (n.escolha === "uma") subs = subs.slice(0, 1);
    if (!subs.length) continue;
    escolhas.push({ nichoId: n.id, nicho: n.nome, subIds: subs.map((s) => s.id), subs: subs.map((s) => s.nome), motivo: typeof x.motivo === "string" ? x.motivo.trim().slice(0, 400) : "" });
  }
  return { resumo, escolhas };
}
