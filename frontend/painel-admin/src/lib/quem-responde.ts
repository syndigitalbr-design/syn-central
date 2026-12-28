import { and, desc, eq, like, notLike } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicaRegras, clinicaWhatsapp, contatos, preferencias } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { mesmoNumero } from "./numero-clinica";
import { normalizarNumero } from "./regras";

/**
 * QUEM A IA RESPONDE (09/12/2026, pedido do Matheus: "muita gente usa o número pessoal e o
 * profissional junto, até em grupo de família").
 *  - GRUPOS: nenhum (padrão, como sempre foi), todos, ou só os escolhidos. Em "todos", dá para
 *    desligar um grupo; em "escolhidos", liga um por um. Fica em `preferencias` (`ia-grupos:<id>`).
 *  - CONTATOS PESSOAIS: a IA nunca responde (é a lista "números ignorados" das Regras, agora com
 *    tela visual: escolhe dos contatos ou digita o número).
 *  - TESTAR SÓ NOS GRUPOS (09/12/2026): ligado, a IA responde só nos grupos liberados e ninguém
 *    no privado recebe resposta (para testar a IA num grupo com a equipe, sem risco).
 */
export const MODOS_GRUPO = ["nenhum", "todos", "escolhidos"] as const;
export type ModoGrupo = (typeof MODOS_GRUPO)[number];
export type ConfigGrupos = { modo: ModoGrupo; liberados: string[]; bloqueados: string[]; soGrupos: boolean };
const chave = (clinicaId: string) => `ia-grupos:${clinicaId}`;
const ehGrupo = (id: string) => /^[\w-]+@g\.us$/.test(id);

export async function lerGrupos(db: Db, clinicaId: string): Promise<ConfigGrupos> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  const v = p?.v as Partial<ConfigGrupos> | undefined;
  return {
    modo: MODOS_GRUPO.includes(v?.modo as ModoGrupo) ? (v!.modo as ModoGrupo) : "nenhum",
    liberados: Array.isArray(v?.liberados) ? v.liberados.filter(ehGrupo) : [],
    bloqueados: Array.isArray(v?.bloqueados) ? v.bloqueados.filter(ehGrupo) : [],
    soGrupos: v?.soGrupos === true,
  };
}

/** A IA pode responder neste grupo? */
export function grupoLiberado(cfg: ConfigGrupos, grupoId: string) {
  if (cfg.modo === "todos") return !cfg.bloqueados.includes(grupoId);
  if (cfg.modo === "escolhidos") return cfg.liberados.includes(grupoId);
  return false;
}

async function gravar(db: Db, adminId: string | null, clinicaId: string, antes: ConfigGrupos, cfg: ConfigGrupos) {
  await db
    .insert(preferencias)
    .values({ chave: chave(clinicaId), valor: cfg, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: cfg, atualizadoEm: new Date(), atualizadoPor: adminId } });
  await registrarAuditoria(db, { adminId, acao: "ia.grupos", alvo: clinicaId, antes, depois: cfg, sucesso: true });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}

export async function definirModoGrupos(db: Db, adminId: string | null, clinicaId: string, modo: string) {
  if (!MODOS_GRUPO.includes(modo as ModoGrupo)) throw new Error("Escolha: nenhum, todos ou só os escolhidos.");
  const antes = await lerGrupos(db, clinicaId);
  await gravar(db, adminId, clinicaId, antes, { ...antes, modo: modo as ModoGrupo });
}

/**
 * A pergunta da tela (09/12/2026, 2ª versão, mais simples): ONDE a IA responde?
 *  - "privado": só nas conversas individuais (grupos nunca) — o padrão;
 *  - "privado_grupos": no privado e nos grupos marcados;
 *  - "so_grupos": só nos grupos marcados, ninguém no privado (para testar com a equipe).
 */
export const ONDE_RESPONDE = ["privado", "privado_grupos", "so_grupos"] as const;
export type OndeResponde = (typeof ONDE_RESPONDE)[number];

export function ondeResponde(cfg: ConfigGrupos): OndeResponde {
  if (cfg.soGrupos) return "so_grupos";
  return cfg.modo === "nenhum" ? "privado" : "privado_grupos";
}

export async function definirOnde(db: Db, adminId: string | null, clinicaId: string, onde: string) {
  if (!ONDE_RESPONDE.includes(onde as OndeResponde)) throw new Error("Escolha onde a IA responde.");
  const antes = await lerGrupos(db, clinicaId);
  // com grupos: "todos" continua "todos" (quem já usava); senão, só os marcados
  const modo: ModoGrupo = onde === "privado" ? "nenhum" : antes.modo === "nenhum" ? "escolhidos" : antes.modo;
  await gravar(db, adminId, clinicaId, antes, { ...antes, modo, soGrupos: onde === "so_grupos" });
}

