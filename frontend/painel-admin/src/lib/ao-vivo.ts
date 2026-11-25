import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, clinicas, crmContatos, recursosControle } from "@/db/schema";
import { fraseDaAcao, geraAviso, tipoDaAcao, type TipoMudanca } from "./acoes";
import type { EntradaAuditoria } from "./auditoria";
import { reais } from "./formato";

/**
 * "Rádio" do painel: tudo o que muda é anunciado aqui e chega na hora a todas as telas
 * abertas (pelo endereço /api/ao-vivo). O painel roda num servidor só, então a memória
 * dele basta. Fica no globalThis porque o Next tem várias cópias deste arquivo.
 */

/** Algo que uma pessoa fez: vira aviso no canto da tela de todo mundo. */
export type Mudanca = {
  id: string;
  tipo: TipoMudanca;
  quemId: string | null;
  quem: string;
  frase: string;
  quando: string;
};

export type EventoAoVivo =
  | { evento: "mudanca"; dados: Mudanca }
  /** Dados mudaram sem ninguém clicar (ex.: WhatsApp conectou): só atualiza as telas. */
  | { evento: "tela"; dados: Record<string, never> }
  /** Alguém abriu ou fechou o painel: atualiza "quem está online". */
  | { evento: "presenca"; dados: Record<string, never> }
  /** Onde cada sócio está e o ponteiro do mouse (24/11/2026). */
  | { evento: "cursores"; dados: import("./cursores").Posicao[] }
  /** O que o sócio está digitando num campo (25/11/2026). */
  | { evento: "campo"; dados: import("./cursores").CampoAoVivo }
  /** Um sócio chamou outro para entrar numa reunião (aviso grande na tela de quem foi chamado). */
  | { evento: "chamado"; dados: Chamado };

/** Chamado para reunião (25/11/2026). */
export type Chamado = { id: string; deId: string; deNome: string; para: string[]; titulo: string; link: string; quando: string };

type Ouvinte = (e: EventoAoVivo) => void;
const global_ = globalThis as unknown as { __synAoVivo?: Set<Ouvinte> };
const ouvintes = (global_.__synAoVivo ??= new Set());

