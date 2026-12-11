import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { clinicaIa, preferencias, recursosControle } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { lerChave } from "./integracoes/chaves";
import { lerListaNumeros } from "./numeros";

import { lerDolares, modeloDaTabela } from "./ia-modelos";

/* Modelos: a tabela de escolha fica em ./ia-modelos.ts (Claude pela API da Anthropic). */

/** "teste" continua existindo no banco (contrato com o n8n), mas saiu do painel em 23/11/2026. */
export const MODOS = ["desligado", "teste", "ia"] as const;
/** Os modos que aparecem para escolher no painel. */
export const MODOS_DO_PAINEL = ["desligado", "ia"] as const;
export type ModoResposta = (typeof MODOS)[number];

export const NOME_MODO: Record<ModoResposta, string> = { desligado: "Desligado", teste: "Teste", ia: "IA" };

const esquema = z.object({
  /** Sem o campo = não muda (o prompt agora é publicado pelo simulador). */
  prompt: z.string().max(20_000, "Prompt muito longo (máx. 20 mil caracteres).").optional(),
  /** Um modelo da tabela (ou vazio = ainda não escolhido). */
  modelo: z
    .string()
    .trim()
    .refine((v) => !v || !!modeloDaTabela(v), "Escolha um dos modelos da tabela."),
  /** Limite por mês em DÓLAR ("20", "20,50"); vazio = sem limite. Guardado em centavos de dólar. */
  limiteDolares: z
    .string()
    .trim()
    .transform((v) => lerDolares(v))
    .refine((v): v is number => v !== null && v <= 10_000_000, "Limite inválido. Use só o número em dólares, ex.: 20 ou 20,50."),
});

async function lerIa(db: Db, clinicaId: string) {
  const [l] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  if (!l) throw new Error("Cliente não encontrado");
  return l;
}

export async function salvarIa(db: Db, adminId: string | null, clinicaId: string, dados: z.input<typeof esquema>) {
  const d = esquema.parse(dados);
  const antes = await lerIa(db, clinicaId);
  const novo = { prompt: d.prompt ?? antes.prompt, modelo: d.modelo, limiteMensalCentavos: d.limiteDolares as number };
  await db.update(clinicaIa).set(novo).where(eq(clinicaIa.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId, acao: "ia.salvar", alvo: clinicaId,
    antes: { prompt: antes.prompt, modelo: antes.modelo, limiteMensalCentavos: antes.limiteMensalCentavos },
    depois: novo, sucesso: true,
  });
}

/** Chave da IA que o modelo precisa (Claude → Anthropic; GPT → OpenAI). */
export const chaveDoModelo = (modelo: string) =>
  /^(gpt|o\d)/i.test(modelo.trim()) ? ("OPENAI_API_KEY" as const) : ("ANTHROPIC_API_KEY" as const);

/** O que falta para poder usar o modo IA (vazio = pode). */
export async function faltaParaModoIa(db: Db, ia: { prompt: string; modelo: string }): Promise<string[]> {
  const falta: string[] = [];
  if (!ia.modelo.trim()) falta.push("o modelo");
  else if (!(await lerChave(db, chaveDoModelo(ia.modelo)))) {
    falta.push(chaveDoModelo(ia.modelo) === "OPENAI_API_KEY" ? "a chave da OpenAI" : "a chave da Anthropic");
  }
  return falta;
}

/**
 * Troca o modo de resposta. "teste" liga sem prompt, modelo nem chave. "ia" exige os três.
 * Fica na Auditoria (ia.modo, com o antes e o depois).
 */
export async function definirModo(db: Db, adminId: string | null, clinicaId: string, modo: ModoResposta) {
  if (!MODOS.includes(modo)) throw new Error("Modo inválido.");
  const atual = await lerIa(db, clinicaId);
  if (atual.modoResposta === modo) return;
  if (modo === "ia") {
    const falta = await faltaParaModoIa(db, atual);
    if (falta.length) throw new Error(`Para usar a IA, falta ${falta.join(" e ")}.`);
  }
  if (modo === "teste" && !atual.mensagemTeste.trim()) throw new Error("Escreva a mensagem de teste antes.");
  await db.update(clinicaIa).set({ modoResposta: modo, ligada: modo === "ia" }).where(eq(clinicaIa.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId, acao: "ia.modo", alvo: clinicaId,
    antes: { modo: atual.modoResposta }, depois: { modo }, sucesso: true,
  });
}

/** Liga (modo "ia") ou desliga. Mantido para telas antigas e testes. */
export const alternarIa = (db: Db, adminId: string | null, clinicaId: string, ligada: boolean) =>
  definirModo(db, adminId, clinicaId, ligada ? "ia" : "desligado");

/**
 * Salva a mensagem fixa do modo Teste e a lista "Responder só estes números".
 * A mensagem vai exatamente como foi escrita (desde 23/11/2026 o painel não coloca mais 🤖).
 */
