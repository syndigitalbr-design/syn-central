import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { preferencias } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import type { UsoIa } from "./ia-modelos";
import type { ClienteIa } from "./simulador";
import { normalizarEstrutura, normalizarRespostas, progresso, TIPOS_PERGUNTA, type Formulario } from "./formulario-base";

export * from "./formulario-base";

/**
 * FORMULÁRIO DO CLIENTE (09/12/2026, pedido do Matheus). A SYN monta (ou gera com IA) um
 * formulário de perguntas para CADA cliente, de QUALQUER nicho; o cliente responde no painel dele
 * (aba Formulário). Serve para colher tudo o que a IA precisa saber (preços, horários, regras…).
 *
 * Formato único para tudo:
 *  - seções com título; cada seção tem perguntas;
 *  - tipos: "curta" (uma linha), "longa" (texto livre), "unica" (escolhe uma), "varias" (marca
 *    várias), "sugestao" (a SYN sugere a resposta; o cliente diz "está bom" ou escreve a dele);
 *  - em qualquer texto (pergunta, opção ou sugestão) "___" vira um campo para preencher
 *    (ex.: "Sim, horário: ___", "Alicate: R$ ___  Prazo: ___ dias").
 * Fica em `preferencias` (chave `formulario:<clinicaId>`), sem mudar tabelas.
 */
const chave = (clinicaId: string) => `formulario:${clinicaId}`;

export async function lerFormulario(db: Db, clinicaId: string): Promise<Formulario | null> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  const v = p?.v as Formulario | undefined;
  return v?.secoes ? v : null;
}

async function gravar(db: Db, adminId: string | null, clinicaId: string, f: Formulario) {
  const valor = { ...f, atualizadoEm: new Date().toISOString() };
  await db
    .insert(preferencias)
    .values({ chave: chave(clinicaId), valor, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date(), atualizadoPor: adminId } });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}

/** A SYN salva a estrutura (perguntas). Respostas que já existem continuam (pelas perguntas que ficaram). */
export async function salvarEstrutura(db: Db, adminId: string, clinicaId: string, bruto: unknown) {
  const e = normalizarEstrutura(bruto);
  if (!e.secoes.some((s) => s.perguntas.length)) throw new Error("O formulário precisa de pelo menos uma pergunta.");
  const atual = await lerFormulario(db, clinicaId);
  const f: Formulario = { ...(atual ?? { status: "rascunho" }), ...e, respostas: atual?.respostas ? normalizarRespostas(e, atual.respostas) : undefined };
  await gravar(db, adminId, clinicaId, f);
  return f;
}

/** Envia ao cliente (aparece na aba Formulário do painel dele) ou volta a rascunho. */
export async function enviarAoCliente(db: Db, adminId: string, clinicaId: string, enviar: boolean) {
  const f = await lerFormulario(db, clinicaId);
  if (!f) throw new Error("Monte o formulário antes de enviar.");
  await gravar(db, adminId, clinicaId, { ...f, status: enviar ? (f.respondidoEm ? "respondido" : "enviado") : "rascunho", ...(enviar ? { enviadoEm: new Date().toISOString() } : {}) });
  await registrarAuditoria(db, { adminId, acao: enviar ? "formulario.enviar" : "formulario.recolher", alvo: clinicaId, sucesso: true });
}