/** Liga/desliga o modo "testar só nos grupos": ninguém no privado recebe resposta da IA. */
export async function definirSoGrupos(db: Db, adminId: string | null, clinicaId: string, ligar: boolean) {
  const antes = await lerGrupos(db, clinicaId);
  await gravar(db, adminId, clinicaId, antes, { ...antes, soGrupos: ligar });
}

/** Liga/desliga um grupo (vale para o modo atual: em "todos" desligar bloqueia; em "escolhidos" ligar libera). */
export async function alternarGrupo(db: Db, adminId: string | null, clinicaId: string, grupoId: string, ligar: boolean) {
  if (!ehGrupo(grupoId)) throw new Error("Grupo inválido.");
  const antes = await lerGrupos(db, clinicaId);
  const tira = (xs: string[]) => xs.filter((x) => x !== grupoId);
  const cfg: ConfigGrupos = {
    ...antes,
    liberados: ligar ? [...tira(antes.liberados), grupoId] : tira(antes.liberados),
    bloqueados: ligar ? tira(antes.bloqueados) : [...tira(antes.bloqueados), grupoId],
  };
  await gravar(db, adminId, clinicaId, antes, cfg);
}

/**
 * O CONTROLE DE IA DE UM GRUPO DO WHATSAPP DO CLIENTE (10/12/2026): um botão só, em Conversas → Grupos.
 * Ligar: a IA do cliente responde NESTE grupo (mesmo com a IA do privado desligada) e só nele: não liga o
 * privado nem outros grupos. Desligar: para neste grupo. Faz sozinho o que antes era preciso ligar em
 * vários lugares (modo dos grupos, grupo liberado e "resposta neste contato").
 */
export async function ligarIaNoGrupo(db: Db, adminId: string | null, clinicaId: string, grupoId: string, ligar: boolean) {
  if (!ehGrupo(grupoId)) throw new Error("Grupo inválido.");
  const antes = await lerGrupos(db, clinicaId);
  const tira = (xs: string[]) => xs.filter((x) => x !== grupoId);
  const cfg: ConfigGrupos = {
    ...antes,
    modo: ligar && antes.modo === "nenhum" ? "escolhidos" : antes.modo,
    liberados: ligar ? [...tira(antes.liberados), grupoId] : tira(antes.liberados),
    bloqueados: ligar ? tira(antes.bloqueados) : [...tira(antes.bloqueados), grupoId],
  };
  await gravar(db, adminId, clinicaId, antes, cfg);
  if (ligar) await db.update(contatos).set({ iaLigada: true }).where(and(eq(contatos.clinicaId, clinicaId), eq(contatos.telefone, grupoId)));
}

/** Grupos que o WhatsApp devolveu há pouco (por instância): abrir a aba IA não espera o WhatsApp toda vez. */
const gruposGuardados = new Map<string, { em: number; lista: { id: string; nome: string; membros: number | null }[] }>();
const GUARDA_MS = 2 * 60_000;

/** Os grupos do cliente: os que o número participa (pela Evolution, se conectado) + os que já mandaram mensagem. */
export async function gruposDoCliente(db: Db, clinicaId: string): Promise<{ id: string; nome: string; membros: number | null }[]> {
  const doBanco = await db
    .select({ id: contatos.telefone, nome: contatos.nome })
    .from(contatos)
    .where(and(eq(contatos.clinicaId, clinicaId), like(contatos.telefone, "%@g.us")));
  const mapa = new Map<string, { id: string; nome: string; membros: number | null }>(doBanco.map((g) => [g.id, { id: g.id, nome: g.nome?.trim() || "Grupo sem nome", membros: null }]));
  try {
    const [w] = await db.select({ instancia: clinicaWhatsapp.instancia, status: clinicaWhatsapp.status }).from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, clinicaId));
    if (w?.instancia && w.status === "conectado") {
      const guardado = gruposGuardados.get(w.instancia);
      let lista = guardado && Date.now() - guardado.em < GUARDA_MS ? guardado.lista : null;
      if (!lista) {
        const { evolution } = await import("./integracoes/evolution");
        lista = await (await evolution()).listarGrupos(w.instancia);
        gruposGuardados.set(w.instancia, { em: Date.now(), lista });
      }
      for (const g of lista) mapa.set(g.id, g);
    }
  } catch {
    // WhatsApp fora do ar: mostra só os que já mandaram mensagem
  }
  return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

// ── contatos pessoais (a IA nunca responde) ──
export async function lerIgnorados(db: Db, clinicaId: string): Promise<string[]> {
  const [r] = await db.select({ n: clinicaRegras.numerosIgnorados }).from(clinicaRegras).where(eq(clinicaRegras.clinicaId, clinicaId));
  return r?.n ?? [];
}

