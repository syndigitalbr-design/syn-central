import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import type { Db } from "@/db";
import { etapasProvisao } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
export { ETAPAS } from "./etapas";

/**
 * Executor das etapas de montagem (criar / sincronizar / excluir) de uma clínica ou de um
 * recurso do Controle. Cada etapa:
 *  - aparece na tela com ✅ / ⏳ / ❌ (tabela etapas_provisao, atualizada ao vivo);
 *  - entra na Auditoria (acao "provisao.<etapa>");
 *  - é idempotente: a função da etapa confere o que já existe lá fora antes de fazer.
 * Se uma etapa falha, as seguintes ficam pendentes; "Tentar de novo" continua da que falhou.
 */

export type AlvoTipo = "clinica" | "recurso";
export type Operacao = "criar" | "sincronizar" | "excluir";
export type Alvo = { tipo: AlvoTipo; id: string };


/** Ordem das etapas de cada operação de clínica. (Recursos do Controle: fase 4.) */
export const ETAPAS_CLINICA: Record<Operacao, string[]> = {
  criar: ["banco.clinica", "evolution.instancia", "evolution.webhook", "n8n.pasta", "n8n.fluxo", "banco.ids"],
  sincronizar: ["evolution.webhook", "n8n.pasta", "n8n.fluxo", "banco.ids"],
  excluir: ["banco.lixeira", "evolution.logout", "evolution.apagar", "n8n.fluxo.apagar", "n8n.pasta.apagar"],
};

/** O que a função de uma etapa devolve: o detalhe para a tela, ou "pulada" com o motivo. */
export type ResultadoEtapa = string | { pulada: string };
export type Passos = Record<string, () => Promise<ResultadoEtapa>>;

export type Execucao = { ok: boolean; etapaComErro: string | null; erro: string | null };

/** Uma execução por alvo de cada vez (o painel roda num processo só). */
const global_ = globalThis as unknown as { __synProvisao?: Set<string> };
const rodando = (global_.__synProvisao ??= new Set());

export class JaEmAndamento extends Error {
  constructor() {
    super("Essa montagem já está rodando. Espere terminar (a tela atualiza sozinha).");
    this.name = "JaEmAndamento";
  }
}

const mensagemSegura = (e: unknown) => (e instanceof Error ? e.message : "Erro desconhecido.").slice(0, 300);

async function gravar(db: Db, alvo: Alvo, operacao: Operacao, etapa: string, campos: PgUpdateSetSource<typeof etapasProvisao>) {
  await db
    .update(etapasProvisao)
    .set({ ...campos, atualizadoEm: new Date() })
    .where(
      and(
        eq(etapasProvisao.alvoTipo, alvo.tipo),
        eq(etapasProvisao.alvoId, alvo.id),
        eq(etapasProvisao.operacao, operacao),
        eq(etapasProvisao.etapa, etapa),
      ),
    );
}

/**
 * Deixa as etapas na tela como "esperando" antes de começar (para quem acabou de criar a
 * clínica já ver o quadro, em vez de uma tela vazia). Não roda nada.
 */
export async function prepararEtapas(db: Db, alvo: Alvo, operacao: Operacao, ordem: string[]) {
  for (const [i, etapa] of ordem.entries()) {
    await db
      .insert(etapasProvisao)
      .values({ alvoTipo: alvo.tipo, alvoId: alvo.id, operacao, etapa, ordem: i + 1, status: "pendente" })
      .onConflictDoNothing();
  }
}

/**
 * Roda as etapas na ordem. `recomecar`: refaz todas (ex.: sincronizar); sem ele, etapas já
 * "ok" são puladas (ex.: "Tentar de novo" continua da que falhou).
 */
