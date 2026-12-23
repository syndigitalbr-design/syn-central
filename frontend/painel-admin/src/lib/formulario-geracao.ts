import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, gastosIa, preferencias } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import type { Formulario } from "./formulario-base";
import { gerarFormularioIa, MODELO_FORMULARIO } from "./formulario-cliente";
import { custoDoUso, type UsoIa } from "./ia-modelos";
import type { ClienteIa } from "./simulador";

/**
 * GERAR FORMULÁRIO EM SEGUNDO PLANO (09/12/2026, pedido do Matheus: "só sai da tela de gerando quando
 * realmente gerar" e "mostre os tokens REAIS que gastou"). A geração roda no servidor, fora da tela:
 * sair e voltar, ou a conexão cair, não perde nada. O andamento fica em `preferencias`
 * (`formulario-geracao:<id>`); a tela pergunta até ficar pronto. Os tokens são os que a Anthropic
 * devolveu, e o gasto entra no livro de gastos (Dashboard e aba IA do cliente).
 */
export type Estrutura = Pick<Formulario, "titulo" | "intro" | "secoes">;
export type Geracao = {
  status: "gerando" | "pronto" | "erro";
  inicio: string;
  fim?: string;
  quem?: string;
  estrutura?: Estrutura;
  erro?: string;
  tokens?: { entrada: number; saida: number; total: number };
  custoUsd?: number;
};

/** Passou disso ainda "gerando": o servidor reiniciou no meio; vira erro para dar para tentar de novo. */
const LIMITE_MS = 12 * 60_000;
const chave = (clinicaId: string) => `formulario-geracao:${clinicaId}`;

async function gravar(db: Db, clinicaId: string, g: Geracao) {
  await db
    .insert(preferencias)
    .values({ chave: chave(clinicaId), valor: g })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: g, atualizadoEm: new Date() } });
  avisarTelaMudou();
}

export async function lerGeracao(db: Db, clinicaId: string, agora = new Date()): Promise<Geracao | null> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  const g = (p?.v ?? null) as Geracao | null;
  if (g?.status === "gerando" && agora.getTime() - new Date(g.inicio).getTime() > LIMITE_MS)
    return { ...g, status: "erro", erro: "A geração parou no meio (o painel reiniciou). Clique em Gerar de novo." };
  return g;
}

/** A tela já pegou o resultado: limpa (o gasto continua no livro de gastos). */
export async function limparGeracao(db: Db, clinicaId: string) {
  await db.delete(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
}

/** Uso real → tokens e dólares; grava no livro de gastos (sem mexer no limite da IA do cliente). */
export async function registrarGastoFormulario(db: Db, clinicaId: string, uso: UsoIa) {
  const entrada = (uso.input_tokens ?? 0) + (uso.cache_creation_input_tokens ?? 0) + (uso.cache_read_input_tokens ?? 0);
  const saida = uso.output_tokens ?? 0;
  const custoUsd = custoDoUso(MODELO_FORMULARIO, uso) ?? 0;
  await db.insert(gastosIa).values({
    clinicaId,
    tipo: "formulario",
    modelo: MODELO_FORMULARIO,
    tokensEntrada: entrada,
    tokensSaida: saida,
    custoMicrodolares: Math.round(custoUsd * 1_000_000),
  });
  return { tokens: { entrada, saida, total: entrada + saida }, custoUsd };
}

/**
 * Começa a geração e devolve na hora (a IA trabalha por fora). Se já tem uma rodando, não começa outra.
 */
export async function comecarGeracao(db: Db, clinicaId: string, pedido: string, quem: string, cliente: ClienteIa, agora = new Date(), nicho?: string) {
  const atual = await lerGeracao(db, clinicaId, agora);
  if (atual?.status === "gerando") return { jaEstava: true, pronto: Promise.resolve() };
  const [c] = await db.select({ nome: clinicas.nome, nicho: clinicas.nicho, responsavel: clinicas.responsavel }).from(clinicas).where(eq(clinicas.id, clinicaId));
  if (!c) throw new Error("Cliente não encontrado.");
  const inicio = agora.toISOString();
  await gravar(db, clinicaId, { status: "gerando", inicio, quem });
  let gasto: Pick<Geracao, "tokens" | "custoUsd"> = {};
  const pronto = (async () => {
    try {
      const estrutura = await gerarFormularioIa(cliente, pedido, { ...c, nicho: nicho?.trim() || c.nicho }, async (uso) => {
        gasto = await registrarGastoFormulario(db, clinicaId, uso);
      });
      await gravar(db, clinicaId, { status: "pronto", inicio, fim: new Date().toISOString(), quem, estrutura, ...gasto });
    } catch (e) {
      const erro = (e instanceof Error ? e.message : "A IA não respondeu.").slice(0, 300);
      await gravar(db, clinicaId, { status: "erro", inicio, fim: new Date().toISOString(), quem, erro, ...gasto }).catch(() => undefined);
    }
  })();
  return { jaEstava: false, pronto };
}
