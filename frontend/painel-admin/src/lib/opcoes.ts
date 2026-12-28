import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, lancamentos, opcoes, type LISTAS_OPCOES } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { gerarSlug } from "./clinicas";

/**
 * Nichos e categorias editáveis (Configurações → Nichos e categorias): áreas das clínicas e
 * categorias de receita e despesa dos lançamentos. O `valor` (código) fica guardado nas clínicas
 * e lançamentos e nunca muda; o `nome` é o que aparece e pode ser trocado à vontade.
 */
export type Lista = (typeof LISTAS_OPCOES)[number];
export type Opcao = { id: string; lista: Lista; valor: string; nome: string; ordem: number };

export const NOMES_LISTA: Record<Lista, { titulo: string; explica: string; item: string }> = {
  area: { titulo: "Áreas dos clientes", explica: "Aparecem em Novo cliente, na Visão geral e no filtro da lista de Clientes.", item: "área" },
  receita: { titulo: "Categorias de receita", explica: "O “Tipo” das entradas em Dashboard → Lançamentos.", item: "categoria" },
  despesa: { titulo: "Categorias de despesa", explica: "O “Tipo” das saídas em Dashboard → Lançamentos.", item: "categoria" },
};

/** Usadas pelas contas automáticas: dá para renomear, não para remover. */
export const PROTEGIDAS: Record<string, string> = {
  "receita:mensalidade": "as mensalidades automáticas usam esta categoria",
  "receita:implantacao": "a implantação de cada cliente usa esta categoria",
  "despesa:ia": "o custo da IA entra sozinho nesta categoria",
};

const NOME_MAX = 40;

export async function listarOpcoes(db: Db, lista?: Lista): Promise<Opcao[]> {
  return db
    .select({ id: opcoes.id, lista: opcoes.lista, valor: opcoes.valor, nome: opcoes.nome, ordem: opcoes.ordem })
    .from(opcoes)
    .where(lista ? eq(opcoes.lista, lista) : undefined)
    .orderBy(asc(opcoes.lista), asc(opcoes.ordem), asc(opcoes.criadoEm));
}

/** Nomes para mostrar: área e categoria (receita ou despesa). Código desconhecido = o próprio código. */
export async function nomesDasOpcoes(db: Db) {
  const todas = await listarOpcoes(db);
  const area = new Map(todas.filter((o) => o.lista === "area").map((o) => [o.valor, o.nome]));
  const categoria = new Map(todas.filter((o) => o.lista !== "area").map((o) => [o.valor, o.nome]));
  return {
    todas,
    area: (v: string) => area.get(v) ?? v,
    categoria: (v: string) => categoria.get(v) ?? v,
    da: (lista: Lista) => todas.filter((o) => o.lista === lista),
  };
}

/** Quantas clínicas/lançamentos usam o código (para não remover o que está em uso). */
export async function usoDaOpcao(db: Db, lista: Lista, valor: string): Promise<number> {
  if (lista === "area") {
    const [r] = await db.select({ n: count() }).from(clinicas).where(and(eq(clinicas.nicho, valor), isNull(clinicas.excluidaEm)));
    return r.n;
  }
  const [r] = await db.select({ n: count() }).from(lancamentos).where(and(eq(lancamentos.tipo, lista), eq(lancamentos.categoria, valor)));
  return r.n;
}

function conferirNome(nome: string) {
  const n = nome.trim().replace(/\s+/g, " ");
  if (n.length < 2) throw new Error("Digite um nome com pelo menos 2 letras.");
  if (n.length > NOME_MAX) throw new Error(`Nome grande demais (máx. ${NOME_MAX} letras).`);
  return n;
}

async function lerOpcao(db: Db, id: string) {
  const [o] = await db.select().from(opcoes).where(eq(opcoes.id, id));
  if (!o) throw new Error("Item não encontrado.");
  return o;
}

async function nomeRepetido(db: Db, lista: Lista, nome: string, exceto?: string) {
  const lista_ = await listarOpcoes(db, lista);
  return lista_.some((o) => o.id !== exceto && o.nome.toLocaleLowerCase("pt-BR") === nome.toLocaleLowerCase("pt-BR"));
}

