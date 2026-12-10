import { and, asc, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, gastosIa, mensagens, preferencias, recursosControle } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { anotarEnvioDaIa } from "./envios-ia";
import { mesmoNumero } from "./numero-clinica";
import type { ClienteIa, FalaSimulada, RespostaSimulacao } from "./simulador";

/**
 * GRUPO "FALE COM A IA" (09/12/2026, pedido do Matheus). Um grupo de WhatsApp por cliente com o
 * DONO, os VENDEDORES da SYN escolhidos na aba Grupos e o NÚMERO PADRÃO DA SYN (Configurações →
 * Grupos). Quando o dono (ou qualquer um que não seja da SYN) escreve, a IA da SYN responde no grupo
 * com um prompt PRÓPRIO: nada do prompt de atendimento de nenhum cliente, nem do da própria SYN.
 * Quando um vendedor ou o próprio número da SYN escreve, a IA fica quieta (é gente da SYN falando).
 */

export const MODELO_IA_GRUPO = "claude-sonnet-5-5";

export const PROMPT_PADRAO_IA_GRUPO = `Você é a assistente da SYN num grupo de WhatsApp com o dono de uma empresa que é cliente da SYN. No grupo também estão pessoas da equipe da SYN (vendedores e suporte).

A SYN coloca uma IA para atender os clientes da empresa no WhatsApp (tirar dúvidas, agendar, passar para uma pessoa), com um painel onde o dono vê as conversas, a agenda e os números.

Como responder:
- Português do Brasil, curto e direto, no estilo de WhatsApp. Use *negrito* só no que importa.
- Ajude o dono com dúvidas sobre o atendimento com IA, o painel, ideias de mensagens e de como aproveitar melhor.
- Use só os dados da empresa que estão abaixo. Nunca invente números, preços, prazos ou promessas.
- Contrato, preço, pagamento, cancelamento, reclamação ou problema técnico: diga com educação que a equipe da SYN vai responder aqui no grupo.
- Se a mensagem não for para você (conversa entre as pessoas do grupo), responda só "👍" ou nada de útil a acrescentar em uma frase curta.`;

export type ConfigIaGrupo = { recursoInstanciaId: string | null; prompt: string; ligada: boolean };
const CHAVE = "ia-grupo-dono";

export async function lerConfigIaGrupo(db: Db): Promise<ConfigIaGrupo> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, CHAVE));
  const v = (p?.v ?? {}) as Partial<ConfigIaGrupo>;
  return {
    recursoInstanciaId: typeof v.recursoInstanciaId === "string" ? v.recursoInstanciaId : null,
    prompt: typeof v.prompt === "string" && v.prompt.trim() ? v.prompt : PROMPT_PADRAO_IA_GRUPO,
    ligada: v.ligada !== false,
  };
}

export async function salvarConfigIaGrupo(db: Db, adminId: string | null, d: { recursoInstanciaId: string | null; prompt: string; ligada: boolean }) {
  const antes = await lerConfigIaGrupo(db);
  if (d.recursoInstanciaId) {
    const [r] = await db
      .select({ id: recursosControle.id })
      .from(recursosControle)
      .where(and(eq(recursosControle.id, d.recursoInstanciaId), eq(recursosControle.tipo, "instancia"), isNull(recursosControle.excluidoEm)));
    if (!r) throw new Error("Escolha um número da SYN da lista.");
  }
  const prompt = d.prompt.trim().slice(0, 20_000);
  const novo: ConfigIaGrupo = { recursoInstanciaId: d.recursoInstanciaId, prompt: prompt || PROMPT_PADRAO_IA_GRUPO, ligada: d.ligada };
  await db
    .insert(preferencias)
    .values({ chave: CHAVE, valor: novo, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: novo, atualizadoEm: new Date(), atualizadoPor: adminId } });
  await registrarAuditoria(db, { adminId, acao: "grupos.ia_config", alvo: CHAVE, antes, depois: novo, sucesso: true });
  avisarTelaMudou();
}

/** Os números da SYN (instâncias do Controle) para escolher o padrão. */
export async function numerosDaSyn(db: Db) {
  const l = await db
    .select({ id: recursosControle.id, nome: recursosControle.nome, instancia: recursosControle.instancia, config: recursosControle.config })
    .from(recursosControle)
    .where(and(eq(recursosControle.tipo, "instancia"), isNull(recursosControle.excluidoEm)))
    .orderBy(asc(recursosControle.criadoEm));
  return l.filter((r) => r.instancia).map((r) => ({ id: r.id, nome: r.nome, instancia: r.instancia!, principal: !!(r.config as { principal?: boolean }).principal }));
}