export async function salvarTeste(db: Db, adminId: string | null, clinicaId: string, dados: { mensagem: string; numeros: string }) {
  const texto = dados.mensagem.trim();
  if (!texto) throw new Error("Escreva a mensagem de teste.");
  if (texto.length > 1000) throw new Error("Mensagem muito longa (máx. 1000 caracteres).");
  // sem emoji obrigatório (pedido do Matheus, 23/11): a mensagem vai exatamente como foi escrita
  const mensagem = texto;
  const { numeros, invalidos } = lerListaNumeros(dados.numeros);
  if (invalidos.length) {
    throw new Error(
      `Não entendi ${invalidos.length === 1 ? "este número" : "estes números"}: ${invalidos.join(", ")}. Use DDD + número, ex.: (11) 99999-0000.`,
    );
  }
  const antes = await lerIa(db, clinicaId);
  await db.update(clinicaIa).set({ mensagemTeste: mensagem, numerosTeste: numeros }).where(eq(clinicaIa.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId, acao: "ia.teste.salvar", alvo: clinicaId,
    antes: { mensagem: antes.mensagemTeste, numeros: antes.numerosTeste },
    depois: { mensagem, numeros }, sucesso: true,
  });
}

/**
 * Botão de emergência (23/11/2026): desliga a IA de TODOS os clientes (modo Desligado) e de todos
 * os recursos do Controle. As mensagens continuam sendo gravadas. Fica na Auditoria com a lista.
 */
export async function desligarTodasIas(db: Db, adminId: string | null) {
  const clientes = await db
    .update(clinicaIa)
    .set({ modoResposta: "desligado", ligada: false })
    .where(ne(clinicaIa.modoResposta, "desligado"))
    .returning({ id: clinicaIa.clinicaId });
  const recursos = await db
    .update(recursosControle)
    .set({ iaLigada: false })
    .where(eq(recursosControle.iaLigada, true))
    .returning({ id: recursosControle.id });
  await registrarAuditoria(db, {
    adminId, acao: "ia.desligar_todas", alvo: null,
    antes: { clientes: clientes.map((c) => c.id), recursos: recursos.map((r) => r.id) }, depois: { modo: "desligado" }, sucesso: true,
  });
  // guarda QUAIS foram desligadas: "Ligar de novo" religa só essas (24/11/2026)
  const anterior = await desligadasNaEmergencia(db);
  const lista: Desligadas = {
    clientes: [...new Set([...(anterior?.clientes ?? []), ...clientes.map((c) => c.id)])],
    recursos: [...new Set([...(anterior?.recursos ?? []), ...recursos.map((r) => r.id)])],
    em: new Date().toISOString(),
  };
  await db
    .insert(preferencias)
    .values({ chave: CHAVE_DESLIGADAS, valor: lista, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: lista, atualizadoEm: new Date(), atualizadoPor: adminId } });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
  return { clientes: clientes.length, recursos: recursos.length };
}

const CHAVE_DESLIGADAS = "ia.desligadas_emergencia";
export type Desligadas = { clientes: string[]; recursos: string[]; em: string };

/** As IAs que o botão de emergência desligou e ainda não foram religadas por ele (null = nenhuma). */
export async function desligadasNaEmergencia(db: Db): Promise<Desligadas | null> {
  const [p] = await db.select().from(preferencias).where(eq(preferencias.chave, CHAVE_DESLIGADAS));
  const v = p?.valor as Desligadas | undefined;
  return v && v.clientes.length + v.recursos.length > 0 ? v : null;
}

/**
 * "Ligar de novo": religa SÓ as IAs que o botão de emergência desligou (as que estavam desligadas
 * antes continuam desligadas). Cliente que foi excluído no meio do caminho fica de fora.
 */
export async function religarDesligadas(db: Db, adminId: string | null) {
  const d = await desligadasNaEmergencia(db);
  if (!d) return { clientes: 0, recursos: 0 };
  const clientes = d.clientes.length
    ? await db
        .update(clinicaIa)
        .set({ modoResposta: "ia", ligada: true })
        .where(and(inArray(clinicaIa.clinicaId, d.clientes), eq(clinicaIa.modoResposta, "desligado")))
        .returning({ id: clinicaIa.clinicaId })
    : [];
  const recursos = d.recursos.length
    ? await db
        .update(recursosControle)
        .set({ iaLigada: true })
        .where(and(inArray(recursosControle.id, d.recursos), isNull(recursosControle.excluidoEm)))
        .returning({ id: recursosControle.id })
    : [];
  await db.delete(preferencias).where(eq(preferencias.chave, CHAVE_DESLIGADAS));
  await registrarAuditoria(db, {
    adminId, acao: "ia.religar_todas", alvo: null,
    depois: { clientes: clientes.map((c) => c.id), recursos: recursos.map((r) => r.id) }, sucesso: true,
  });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
  return { clientes: clientes.length, recursos: recursos.length };
}

/** Quantas IAs estão ligadas agora (clientes fora do Desligado + recursos do Controle). */
export async function contarIasLigadas(db: Db) {
  const c = await db.select({ id: clinicaIa.clinicaId }).from(clinicaIa).where(ne(clinicaIa.modoResposta, "desligado"));
  const r = await db.select({ id: recursosControle.id }).from(recursosControle).where(eq(recursosControle.iaLigada, true));
  return c.length + r.length;
}

