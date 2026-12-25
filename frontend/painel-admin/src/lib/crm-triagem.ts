import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, crmContatos } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import type { Etapa } from "./crm";

/**
 * TRIAGEM (09/12/2026, pedido do Matheus). Todo lead que alguém traz com a IA cai num "monte" sem
 * dono. Na triagem a equipe puxa leads do monte (para si ou para outra pessoa) e cada um trabalha os
 * seus na aba Prospectar, batendo as metas do dia, da semana e do mês.
 */
export const ETAPAS_PROSPECCAO: Etapa[] = ["lead_frio", "primeiro_contato", "nao_respondeu"];

export type LeadDaTriagem = {
  id: string;
  empresa: string;
  nicho: string | null;
  cidade: string | null;
  bairro: string | null;
  porque: string | null;
  origem: string | null;
  whatsapp: string | null;
  telefone: string | null;
  instagram: string | null;
  criadoEm: Date;
};

/** O monte (leads de prospecção sem dono) e quantos leads em prospecção cada pessoa tem. */
export async function triagem(db: Db, f: { grupo?: string; nicho?: string } = {}) {
  const [monte, porPessoa, equipe] = await Promise.all([
    db
      .select({
        id: crmContatos.id,
        empresa: crmContatos.empresa,
        nicho: crmContatos.nicho,
        cidade: crmContatos.cidade,
        bairro: crmContatos.bairro,
        porque: crmContatos.porque,
        origem: crmContatos.origem,
        whatsapp: crmContatos.whatsapp,
        telefone: crmContatos.telefone,
        instagram: crmContatos.instagram,
        criadoEm: crmContatos.criadoEm,
      })
      .from(crmContatos)
      .where(and(isNull(crmContatos.responsavelId), inArray(crmContatos.etapa, ETAPAS_PROSPECCAO)))
      .orderBy(asc(crmContatos.criadoEm)),
    db
      .select({ id: crmContatos.responsavelId, n: count() })
      .from(crmContatos)
      .where(inArray(crmContatos.etapa, ETAPAS_PROSPECCAO))
      .groupBy(crmContatos.responsavelId),
    db.select({ id: admins.id, nome: admins.nome, fotoUrl: admins.fotoUrl }).from(admins).orderBy(asc(admins.nome)),
  ]);
  const grupos = contar(monte.map((l) => l.origem?.trim() || "Sem grupo"));
  const nichos = contar(monte.map((l) => l.nicho?.trim() || "Sem nicho"));
  const lista = monte.filter(
    (l) =>
      (!f.grupo || (l.origem?.trim() || "Sem grupo") === f.grupo) &&
      (!f.nicho || (l.nicho?.trim() || "Sem nicho") === f.nicho),
  );
  return {
    lista: lista as LeadDaTriagem[],
    total: monte.length,
    grupos,
    nichos,
    pessoas: equipe.map((a) => ({ ...a, leads: Number(porPessoa.find((p) => p.id === a.id)?.n ?? 0) })),
  };
}

function contar(xs: string[]) {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).map(([nome, n]) => ({ nome, n }));
}

/** Passa leads para alguém (ou devolve ao monte com `para` = null). */
export async function distribuir(db: Db, adminId: string | null, ids: string[], para: string | null) {
  if (!ids.length) throw new Error("Escolha pelo menos um lead.");
  if (ids.length > 1000) throw new Error("No máximo 1.000 leads por vez.");
  if (para) {
    const [a] = await db.select({ id: admins.id }).from(admins).where(eq(admins.id, para));
    if (!a) throw new Error("Essa pessoa não existe mais.");
  }
  await db.update(crmContatos).set({ responsavelId: para, atualizadoEm: new Date() }).where(inArray(crmContatos.id, ids));
  await registrarAuditoria(db, { adminId, acao: "crm.triagem", depois: { leads: ids.length, para }, sucesso: true });
  return ids.length;
}

/** Puxa os próximos N do monte (os mais antigos primeiro), do grupo/nicho escolhido. */
export async function puxarDoMonte(db: Db, adminId: string | null, para: string, n: number, f: { grupo?: string; nicho?: string } = {}) {
  const quantos = Math.max(1, Math.min(200, Math.floor(n)));
  const { lista } = await triagem(db, f);
  const ids = lista.slice(0, quantos).map((l) => l.id);
  if (!ids.length) throw new Error("Não tem lead sem dono. Traga mais com a IA em Prospecção → Trazer leads.");
  return distribuir(db, adminId, ids, para);
}