/** O número padrão da SYN para o grupo "Fale com a IA": o escolhido, senão o principal do Controle. */
export async function numeroPadraoSyn(db: Db) {
  const [cfg, lista] = await Promise.all([lerConfigIaGrupo(db), numerosDaSyn(db)]);
  return lista.find((n) => n.id === cfg.recursoInstanciaId) ?? lista.find((n) => n.principal) ?? lista[0] ?? null;
}

// ── a resposta ──

export type DepsIaGrupo = {
  enviar: (instancia: string, para: string, texto: string) => Promise<unknown>;
  /** Para testes: sem isso, usa a chave da Anthropic da SYN. */
  gerar?: (sistema: string, conversa: { role: "user" | "assistant"; content: string }[]) => Promise<string>;
  /** Para testes do MODO TESTE (prompt do cliente): sem isso, usa o simulador de verdade. */
  simular?: (clinicaId: string, historico: FalaSimulada[], mensagem: string) => Promise<RespostaSimulacao>;
};

/**
 * IA DO CLIENTE NO GRUPO (10/12/2026, pedido do Matheus: "coisa independente"). Cada grupo "Fale com a
 * IA" tem um botão próprio (`config.iaCliente`). Ligado: o número da SYN responde ali com o PROMPT e o
 * COMPORTAMENTO da aba IA daquele cliente (o que está escrito no prompt, mesmo sem publicar), pelo
 * simulador (a agenda confere, mas não marca de verdade). Não depende da IA do cliente estar ligada no
 * WhatsApp, do modo teste nem de nenhum outro cliente. Desligado: responde a IA da SYN (prompt próprio).
 */
export const usaIaDoCliente = (config: unknown) => (config as { iaCliente?: boolean } | null)?.iaCliente === true;

const respondendo = new Set<string>();
const deNovo = new Set<string>();

async function gerarComClaude(db: Db, clinicaId: string, sistema: string, conversa: { role: "user" | "assistant"; content: string }[]) {
  const { lerChave } = await import("./integracoes/chaves");
  const chave = await lerChave(db, "ANTHROPIC_API_KEY");
  if (!chave) throw new Error("falta a chave da Anthropic");
  const { criarClienteIa } = await import("./simulador");
  const cliente: ClienteIa = criarClienteIa(chave);
  const r = await cliente.beta.messages.create({ model: MODELO_IA_GRUPO, max_tokens: 2000, system: sistema, messages: conversa });
  // gasto real no livro de gastos (Dashboard), sem mexer no limite da IA do cliente
  const { custoDoUso } = await import("./ia-modelos");
  const u = r.usage;
  await db.insert(gastosIa).values({
    clinicaId,
    tipo: "outro",
    modelo: MODELO_IA_GRUPO,
    tokensEntrada: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
    tokensSaida: u.output_tokens ?? 0,
    custoMicrodolares: Math.round((custoDoUso(MODELO_IA_GRUPO, u) ?? 0) * 1_000_000),
  });
  return r.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("\n")
    .trim();
}

/**
 * Chegou mensagem num grupo do Controle. Se for um grupo "Fale com a IA" e quem escreveu não é da SYN,
 * a IA responde. Mensagens seguidas enquanto ela pensa viram uma resposta só.
 */
export async function responderNoGrupoDono(
  db: Db,
  m: { recursoId: string; conversaId: string; autorNumero: string | null; deMim: boolean; instancia?: string },
  deps: DepsIaGrupo,
): Promise<"respondida" | "ignorada" | "fila"> {
  if (m.deMim) return "ignorada";
  const [g] = await db.select().from(recursosControle).where(and(eq(recursosControle.id, m.recursoId), isNull(recursosControle.excluidoEm)));
  const c = (g?.config ?? {}) as { funcao?: string; clinicaId?: string; instancia?: string };
  if (!g?.whatsappGrupoId || c.funcao !== "ia_dono" || !c.clinicaId || !c.instancia) return "ignorada";
  // dois números da SYN no grupo: a mesma mensagem chega pelos dois. Só o número da IA responde.
  if (m.instancia && m.instancia !== c.instancia) return "ignorada";
  const cfg = await lerConfigIaGrupo(db);
  const teste = usaIaDoCliente(g.config);
  if (!cfg.ligada && !teste) return "ignorada";
  const { lerEquipe } = await import("./grupos-cliente");
  const equipe = await lerEquipe(db, c.clinicaId);
  if (m.autorNumero && equipe.vendedores.some((v) => mesmoNumero(v.numero, m.autorNumero!))) return "ignorada";

  if (respondendo.has(m.conversaId)) {
    deNovo.add(m.conversaId);
    return "fila";
  }
  respondendo.add(m.conversaId);
  try {
    do {
      deNovo.delete(m.conversaId);
      await responderUmaVez(db, g.whatsappGrupoId, c.instancia, c.clinicaId, m.conversaId, cfg.prompt, equipe.vendedores, deps, teste);
    } while (deNovo.has(m.conversaId));
  } finally {
    respondendo.delete(m.conversaId);
  }
  return "respondida";
}

