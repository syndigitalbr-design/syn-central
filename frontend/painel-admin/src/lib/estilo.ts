import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, preferencias } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";

/**
 * ESTILOS DE VISUAL (25/11/2026): o "jeito" das peças (contorno, sombra, cantos, fonte), escolhido
 * no admin. O CSS de cada um está no fim de globals.css ([data-estilo="..."]). As cores vêm da paleta.
 *  - admin: Configurações → Aparência;
 *  - painel do cliente: um padrão para todos (Aparência) e, se quiser, um por cliente (aba "Acesso do cliente").
 */
export const ESTILOS = ["syn", "cartoon", "profissional", "simples", "suave"] as const;
export type Estilo = (typeof ESTILOS)[number];
export const NOMES_ESTILO: Record<Estilo, { nome: string; descricao: string }> = {
  syn: { nome: "SYN", descricao: "Azul escuro com brilho azul, cartões de vidro e fonte Inter. O layout do painel do cliente." },
  cartoon: { nome: "Cartoon", descricao: "Contorno grosso, sombra sólida e cantos redondos. Divertido (o original do admin)." },
  profissional: { nome: "Profissional", descricao: "Contorno fino, sombra leve, cantos menores e fonte Inter. Sério e limpo." },
  simples: { nome: "Simples", descricao: "Sem sombra, contorno discreto e a fonte do aparelho. O mais leve." },
  suave: { nome: "Suave", descricao: "Sem contorno forte, cantos bem redondos e sombra macia. Moderno." },
};

const CHAVE_ADMIN = "visual.estilo.admin";
const CHAVE_CLIENTES = "visual.estilo.clientes";
const chaveCliente = (clinicaId: string) => `visual.estilo.cliente:${clinicaId}`;
const valido = (v: unknown): v is Estilo => typeof v === "string" && (ESTILOS as readonly string[]).includes(v);

async function ler(db: Db, chaves: string[]) {
  const linhas = await db.select().from(preferencias).where(inArray(preferencias.chave, chaves));
  return new Map(linhas.map((l) => [l.chave, l.valor]));
}

/** Estilo do admin (padrão: cartoon). */
export async function estiloAdmin(db: Db): Promise<Estilo> {
  const v = (await ler(db, [CHAVE_ADMIN])).get(CHAVE_ADMIN);
  return valido(v) ? v : "cartoon";
}

/** Estilo padrão do painel dos clientes (padrão: SYN). */
export async function estiloPadraoClientes(db: Db): Promise<Estilo> {
  const v = (await ler(db, [CHAVE_CLIENTES])).get(CHAVE_CLIENTES);
  return valido(v) ? v : "syn";
}

/** Estilo do painel de um cliente: o dele, se escolhido; senão o padrão dos clientes (padrão: SYN). */
export async function estiloCliente(db: Db, clinicaId: string): Promise<{ estilo: Estilo; proprio: Estilo | null; padrao: Estilo }> {
  const m = await ler(db, [CHAVE_CLIENTES, chaveCliente(clinicaId)]);
  const padrao = valido(m.get(CHAVE_CLIENTES)) ? (m.get(CHAVE_CLIENTES) as Estilo) : "syn";
  const proprio = valido(m.get(chaveCliente(clinicaId))) ? (m.get(chaveCliente(clinicaId)) as Estilo) : null;
  return { estilo: proprio ?? padrao, proprio, padrao };
}

async function gravar(db: Db, adminId: string | null, chave: string, valor: Estilo | null, alvo: string) {
  if (valor === null) await db.delete(preferencias).where(eq(preferencias.chave, chave));
  else {
    await db
      .insert(preferencias)
      .values({ chave, valor, atualizadoPor: adminId })
      .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date(), atualizadoPor: adminId } });
  }
  await registrarAuditoria(db, { adminId, acao: "visual.estilo", alvo: `${alvo}: ${valor ? NOMES_ESTILO[valor].nome : "o padrão"}`, sucesso: true });
  avisarTelaMudou();
}

export async function salvarEstiloAdmin(db: Db, adminId: string | null, estilo: string) {
  if (!valido(estilo)) throw new Error("Escolha um estilo.");
  await gravar(db, adminId, CHAVE_ADMIN, estilo, "estilo do admin");
}

export async function salvarEstiloClientes(db: Db, adminId: string | null, estilo: string) {
  if (!valido(estilo)) throw new Error("Escolha um estilo.");
  await gravar(db, adminId, CHAVE_CLIENTES, estilo, "estilo padrão do painel dos clientes");
}

/** Estilo de um cliente ("padrao" = volta a seguir o padrão dos clientes). */
export async function salvarEstiloCliente(db: Db, adminId: string | null, clinicaId: string, estilo: string) {
  if (estilo !== "padrao" && !valido(estilo)) throw new Error("Escolha um estilo.");
  const [c] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, clinicaId));
  if (!c) throw new Error("Cliente não encontrado.");
  await gravar(db, adminId, chaveCliente(clinicaId), estilo === "padrao" ? null : (estilo as Estilo), `estilo do painel de ${c.nome}`);
}
