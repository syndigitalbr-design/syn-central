import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, preferencias } from "@/db/schema";
import { adminOnline } from "./auth/presenca";

/**
 * EQUIPE AO VIVO (24/11/2026): onde cada sócio está no painel e o ponteiro do mouse dele, para o
 * outro ver na hora (como num compartilhamento de tela). Fica só na memória do painel (é coisa de
 * segundo a segundo, não vai para o banco). Cada tela manda a posição até ~20 vezes por segundo;
 * o painel junta e transmite para todos pela linha ao vivo (/api/ao-vivo), no máximo a cada 50 ms.
 *
 * Posição: `area = "conteudo"` → x é a fração da largura da área de conteúdo (0–1) e y são pixels
 * desde o topo do conteúdo (com a rolagem); `area = "menu"` → x e y em pixels na tela.
 */
export type Posicao = {
  id: string;
  nome: string;
  foto: string | null;
  cor: string;
  rota: string;
  /** Onde está, em palavras (ex.: "Clientes › Clínica Sorriso › IA"). */
  titulo: string;
  area: "conteudo" | "menu" | null;
  x: number;
  y: number;
  em: number;
};

/** Cores padrão: o dono (primeiro acesso) azul, o sócio verde, depois as outras. */
export const CORES_PADRAO = ["#3b82f6", "#22c55e", "#f97316", "#a855f7", "#ec4899"];
const COR_VALIDA = /^#[0-9a-f]{6}$/i;
const SOME_APOS_MS = 60_000;
const INTERVALO_TRANSMISSAO_MS = 50;

const g = globalThis as unknown as {
  __synCursores?: Map<string, Posicao>;
  __synCoresCache?: Map<string, { nome: string; foto: string | null; cor: string }>;
  __synCursorTimer?: ReturnType<typeof setTimeout> | null;
};
const posicoes = (g.__synCursores ??= new Map());
const quem = (g.__synCoresCache ??= new Map());

const chaveCor = (adminId: string) => `presenca.cor.${adminId}`;

/** Cor de cada acesso (a escolhida em Configurações ou a padrão pela ordem de criação). */
export async function coresDaEquipe(db: Db): Promise<Map<string, string>> {
  const lista = await db.select({ id: admins.id }).from(admins).orderBy(asc(admins.criadoEm));
  const prefs = await db.select().from(preferencias);
  const escolhida = new Map(prefs.filter((p) => p.chave.startsWith("presenca.cor.")).map((p) => [p.chave.slice(13), String(p.valor)]));
  return new Map(lista.map((a, i) => [a.id, escolhida.get(a.id) ?? CORES_PADRAO[i % CORES_PADRAO.length]]));
}

export async function salvarMinhaCor(db: Db, adminId: string, cor: string) {
  if (!COR_VALIDA.test(cor)) throw new Error("Cor inválida.");
  await db
    .insert(preferencias)
    .values({ chave: chaveCor(adminId), valor: cor.toLowerCase(), atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: cor.toLowerCase(), atualizadoEm: new Date(), atualizadoPor: adminId } });
  quem.delete(adminId);
  const p = posicoes.get(adminId);
  if (p) {
    p.cor = cor.toLowerCase();
    agendarTransmissao();
  }
}

async function dadosDe(db: Db, adminId: string) {
  const cache = quem.get(adminId);
  if (cache) return cache;
  const [a] = await db.select({ nome: admins.nome, foto: admins.fotoUrl }).from(admins).where(eq(admins.id, adminId));
  const cor = (await coresDaEquipe(db)).get(adminId) ?? CORES_PADRAO[0];
  const d = { nome: a?.nome.trim().split(/\s+/)[0] ?? "Alguém", foto: a?.foto ?? null, cor };
  quem.set(adminId, d);
  return d;
}

/** Lista para mandar às telas: só de quem está online agora (e sem os parados há mais de 1 min). */
export function listarPosicoes(agora = Date.now()): Posicao[] {
  for (const [id, p] of posicoes) if (agora - p.em > SOME_APOS_MS || !adminOnline(id, agora)) posicoes.delete(id);
  return [...posicoes.values()];
}

/** A pessoa saiu do painel: some a seta e a borda dela na hora. */
export function removerPosicao(adminId: string) {
  if (posicoes.delete(adminId)) agendarTransmissao();
}

function agendarTransmissao() {
  if (g.__synCursorTimer) return;
  g.__synCursorTimer = setTimeout(async () => {
    g.__synCursorTimer = null;
    const { transmitirCursores } = await import("./ao-vivo");
    transmitirCursores(listarPosicoes());
  }, INTERVALO_TRANSMISSAO_MS);
}

export async function atualizarPosicao(
  db: Db,
  adminId: string,
  dados: { rota: string; titulo?: string; area: "conteudo" | "menu" | null; x: number; y: number; saiu?: boolean },
) {
  if (dados.saiu) {
    posicoes.delete(adminId);
    agendarTransmissao();
    return;
  }
  const d = await dadosDe(db, adminId);
  const num = (v: number, max: number) => (Number.isFinite(v) ? Math.max(-max, Math.min(max, v)) : 0);
  posicoes.set(adminId, {
    id: adminId,
    ...d,
    rota: String(dados.rota).slice(0, 200),
    titulo: String(dados.titulo ?? posicoes.get(adminId)?.titulo ?? "").slice(0, 160),
    area: dados.area === "menu" || dados.area === "conteudo" ? dados.area : null,
    x: dados.area === "conteudo" ? num(dados.x, 1.2) : num(dados.x, 10_000),
    y: num(dados.y, 200_000),
    em: Date.now(),
  });
  agendarTransmissao();
}

/**
 * Campo digitado ao vivo (25/11/2026): o que o sócio escreve num campo aparece no mesmo campo de
 * quem está na mesma tela. Senhas e campos escondidos nunca são enviados (a tela já filtra).
 */
export type CampoAoVivo = { id: string; nome: string; cor: string; rota: string; campo: string; valor: string };

export async function transmitirCampo(db: Db, adminId: string, dados: { rota: string; campo: string; valor: string }) {
  const d = await dadosDe(db, adminId);
  const { transmitirCampoAoVivo } = await import("./ao-vivo");
  transmitirCampoAoVivo({
    id: adminId,
    nome: d.nome,
    cor: d.cor,
    rota: String(dados.rota).slice(0, 200),
    campo: String(dados.campo).slice(0, 120),
    valor: String(dados.valor).slice(0, 20_000),
  });
}