async function responderUmaVez(
  db: Db,
  jid: string,
  instancia: string,
  clinicaId: string,
  conversaId: string,
  prompt: string,
  vendedores: { nome: string; numero: string }[],
  deps: DepsIaGrupo,
  teste = false,
) {
  const [cli] = await db.select({ nome: clinicas.nome, nicho: clinicas.nicho, plano: clinicas.plano, responsavel: clinicas.responsavel }).from(clinicas).where(eq(clinicas.id, clinicaId));
  const historico = (
    await db
      .select({ origem: mensagens.origem, texto: mensagens.texto, autorNome: mensagens.autorNome, autorNumero: mensagens.autorNumero })
      .from(mensagens)
      .where(eq(mensagens.conversaId, conversaId))
      .orderBy(desc(mensagens.criadaEm))
      .limit(30)
  ).reverse();
  // junta falas seguidas do mesmo lado (a API pede usuário e assistente alternados)
  const conversa: { role: "user" | "assistant"; content: string }[] = [];
  for (const h of historico) {
    const role = h.origem === "ia" ? "assistant" : "user";
    const daSyn = h.origem === "humano" || (!!h.autorNumero && vendedores.some((v) => mesmoNumero(v.numero, h.autorNumero!)));
    const quem = h.origem === "ia" ? "" : daSyn ? `[Equipe SYN${h.autorNome ? `: ${h.autorNome}` : ""}] ` : `[${h.autorNome || "Dono"}] `;
    // IA do cliente: vê só o texto, como no WhatsApp dele
    const texto = teste ? h.texto : `${quem}${h.texto}`;
    const ultima = conversa[conversa.length - 1];
    if (ultima?.role === role) ultima.content += `\n${texto}`;
    else conversa.push({ role, content: texto });
  }
  while (conversa[0]?.role === "assistant") conversa.shift();
  if (!conversa.length || conversa[conversa.length - 1].role !== "user") return;

  let texto: string;
  if (teste) {
    // a IA do CLIENTE: a última fala de quem escreveu é a mensagem; o resto, o histórico
    const falas: FalaSimulada[] = conversa.map((f) => ({ de: f.role === "user" ? "cliente" : "ia", texto: f.content, em: "" }));
    const ultima = falas.pop()!;
    const r = deps.simular
      ? await deps.simular(clinicaId, falas, ultima.texto)
      : await (await import("./simulador")).simular(db, clinicaId, { ...(await promptDoCliente(db, clinicaId)), historico: falas, mensagem: ultima.texto });
    if (!r.ok) {
      console.error("[ia do grupo] IA do cliente", r.erro);
      texto = `⚠️ A IA do cliente não respondeu: ${r.erro}`;
    } else texto = r.resposta;
  } else {
  const sistema = `${prompt}\n\nDados da empresa deste grupo:\n- Empresa: ${cli?.nome ?? "?"}${cli?.nicho ? `\n- Ramo: ${cli.nicho}` : ""}${cli?.plano ? `\n- Plano na SYN: ${cli.plano}` : ""}${cli?.responsavel ? `\n- Dono/responsável: ${cli.responsavel}` : ""}\n\nNas mensagens, [Nome] mostra quem escreveu; [Equipe SYN] é gente da SYN.`;
  texto = deps.gerar ? await deps.gerar(sistema, conversa) : await gerarComClaude(db, clinicaId, sistema, conversa);
  }
  if (!texto) return;
  anotarEnvioDaIa(conversaId, texto);
  const enviada = await deps.enviar(instancia, jid, texto);
  const [g] = await db.select({ id: recursosControle.id }).from(recursosControle).where(eq(recursosControle.whatsappGrupoId, jid));
  // a cópia que volta do WhatsApp tem o mesmo id: nunca grava duas vezes
  await db
    .insert(mensagens)
    .values({ recursoId: g?.id ?? null, clinicaId: null, conversaId, direcao: "saida", origem: "ia", texto, whatsappId: typeof enviada === "string" ? enviada : null })
    .onConflictDoNothing({ target: mensagens.whatsappId });
  avisarTelaMudou();
}

/** O prompt do cliente como está na aba IA: o que está escrito (rascunho), senão o publicado. */
async function promptDoCliente(db: Db, clinicaId: string): Promise<{ prompt: string; versaoPrompt: "rascunho" | "publicado" }> {
  const [ia] = await db.select({ prompt: clinicaIa.prompt, rascunho: clinicaIa.promptRascunho }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  return ia?.rascunho?.trim() ? { prompt: ia.rascunho, versaoPrompt: "rascunho" } : { prompt: ia?.prompt ?? "", versaoPrompt: "publicado" };
}