export function assinar(fn: Ouvinte): () => void {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

export const quantosOuvindo = () => ouvintes.size;

function transmitir(e: EventoAoVivo) {
  for (const fn of ouvintes) {
    try {
      fn(e);
    } catch {
      // uma tela com problema não pode impedir as outras de receber
    }
  }
}

/** Atualiza as telas abertas sem mostrar aviso. */
export const avisarTelaMudou = () => transmitir({ evento: "tela", dados: {} });
export const avisarPresencaMudou = () => transmitir({ evento: "presenca", dados: {} });
export const transmitirCursores = (dados: import("./cursores").Posicao[]) => transmitir({ evento: "cursores", dados });
export const transmitirCampoAoVivo = (dados: import("./cursores").CampoAoVivo) => transmitir({ evento: "campo", dados });

// ── Chamar sócio para a reunião (25/11/2026) ──
/**
 * O chamado vale 15 minutos: quem estiver com o painel aberto vê na hora; quem abrir o painel
 * nesse tempo vê ao entrar. Quem clicar em "Entrar" ou "Agora não" não vê de novo.
 */
const VALIDADE_CHAMADO_MS = 15 * 60_000;
const global2 = globalThis as unknown as { __synChamados?: Map<string, { c: Chamado; expira: number; vistos: Set<string> }> };
const chamados = (global2.__synChamados ??= new Map());

export function chamarParaReuniao(c: Chamado) {
  const agora = Date.now();
  for (const [id, x] of chamados) if (x.expira < agora) chamados.delete(id);
  chamados.set(c.id, { c, expira: agora + VALIDADE_CHAMADO_MS, vistos: new Set() });
  transmitir({ evento: "chamado", dados: c });
}

/** Chamados ainda valendo para esta pessoa (para mostrar quando ela abre o painel). */
export function chamadosPendentes(adminId: string): Chamado[] {
  const agora = Date.now();
  return [...chamados.values()].filter((x) => x.expira >= agora && x.c.para.includes(adminId) && !x.vistos.has(adminId)).map((x) => x.c);
}

export function marcarChamadoVisto(id: string, adminId: string) {
  chamados.get(id)?.vistos.add(adminId);
}

const MODO_NOME = { desligado: "Desligado", teste: "Teste", ia: "IA" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Nome legível da "coisa" afetada (clínica, contato, lançamento, e-mail, chave). */
async function nomeDoAlvo(db: Db, e: EntradaAuditoria): Promise<string | null> {
  const dados = (e.depois ?? e.antes ?? null) as Record<string, unknown> | null;
  if (e.acao.startsWith("lancamento.") && dados) {
    const valor = typeof dados.valorCentavos === "number" ? ` (${reais(dados.valorCentavos)})` : "";
    return `“${String(dados.descricao ?? "")}”${valor}`;
  }
  if (e.acao === "crm.interacao" && e.alvo) {
    const [c] = await db.select({ nome: crmContatos.empresa }).from(crmContatos).where(eq(crmContatos.id, e.alvo));
    return c?.nome ?? null;
  }
  if (e.acao === "crm.etapa" && e.alvo) {
    const { NOMES_ETAPA } = await import("./crm");
    const [c] = await db.select({ nome: crmContatos.empresa }).from(crmContatos).where(eq(crmContatos.id, e.alvo));
    const etapa = NOMES_ETAPA[(dados?.etapa as keyof typeof NOMES_ETAPA) ?? "lead_frio"];
    return c ? `${c.nome} para “${etapa}”` : null;
  }
  // IA de um contato: o nome vem junto no registro (contato de clínica ou do Controle)
  if (e.acao.startsWith("ia.contato.") && typeof dados?.contato === "string") return dados.contato;
  if (!e.alvo) return null;
  if (!UUID.test(e.alvo)) return e.alvo; // já é nome ou e-mail
  if (e.acao === "ia.modo") {
    const [cl] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, e.alvo));
    const modo = (MODO_NOME as Record<string, string>)[String(dados?.modo)] ?? String(dados?.modo ?? "");
    return cl ? `${cl.nome} no modo ${modo}` : null;
  }
  if (e.acao.startsWith("ia.recurso.")) {
    const [r] = await db.select({ nome: recursosControle.nome }).from(recursosControle).where(eq(recursosControle.id, e.alvo));
    return r?.nome ?? null;
  }
  const [cl] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, e.alvo));
  if (cl) return cl.nome;
  const [ct] = await db.select({ nome: crmContatos.empresa }).from(crmContatos).where(eq(crmContatos.id, e.alvo));
  if (ct) return ct.nome;
  return typeof dados?.empresa === "string" ? dados.empresa : null;
}

/** Chamado pela Auditoria: transforma a ação registrada em aviso para todas as telas. */
export async function anunciar(db: Db, e: EntradaAuditoria & { id: string; criadoEm: Date }): Promise<void> {
  if (!e.sucesso || ouvintes.size === 0) return; // ninguém olhando: nada a fazer
  if (!geraAviso(e.acao)) return;
  try {
    const [quem] = e.adminId
      ? await db.select({ nome: admins.nome }).from(admins).where(inArray(admins.id, [e.adminId]))
      : [];
    transmitir({
      evento: "mudanca",
      dados: {
        id: e.id,
        tipo: tipoDaAcao(e.acao),
        quemId: e.adminId,
        quem: quem?.nome.trim().split(/\s+/)[0] ?? "Alguém",
        frase: fraseDaAcao(e.acao, await nomeDoAlvo(db, e)),
        quando: e.criadoEm.toISOString(),
      },
    });
  } catch {
    // o aviso é um extra: se falhar, a ação já foi feita e as telas se atualizam mesmo assim
    avisarTelaMudou();
  }
}