/** Põe (ou tira) um número da lista "a IA nunca responde". */
export async function ignorarNumero(db: Db, adminId: string | null, clinicaId: string, texto: string, ignorar: boolean) {
  const numero = normalizarNumero(texto);
  if (!numero) throw new Error("Digite o número com DDD, por exemplo (11) 99999-0000.");
  const antes = await lerIgnorados(db, clinicaId);
  const sem = antes.filter((n) => !mesmoNumero(n, numero));
  const depois = ignorar ? [...sem, numero] : sem;
  const [existe] = await db.select({ id: clinicaRegras.clinicaId }).from(clinicaRegras).where(eq(clinicaRegras.clinicaId, clinicaId));
  if (existe) await db.update(clinicaRegras).set({ numerosIgnorados: depois }).where(eq(clinicaRegras.clinicaId, clinicaId));
  else await db.insert(clinicaRegras).values({ clinicaId, numerosIgnorados: depois });
  await registrarAuditoria(db, { adminId, acao: ignorar ? "ia.contato_pessoal.bloquear" : "ia.contato_pessoal.liberar", alvo: clinicaId, depois: { numero }, sucesso: true });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}

// ── as duas listas no painel do CLIENTE (28/12/2026) ──
export type ListaContatosIa = "so" | "nunca";
export type MudancaContatosIa = { ok: true } | { confirmar: string };

/**
 * O cliente põe ou tira um número de "a IA só responde estes" (so) ou "a IA nunca responde" (nunca). São as
 * mesmas listas do admin. Pede confirmação quando a mudança vale para TODO MUNDO: o 1º número de "só estes"
 * cala a IA para os outros, e tirar o último faz ela responder qualquer um.
 */
export async function mudarListaContatosIa(
  db: Db,
  clinicaId: string,
  d: { lista: ListaContatosIa; numero: string; por: boolean; confirmado: boolean; quem: "cliente" | "admin" },
): Promise<MudancaContatosIa> {
  if (d.lista !== "so" && d.lista !== "nunca") throw new Error("Lista inválida.");
  const numero = normalizarNumero(d.numero);
  if (!numero) throw new Error("Digite o número com DDD, por exemplo (11) 99999-0000.");
  const [[ia], nunca] = await Promise.all([
    db.select({ so: clinicaIa.numerosIa }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId)),
    lerIgnorados(db, clinicaId),
  ]);
  const so = ia?.so ?? [];
  const esta = (l: string[]) => l.some((n) => mesmoNumero(n, numero));
  if (d.por && esta(d.lista === "so" ? nunca : so))
    throw new Error(d.lista === "so" ? "Este número está em “A IA nunca responde”. Tire de lá primeiro." : "Este número está em “A IA só responde estes contatos”. Tire de lá primeiro.");
  // já está como a pessoa pediu
  if (esta(d.lista === "so" ? so : nunca) === d.por) return { ok: true };
  if (d.lista === "nunca") {
    await ignorarNumero(db, null, clinicaId, numero, d.por);
    return { ok: true };
  }
  const depois = d.por ? [...so, numero] : so.filter((n) => !mesmoNumero(n, numero));
  if (!d.confirmado) {
    if (!so.length) return { confirmar: "A IA vai responder SÓ este contato e parar de responder todos os outros. Continuar?" };
    if (!depois.length) return { confirmar: "Este é o último da lista. Sem ninguém nela, a IA volta a responder TODO MUNDO que chamar. Continuar?" };
  }
  await db.update(clinicaIa).set({ numerosIa: depois }).where(eq(clinicaIa.clinicaId, clinicaId));
  // "só responde estes" precisa responder: se a IA estava desligada neste contato, liga de novo
  if (d.por) {
    const dele = (await db.select({ id: contatos.id, telefone: contatos.telefone }).from(contatos).where(and(eq(contatos.clinicaId, clinicaId), eq(contatos.iaLigada, false), like(contatos.telefone, `%${numero.slice(-8)}`)))).filter((c) => mesmoNumero(c.telefone, numero));
    for (const c of dele) await db.update(contatos).set({ iaLigada: true }).where(eq(contatos.id, c.id));
  }
  await registrarAuditoria(db, { adminId: null, acao: "ia.numeros", alvo: clinicaId, antes: { numeros: so }, depois: { numeros: depois, quem: d.quem }, sucesso: true });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
  return { ok: true };
}

/** Contatos (sem grupos) para escolher na tela, os mais novos primeiro. */
export function contatosParaEscolher(db: Db, clinicaId: string) {
  return db
    .select({ telefone: contatos.telefone, nome: contatos.nome })
    .from(contatos)
    .where(and(eq(contatos.clinicaId, clinicaId), notLike(contatos.telefone, "%@g.us")))
    .orderBy(desc(contatos.criadoEm))
    .limit(500);
}