/** Apaga o formulário inteiro (com as respostas). */
export async function apagarFormulario(db: Db, adminId: string, clinicaId: string) {
  await db.delete(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  await registrarAuditoria(db, { adminId, acao: "formulario.apagar", alvo: clinicaId, sucesso: true });
}

/** O cliente salva (rascunho) ou envia as respostas. Só se o formulário foi enviado a ele. */
export async function responder(db: Db, clinicaId: string, bruto: unknown, o: { finalizar: boolean; quem: string }) {
  const f = await lerFormulario(db, clinicaId);
  if (!f || f.status === "rascunho") throw new Error("Este formulário não está disponível.");
  const respostas = normalizarRespostas(f, bruto);
  await gravar(db, null, clinicaId, {
    ...f,
    respostas,
    respondidoPor: o.quem,
    ...(o.finalizar ? { status: "respondido", respondidoEm: new Date().toISOString() } : {}),
  });
  if (o.finalizar) await registrarAuditoria(db, { adminId: null, acao: "formulario.responder", alvo: clinicaId, depois: { quem: o.quem, ...progresso({ ...f, respostas }) }, sucesso: true });
}

// ── Formulário padrão (09/12/2026): o modelo que vale para todos os clientes ──
const CHAVE_PADRAO = "formulario.padrao";
export async function lerFormularioPadrao(db: Db): Promise<string> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, CHAVE_PADRAO));
  return typeof (p?.v as { texto?: unknown } | undefined)?.texto === "string" ? (p!.v as { texto: string }).texto : "";
}
export async function salvarFormularioPadrao(db: Db, adminId: string | null, texto: string) {
  const valor = { texto: texto.trim().slice(0, 20_000) };
  await db
    .insert(preferencias)
    .values({ chave: CHAVE_PADRAO, valor, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date(), atualizadoPor: adminId } });
  await registrarAuditoria(db, { adminId, acao: "formulario.padrao", alvo: null, depois: { letras: valor.texto.length }, sucesso: true });
}

/** Junta o padrão, o nicho e o pedido extra num pedido só para a IA. */
export function montarPedido(d: { padrao?: string; nicho?: string; pedido?: string }) {
  const partes: string[] = [];
  if (d.nicho?.trim()) partes.push(`NICHO / ÁREA DESTE CLIENTE: ${d.nicho.trim()}`);
  if (d.padrao?.trim())
    partes.push(`FORMULÁRIO PADRÃO (use só como molde de estrutura e estilo; monte um formulário novo para o nicho acima, trocando tudo o que for de outro ramo):\n${d.padrao.trim()}`);
  if (d.pedido?.trim()) partes.push(`PEDIDO EXTRA:\n${d.pedido.trim()}`);
  return partes.join("\n\n");
}

// ── Gerar com IA ──
export const MODELO_FORMULARIO = "claude-sonnet-5-5";

const SISTEMA_FORMULARIO = `Você monta formulários de implantação da SYN, empresa que coloca uma IA para atender o WhatsApp de pequenos negócios (de QUALQUER ramo: clínicas, barbearias, oficinas, lojas, restaurantes, escritórios, afiação etc.).
O formulário é respondido pelo DONO do negócio e serve para a IA saber tudo para atender bem: funcionamento, serviços/produtos e preços, prazos, entrega/retirada, agendamento, pagamento, jeito de falar, perguntas frequentes, quando passar para um humano e extras.

Regras de escrita (o dono não é técnico, responde pelo celular):
- Português do Brasil simples, frases curtas, sem jargão.
- Perguntas objetivas. Prefira "Escolher uma" ou "Marcar várias" com opções curtas; use "___" dentro do texto onde a pessoa completa (ex.: "Sim, horário: ___", "Corte masculino: R$ ___  Duração: ___ min").
- Preços: uma pergunta por serviço/produto típico do ramo, com "R$ ___" e, se fizer sentido, prazo ou duração.
- Inclua uma seção de perguntas frequentes do ramo com tipo "sugestao": a pergunta que o cliente final faz no WhatsApp no "texto" e uma resposta sugerida com "___" no "sugestao".
- Adapte TUDO ao ramo e ao que foi pedido: nunca fale de algo que não existe naquele negócio.
- Se o pedido trouxer um FORMULÁRIO PADRÃO (modelo) e um NICHO: use o padrão só como molde de estrutura, estilo e tipos de pergunta, e monte um formulário NOVO, do zero, para o nicho pedido. Troque tudo o que for de outro ramo (serviços, preços, prazos, perguntas frequentes, termos), tire o que não faz sentido e crie o que aquele nicho precisa. Nunca copie conteúdo de outro ramo.
- Se o pedido trouxer um formulário pronto (colado) SEM pedir outro nicho, CONVERTA fielmente para o formato, mantendo as perguntas, a ordem e as opções (A), B)… viram opções; "marque todas" vira "varias"; "___" continua "___"), corrigindo só erros óbvios.
- Não numere as perguntas no texto (o painel numera sozinho). Não repita a letra da opção ("A)").
- Entre 6 e 12 seções, cada uma com 2 a 8 perguntas, salvo se o pedido disser outra coisa.

Entregue o formulário SEMPRE chamando a ferramenta salvar_formulario, uma vez, com o formulário inteiro. Não escreva nada fora dela.`;

