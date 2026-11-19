import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { clinicaIa } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { lerChave } from "./integracoes/chaves";
import { lerListaNumeros } from "./numeros";

/** Sugestões (a IA é trocável: o n8n usa o que estiver aqui). */
export const MODELOS_SUGERIDOS = ["claude-haiku-5-5", "claude-sonnet-5-5"];

export const MODOS = ["desligado", "teste", "ia"] as const;
export type ModoResposta = (typeof MODOS)[number];

export const NOME_MODO: Record<ModoResposta, string> = { desligado: "Desligado", teste: "Teste", ia: "IA" };

const esquema = z.object({
  /** Sem o campo = não muda (o prompt agora é publicado pelo simulador). */
  prompt: z.string().max(20_000, "Prompt muito longo (máx. 20 mil caracteres).").optional(),
  modelo: z.string().trim().max(80),
  limiteReais: z
    .string()
    .trim()
    .transform((v) => Number(v.replace(/\./g, "").replace(",", ".") || "0"))
    .pipe(
      z
        .number({ message: "Limite precisa ser um valor em reais, como 150,00." })
        .min(0, "Limite não pode ser negativo.")
        .max(100_000),
    ),
});

async function lerIa(db: Db, clinicaId: string) {
  const [l] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  if (!l) throw new Error("Clínica não encontrada");
  return l;
}

export async function salvarIa(db: Db, adminId: string | null, clinicaId: string, dados: z.input<typeof esquema>) {
  const d = esquema.parse(dados);
  const antes = await lerIa(db, clinicaId);
  const novo = { prompt: d.prompt ?? antes.prompt, modelo: d.modelo, limiteMensalCentavos: Math.round(d.limiteReais * 100) };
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
  if (!ia.prompt.trim()) falta.push("o prompt");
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
 * A mensagem sempre começa com 🤖 (é assim que o motor reconhece a própria resposta e não
 * responde a si mesmo).
 */
export async function salvarTeste(db: Db, adminId: string | null, clinicaId: string, dados: { mensagem: string; numeros: string }) {
  const texto = dados.mensagem.trim();
  if (!texto) throw new Error("Escreva a mensagem de teste.");
  if (texto.length > 1000) throw new Error("Mensagem muito longa (máx. 1000 caracteres).");
  const mensagem = texto.startsWith("🤖") ? texto : `🤖 ${texto}`;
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