export async function adicionarOpcao(db: Db, adminId: string | null, lista: Lista, nome: string): Promise<string> {
  const n = conferirNome(nome);
  if (await nomeRepetido(db, lista, n)) throw new Error(`Já existe “${n}” nessa lista.`);
  // receita e despesa dividem o mesmo campo nos lançamentos: o código não pode repetir entre elas
  const mesmas: Lista[] = lista === "area" ? ["area"] : ["receita", "despesa"];
  const usados = (await db.select({ v: opcoes.valor }).from(opcoes).where(inArray(opcoes.lista, mesmas))).map((r) => r.v);
  const valor = gerarSlug(n, usados).replace(/-/g, "_");
  const atuais = await listarOpcoes(db, lista);
  const ordem = Math.max(0, ...atuais.map((o) => o.ordem)) + 1;
  const [o] = await db.insert(opcoes).values({ lista, valor, nome: n, ordem }).returning({ id: opcoes.id });
  await registrarAuditoria(db, { adminId, acao: "opcao.criar", alvo: n, depois: { lista, valor, nome: n }, sucesso: true });
  avisarTelaMudou();
  return o.id;
}

export async function renomearOpcao(db: Db, adminId: string | null, id: string, nome: string) {
  const o = await lerOpcao(db, id);
  const n = conferirNome(nome);
  if (n === o.nome) return;
  if (await nomeRepetido(db, o.lista, n, id)) throw new Error(`Já existe “${n}” nessa lista.`);
  await db.update(opcoes).set({ nome: n }).where(eq(opcoes.id, id));
  await registrarAuditoria(db, { adminId, acao: "opcao.renomear", alvo: n, antes: { nome: o.nome }, depois: { nome: n }, sucesso: true });
  avisarTelaMudou();
}

export async function removerOpcao(db: Db, adminId: string | null, id: string) {
  const o = await lerOpcao(db, id);
  const protegida = PROTEGIDAS[`${o.lista}:${o.valor}`];
  if (protegida) throw new Error(`“${o.nome}” não pode ser removida: ${protegida}. Dá para mudar o nome.`);
  const uso = await usoDaOpcao(db, o.lista, o.valor);
  if (uso > 0) {
    const onde = o.lista === "area" ? `${uso} ${uso === 1 ? "cliente usa" : "clientes usam"}` : `${uso} ${uso === 1 ? "lançamento usa" : "lançamentos usam"}`;
    throw new Error(`“${o.nome}” está em uso (${onde}). Troque antes de remover, ou só mude o nome.`);
  }
  if ((await listarOpcoes(db, o.lista)).length <= 1) throw new Error("A lista precisa ter pelo menos um item.");
  await db.delete(opcoes).where(eq(opcoes.id, id));
  await registrarAuditoria(db, { adminId, acao: "opcao.remover", alvo: o.nome, antes: { lista: o.lista, valor: o.valor }, sucesso: true });
  avisarTelaMudou();
}

/** Sobe (-1) ou desce (+1) um item na lista. */
export async function moverOpcao(db: Db, adminId: string | null, id: string, direcao: -1 | 1) {
  const o = await lerOpcao(db, id);
  const lista = await listarOpcoes(db, o.lista);
  const i = lista.findIndex((x) => x.id === id);
  const j = i + direcao;
  if (j < 0 || j >= lista.length) return;
  const nova = [...lista];
  [nova[i], nova[j]] = [nova[j], nova[i]];
  for (const [k, x] of nova.entries()) await db.update(opcoes).set({ ordem: k + 1 }).where(eq(opcoes.id, x.id));
  await registrarAuditoria(db, { adminId, acao: "opcao.ordem", alvo: o.nome, sucesso: true });
  avisarTelaMudou();
}

/** A área existe? (clínica com área removida/desconhecida cai na primeira da lista) */
export async function areaValida(db: Db, valor: string): Promise<string> {
  const areas = await listarOpcoes(db, "area");
  return areas.find((a) => a.valor === valor)?.valor ?? areas[0]?.valor ?? valor;
}

/** De qual lista (receita/despesa) é a categoria? null = não existe. */
export async function tipoDaCategoria(db: Db, valor: string): Promise<"receita" | "despesa" | null> {
  const [o] = await db
    .select({ lista: opcoes.lista })
    .from(opcoes)
    .where(and(eq(opcoes.valor, valor), inArray(opcoes.lista, ["receita", "despesa"])));
  return (o?.lista as "receita" | "despesa" | undefined) ?? null;
}