const FERRAMENTA = {
  name: "salvar_formulario",
  description: "Salva o formulário montado.",
  input_schema: {
    type: "object" as const,
    properties: {
      titulo: { type: "string", description: "Título curto, ex.: Formulário da Barbearia X" },
      intro: { type: "string", description: "1 ou 2 frases explicando para o dono por que responder" },
      secoes: {
        type: "array",
        items: {
          type: "object",
          properties: {
            titulo: { type: "string" },
            descricao: { type: "string" },
            perguntas: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  texto: { type: "string" },
                  tipo: { type: "string", enum: [...TIPOS_PERGUNTA] },
                  opcoes: { type: "array", items: { type: "string" } },
                  outra: { type: "boolean", description: "true quando cabe uma opção Outra com texto livre" },
                  sugestao: { type: "string", description: "Só no tipo sugestao: a resposta sugerida" },
                  ajuda: { type: "string" },
                },
                required: ["texto", "tipo"],
              },
            },
          },
          required: ["titulo", "perguntas"],
        },
      },
    },
    required: ["titulo", "secoes"],
  },
};

/** A IA monta (ou converte) o formulário. Gasta tokens da SYN. Não salva: devolve para o editor. */
export async function gerarFormularioIa(
  cliente: ClienteIa,
  pedido: string,
  empresa: { nome: string; nicho?: string | null; cidade?: string | null; responsavel?: string | null },
  /** Recebe o uso REAL de tokens que a Anthropic devolveu (09/12/2026), mesmo se a resposta não servir. */
  aoGastar?: (uso: UsoIa) => void | Promise<void>,
) {
  const texto = pedido.trim().slice(0, 20_000);
  const contexto = `Empresa: ${empresa.nome}${empresa.nicho ? `\nRamo: ${empresa.nicho}` : ""}${empresa.cidade ? `\nCidade: ${empresa.cidade}` : ""}${empresa.responsavel ? `\nDono/responsável: ${empresa.responsavel}` : ""}`;
  const r = await cliente.beta.messages.create({
    model: MODELO_FORMULARIO,
    max_tokens: 16_000,
    system: SISTEMA_FORMULARIO,
    tools: [FERRAMENTA],
    // 09/12/2026: o Sonnet 5.5 não aceita obrigar a ferramenta (erro 400 com type "tool"): pede no prompt
    tool_choice: { type: "auto" },
    messages: [{ role: "user", content: `${contexto}\n\nPedido da SYN:\n${texto || "Monte o formulário completo para este negócio."}` }],
  });
  if (aoGastar && r.usage) await aoGastar(r.usage);
  if (r.stop_reason === "refusal") throw new Error("A IA não quis montar esse formulário. Mude o pedido e tente de novo.");
  if (r.stop_reason === "max_tokens") throw new Error("O formulário ficou grande demais para a IA. Peça menos seções ou divida em partes.");
  const bloco = r.content.find((b) => b.type === "tool_use");
  let bruto: unknown = bloco && bloco.type === "tool_use" ? bloco.input : null;
  if (!bruto) {
    // respondeu em texto: aproveita o JSON, se veio
    const texto = r.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const m = texto.match(/\{[\s\S]*\}/);
    try {
      bruto = m ? JSON.parse(m[0]) : null;
    } catch {
      bruto = null;
    }
  }
  if (!bruto) throw new Error("A IA não devolveu o formulário. Tente de novo.");
  const e = normalizarEstrutura(bruto);
  if (!e.secoes.some((s) => s.perguntas.length)) throw new Error("A IA devolveu um formulário vazio. Tente de novo.");
  return e;
}