/**
 * Quantos segundos a IA espera depois da última mensagem do contato para responder (23/11/2026).
 * Se o contato mandar mais nesse tempo, a IA responde tudo de uma vez. 0 = responde na hora.
 */
/** Ritmo das respostas (02/12/2026): modo, tempo do padrão e os ajustes do realista (src/lib/ritmo-ia.ts). */
/** "✂️ Como picotar" (11/12/2026, nicho Mensagens picotadas): só estes dois números do ritmo. */
export async function salvarPicotar(db: Db, adminId: string | null, clinicaId: string, d: { maxPartes: number; pausaSeg: number }) {
  if (!Number.isInteger(d.maxPartes) || d.maxPartes < 1 || d.maxPartes > 8) throw new Error("Picotar: o máximo de mensagens vai de 1 a 8.");
  if (!Number.isFinite(d.pausaSeg) || d.pausaSeg < 0 || d.pausaSeg > 30) throw new Error("Picotar: a pausa vai de 0 a 30 segundos.");
  const { lerRitmo } = await import("./ritmo-ia");
  const antes = await lerIa(db, clinicaId);
  const velho = lerRitmo(antes.ritmo);
  if (velho.maxPartes === d.maxPartes && velho.pausaEntrePartesSeg === d.pausaSeg) return;
  const ritmo = lerRitmo({ ...velho, maxPartes: d.maxPartes, pausaEntrePartesSeg: d.pausaSeg });
  await db.update(clinicaIa).set({ ritmo }).where(eq(clinicaIa.clinicaId, clinicaId));
  await registrarAuditoria(db, { adminId, acao: "ia.picotar", alvo: clinicaId, antes: { maxPartes: velho.maxPartes, pausa: velho.pausaEntrePartesSeg }, depois: { maxPartes: d.maxPartes, pausa: d.pausaSeg }, sucesso: true });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}

export async function salvarRitmo(db: Db, adminId: string | null, clinicaId: string, d: { modo: string; segundos: string; ritmo: unknown }) {
  const { lerRitmo, MODOS_RITMO } = await import("./ritmo-ia");
  if (!(MODOS_RITMO as readonly string[]).includes(d.modo)) throw new Error("Escolha o modo: padrão ou realista.");
  const n = Number(d.segundos.trim().replace(",", "."));
  if (!Number.isInteger(n) || n < 0 || n > 300) throw new Error("O tempo do modo padrão vai de 0 a 300 segundos (número inteiro).");
  const antes = await lerIa(db, clinicaId);
  const velho = lerRitmo(antes.ritmo);
  const r = (d.ritmo ?? {}) as Record<string, unknown>;
  const ritmo = lerRitmo({ maxPartes: velho.maxPartes, pausaEntrePartesSeg: velho.pausaEntrePartesSeg, ...r });
  await db.update(clinicaIa).set({ ritmoModo: d.modo as "padrao" | "realista", esperaSegundos: n, ritmo }).where(eq(clinicaIa.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId, acao: "ia.ritmo", alvo: clinicaId,
    antes: { modo: antes.ritmoModo, segundos: antes.esperaSegundos, ritmo: antes.ritmo }, depois: { modo: d.modo, segundos: n, ritmo }, sucesso: true,
  });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}

export async function salvarEspera(db: Db, adminId: string | null, clinicaId: string, valor: string) {
  const t = valor.trim().replace(",", ".");
  const n = Number(t);
  if (!t || !Number.isInteger(n) || n < 0 || n > 300) throw new Error("Escolha um número inteiro de segundos, de 0 a 300.");
  const antes = await lerIa(db, clinicaId);
  if (antes.esperaSegundos === n) return;
  await db.update(clinicaIa).set({ esperaSegundos: n }).where(eq(clinicaIa.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId, acao: "ia.espera", alvo: clinicaId,
    antes: { segundos: antes.esperaSegundos }, depois: { segundos: n }, sucesso: true,
  });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}

/**
 * "Números que a IA responde" (24/11/2026). Com a lista preenchida, a IA responde SÓ esses números;
 * as mensagens dos outros continuam aparecendo em Conversas, mas sem resposta. Vazia = todo mundo.
 */
export async function salvarNumerosIa(db: Db, adminId: string | null, clinicaId: string, texto: string) {
  const { numeros, invalidos } = lerListaNumeros(texto);
  if (invalidos.length) {
    throw new Error(`Não entendi ${invalidos.length === 1 ? "este número" : "estes números"}: ${invalidos.join(", ")}. Use DDD + número, ex.: (11) 99999-0000.`);
  }
  const antes = await lerIa(db, clinicaId);
  await db.update(clinicaIa).set({ numerosIa: numeros }).where(eq(clinicaIa.clinicaId, clinicaId));
  await registrarAuditoria(db, { adminId, acao: "ia.numeros", alvo: clinicaId, antes: { numeros: antes.numerosIa }, depois: { numeros }, sucesso: true });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
  return numeros.length;
}
