import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { preferencias } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { HEX, PALETAS, type CoresPainel } from "./cores";

export * from "./cores";

const CHAVE = "cores_painel";

/** Lê as cores salvas (ou null = padrão SYN). Nunca quebra a página se algo estiver errado. */
export async function lerCores(db: Db): Promise<CoresPainel | null> {
  try {
    const [l] = await db.select().from(preferencias).where(eq(preferencias.chave, CHAVE));
    const v = l?.valor as Partial<CoresPainel> | undefined;
    if (!v) return null;
    const base = { fundo: v.fundo, principal: v.principal, destaque: v.destaque, secundaria: v.secundaria };
    if (!Object.values(base).every((c) => typeof c === "string" && HEX.test(c))) return null;
    // opcionais (03/12/2026): só entram se forem cores válidas
    const extras = Object.fromEntries((["texto", "menu", "contorno", "ok", "falha", "atencao"] as const).flatMap((k) => (typeof v[k] === "string" && HEX.test(v[k]!) ? [[k, v[k]]] : [])));
    return { ...(base as CoresPainel), ...extras };
  } catch {
    return null;
  }
}

/** Salva as cores (null volta ao padrão SYN). */
export async function salvarCores(db: Db, adminId: string | null, cores: CoresPainel | null): Promise<void> {
  if (cores === null) {
    await db.delete(preferencias).where(eq(preferencias.chave, CHAVE));
  } else {
    for (const [nome, valor] of Object.entries(cores)) {
      if (valor !== undefined && !HEX.test(valor)) throw new Error(`Cor inválida em "${nome}": use o formato #RRGGBB.`);
    }
    const limpas = Object.fromEntries(Object.entries(cores).flatMap(([k, v]) => (v ? [[k, v.toLowerCase()]] : [])));
    await db
      .insert(preferencias)
      .values({ chave: CHAVE, valor: limpas, atualizadoPor: adminId })
      .onConflictDoUpdate({ target: preferencias.chave, set: { valor: limpas, atualizadoPor: adminId, atualizadoEm: new Date() } });
  }
  await registrarAuditoria(db, { adminId, acao: "aparencia.cores", depois: cores, sucesso: true });
}


// ── Paletas com nome (26/11/2026): as prontas e as criadas pelos sócios, todas editáveis ──
export type Paleta = { id: string; nome: string; cores: CoresPainel };
const CHAVE_PALETAS = "paletas_painel";
const mesmas = (a: CoresPainel, b: CoresPainel) => (["fundo", "principal", "destaque", "secundaria"] as const).every((k) => a[k].toLowerCase() === b[k].toLowerCase());

/** As paletas (enquanto ninguém mexeu, são as prontas). */
export async function lerPaletas(db: Db): Promise<Paleta[]> {
  try {
    const [l] = await db.select().from(preferencias).where(eq(preferencias.chave, CHAVE_PALETAS));
    const v = l?.valor;
    if (!Array.isArray(v)) return PALETAS.map((p) => ({ ...p, cores: { ...p.cores } }));
    return (v as Paleta[]).filter((p) => p && typeof p.id === "string" && typeof p.nome === "string" && p.cores && Object.values(p.cores).every((c) => c === undefined || (typeof c === "string" && HEX.test(c))));
  } catch {
    return PALETAS.map((p) => ({ ...p, cores: { ...p.cores } }));
  }
}

async function gravarPaletas(db: Db, adminId: string | null, lista: Paleta[]) {
  await db
    .insert(preferencias)
    .values({ chave: CHAVE_PALETAS, valor: lista, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: lista, atualizadoPor: adminId, atualizadoEm: new Date() } });
}