export async function executarEtapas(
  db: Db,
  adminId: string | null,
  alvo: Alvo,
  operacao: Operacao,
  ordem: string[],
  passos: Passos,
  opcoes: { recomecar?: boolean } = {},
): Promise<Execucao> {
  const chave = `${alvo.tipo}:${alvo.id}`;
  if (rodando.has(chave)) throw new JaEmAndamento();
  rodando.add(chave);
  try {
    // prepara as linhas (uma por etapa); o que não está "ok" volta para "pendente"
    for (const [i, etapa] of ordem.entries()) {
      await db
        .insert(etapasProvisao)
        .values({ alvoTipo: alvo.tipo, alvoId: alvo.id, operacao, etapa, ordem: i + 1, status: "pendente" })
        .onConflictDoUpdate({
          target: [etapasProvisao.alvoTipo, etapasProvisao.alvoId, etapasProvisao.operacao, etapasProvisao.etapa],
          set: {
            ordem: i + 1,
            atualizadoEm: new Date(),
            status: opcoes.recomecar
              ? sql`'pendente'`
              : sql`case when ${etapasProvisao.status} in ('ok', 'pulada') then ${etapasProvisao.status} else 'pendente' end`,
            ...(opcoes.recomecar ? { detalhe: null } : {}),
          },
        });
    }
    avisarTelaMudou();

    const atuais = await listarEtapas(db, alvo, operacao);
    for (const etapa of ordem) {
      const linha = atuais.find((l) => l.etapa === etapa);
      if (!opcoes.recomecar && (linha?.status === "ok" || linha?.status === "pulada")) continue;
      const passo = passos[etapa];
      await gravar(db, alvo, operacao, etapa, { status: "fazendo", tentativas: sql`${etapasProvisao.tentativas} + 1` });
      avisarTelaMudou();
      try {
        if (!passo) throw new Error("Etapa ainda não programada.");
        const r = await passo();
        const pulada = typeof r === "object";
        const detalhe = pulada ? r.pulada : r;
        await gravar(db, alvo, operacao, etapa, { status: pulada ? "pulada" : "ok", detalhe });
        await registrarAuditoria(db, { adminId, acao: `provisao.${etapa}`, alvo: alvo.id, depois: { operacao, detalhe }, sucesso: true });
      } catch (e) {
        const erro = mensagemSegura(e);
        await gravar(db, alvo, operacao, etapa, { status: "erro", detalhe: erro });
        await registrarAuditoria(db, { adminId, acao: `provisao.${etapa}`, alvo: alvo.id, depois: { operacao, erro }, sucesso: false });
        avisarTelaMudou();
        return { ok: false, etapaComErro: etapa, erro };
      }
      avisarTelaMudou();
    }
    return { ok: true, etapaComErro: null, erro: null };
  } finally {
    rodando.delete(chave);
  }
}

export type LinhaEtapa = typeof etapasProvisao.$inferSelect;

/** Etapas de uma operação, na ordem. */
export function listarEtapas(db: Db, alvo: Alvo, operacao: Operacao): Promise<LinhaEtapa[]> {
  return db
    .select()
    .from(etapasProvisao)
    .where(and(eq(etapasProvisao.alvoTipo, alvo.tipo), eq(etapasProvisao.alvoId, alvo.id), eq(etapasProvisao.operacao, operacao)))
    .orderBy(asc(etapasProvisao.ordem));
}

/** A operação mais recente do alvo (a que aparece na tela) com as etapas dela; null = nunca rodou. */
export async function ultimaMontagem(db: Db, alvo: Alvo): Promise<{ operacao: Operacao; etapas: LinhaEtapa[] } | null> {
  const [ultima] = await db
    .select({ operacao: etapasProvisao.operacao })
    .from(etapasProvisao)
    .where(and(eq(etapasProvisao.alvoTipo, alvo.tipo), eq(etapasProvisao.alvoId, alvo.id)))
    .orderBy(desc(etapasProvisao.atualizadoEm))
    .limit(1);
  if (!ultima) return null;
  return { operacao: ultima.operacao, etapas: await listarEtapas(db, alvo, ultima.operacao) };
}