/** Cria (sem id) ou atualiza (com id) uma paleta: nome e cores. Devolve o id. */
export async function salvarPaleta(db: Db, adminId: string | null, p: { id?: string; nome: string; cores: CoresPainel }): Promise<string> {
  const nome = p.nome.trim().replace(/\s+/g, " ");
  if (!nome) throw new Error("Dê um nome para a paleta.");
  if (nome.length > 30) throw new Error("O nome da paleta pode ter no máximo 30 letras.");
  for (const [k, v] of Object.entries(p.cores)) if (v !== undefined && !HEX.test(v)) throw new Error(`Cor inválida em "${k}": use o formato #RRGGBB.`);
  const cores = Object.fromEntries(Object.entries(p.cores).flatMap(([k, v]) => (v ? [[k, v.toLowerCase()]] : []))) as CoresPainel;
  const lista = await lerPaletas(db);
  if (lista.some((x) => x.id !== p.id && x.nome.toLowerCase() === nome.toLowerCase())) throw new Error(`Já existe uma paleta chamada "${nome}".`);
  let id = p.id;
  if (id) {
    const i = lista.findIndex((x) => x.id === id);
    if (i < 0) throw new Error("Paleta não encontrada.");
    lista[i] = { id, nome, cores };
  } else {
    id = crypto.randomUUID();
    lista.push({ id, nome, cores });
  }
  await gravarPaletas(db, adminId, lista);
  await registrarAuditoria(db, { adminId, acao: "aparencia.paleta", alvo: nome, depois: cores, sucesso: true });
  return id;
}

/** Põe de volta as paletas prontas que não estão na lista (as de vocês continuam). Devolve quantas entraram. */
export async function adicionarPaletasProntas(db: Db, adminId: string | null): Promise<number> {
  const lista = await lerPaletas(db);
  const nomes = new Set(lista.map((p) => p.nome.toLowerCase()));
  const novas = PALETAS.filter((p) => !lista.some((x) => x.id === p.id) && !nomes.has(p.nome.toLowerCase())).map((p) => ({ ...p, cores: { ...p.cores } }));
  if (novas.length) {
    await gravarPaletas(db, adminId, [...lista, ...novas]);
    await registrarAuditoria(db, { adminId, acao: "aparencia.paleta", alvo: `${novas.length} paletas prontas`, sucesso: true });
  }
  return novas.length;
}

export async function apagarPaleta(db: Db, adminId: string | null, id: string) {
  const lista = await lerPaletas(db);
  const alvo = lista.find((x) => x.id === id);
  if (!alvo) throw new Error("Paleta não encontrada.");
  await gravarPaletas(db, adminId, lista.filter((x) => x.id !== id));
  await registrarAuditoria(db, { adminId, acao: "aparencia.paleta.apagar", alvo: alvo.nome, sucesso: true });
}

/**
 * Limpa as "Minhas cores 2, 3, 4…" criadas sozinhas (03/12/2026): apaga só as que repetem
 * exatamente as cores de outra paleta. As de nome próprio nunca são tocadas.
 */
export async function limparPaletasRepetidas(db: Db) {
  const lista = await lerPaletas(db);
  const ficam: Paleta[] = [];
  for (const p of lista) {
    const auto = /^minhas cores( \d+)?$/i.test(p.nome.trim());
    if (auto && ficam.some((x) => mesmas(x.cores, p.cores))) continue;
    ficam.push(p);
  }
  if (ficam.length !== lista.length) await gravarPaletas(db, null, ficam);
}

/** (Antigo, não é mais chamado desde 03/12/2026: criava "Minhas cores N" sem parar.) */
export async function guardarCoresAtuais(db: Db) {
  const atuais = await lerCores(db);
  if (!atuais) return;
  const lista = await lerPaletas(db);
  if (lista.some((p) => mesmas(p.cores, atuais))) return;
  let nome = "Minhas cores";
  for (let n = 2; lista.some((p) => p.nome.toLowerCase() === nome.toLowerCase()); n++) nome = `Minhas cores ${n}`;
  await salvarPaleta(db, null, { nome, cores: atuais });
}
