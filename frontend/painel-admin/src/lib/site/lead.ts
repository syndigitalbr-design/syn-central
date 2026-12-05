import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { crmContatos, crmInteracoes, crmTarefas } from "@/db/schema";
import { registrarAuditoria } from "../auditoria";
import { criarContato } from "../crm";

/**
 * PEDIDO DE CONTATO DO SITE (02/12/2026, pedido do Breno). Preço só com o time: no site, os botões
 * abrem um formulário (nome completo, negócio, WhatsApp). O pedido vira um lead na Operação do admin
 * (etapa Lead frio, temperatura Quente, tag "site") com uma tarefa "Chamar no WhatsApp" para agora,
 * que aparece na aba Hoje. Se o mesmo WhatsApp já é lead, não duplica: ganha uma anotação e a tarefa.
 */
export const INTERESSES = {
  teste: "Quer fazer o teste grátis de 3 dias",
  conversar: "Quer conversar com o time",
} as const;
export type Interesse = keyof typeof INTERESSES;
/** Começo do título da tarefa do pedido: é por ele que o admin sabe que o lead está esperando (pedidos.ts). */
export const PREFIXO_TAREFA_SITE = "Chamar no WhatsApp (site)";

/** "(15) 99100-0380" → "5515991000380". Aceita com ou sem 55; precisa de DDD + número (10 ou 11 dígitos). */
export function normalizarWhatsapp(v: string): string | null {
  let d = v.replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  if (d.startsWith("0") || d[2] === "0") return null;
  return `55${d}`;
}

/** "5515991000380" → "(15) 99100-0380" */
export function whatsappLegivel(d: string): string {
  const n = d.startsWith("55") ? d.slice(2) : d;
  const meio = n.length === 11 ? 7 : 6;
  return `(${n.slice(0, 2)}) ${n.slice(2, meio)}-${n.slice(meio)}`;
}

const texto = (min: number, max: number, msg: string) =>
  z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(min, msg).max(max, msg));

export const esquemaLeadSite = z.object({
  nome: texto(3, 80, "Digite o seu nome completo.").refine((v) => v.includes(" "), "Digite o seu nome completo (nome e sobrenome)."),
  negocio: texto(2, 120, "Conte o ramo do seu negócio."),
  whatsapp: z
    .string()
    .transform((v, ctx) => {
      const n = normalizarWhatsapp(v);
      if (!n) ctx.addIssue({ code: "custom", message: "Digite o WhatsApp com DDD, ex.: (15) 99100-0380." });
      return n ?? "";
    }),
  interesse: z.enum(["teste", "conversar"]).catch("teste"),
  /** Plano em que o visitante clicou, se veio de um cartão de plano. */
  plano: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => (v && /^SYN [A-Z]+$/.test(v) ? v : null)),
});
export type LeadSite = z.output<typeof esquemaLeadSite>;

// ── Limite contra robôs e abuso (memória do servidor; reinicia junto com o painel) ──
export const MAX_POR_IP_HORA = 5;
export const MAX_GERAL_HORA = 60;
const HORA = 3600_000;
const porIp = new Map<string, number[]>();
let geral: number[] = [];

/** true = pode registrar; false = passou do limite (por IP ou geral) na última hora. */
export function dentroDoLimite(ip: string, agora = Date.now()): boolean {
  const recentes = (porIp.get(ip) ?? []).filter((t) => agora - t < HORA);
  geral = geral.filter((t) => agora - t < HORA);
  if (recentes.length >= MAX_POR_IP_HORA || geral.length >= MAX_GERAL_HORA) {
    porIp.set(ip, recentes);
    return false;
  }
  recentes.push(agora);
  geral.push(agora);
  porIp.set(ip, recentes);
  if (porIp.size > 5000) porIp.clear();
  return true;
}
export function zerarLimiteSite() {
  porIp.clear();
  geral = [];
}

/** Texto da anotação e da tarefa (o que o time lê no admin). */
export function resumoDoPedido(l: LeadSite): string {
  return [
    `Pedido pelo site (syngroup.online): ${INTERESSES[l.interesse]}.`,
    l.plano ? `Clicou no plano ${l.plano}.` : null,
    `Nome: ${l.nome} · Ramo: ${l.negocio} · WhatsApp: ${whatsappLegivel(l.whatsapp)}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Grava o pedido: lead novo (ou anotação no lead que já tem esse WhatsApp) + tarefa para agora. */
export async function registrarLeadSite(db: Db, l: LeadSite, agora = new Date()): Promise<{ id: string; novo: boolean }> {
  const resumo = resumoDoPedido(l);
  const tags = ["site", l.interesse === "teste" ? "teste-gratis" : "quer-conversar"];
  const [existente] = await db
    .select({ id: crmContatos.id, tags: crmContatos.tags })
    .from(crmContatos)
    .where(sql`regexp_replace(coalesce(${crmContatos.whatsapp}, ''), '\\D', '', 'g') = ${l.whatsapp}`)
    .orderBy(desc(crmContatos.criadoEm))
    .limit(1);

  let id: string;
  if (existente) {
    id = existente.id;
    await db
      .update(crmContatos)
      .set({ temperatura: "quente", tags: [...new Set([...existente.tags, ...tags])], proximoFollowupEm: agora, atualizadoEm: agora })
      .where(eq(crmContatos.id, id));
    await db.insert(crmInteracoes).values({ contatoId: id, usuarioId: null, tipo: "nota", conteudo: `Pediu contato de novo. ${resumo}` });
    await registrarAuditoria(db, { adminId: null, acao: "site.lead", alvo: id, depois: { negocio: l.negocio, repetido: true }, sucesso: true });
  } else {
    id = await criarContato(db, null, {
      empresa: l.negocio,
      responsavel: l.nome,
      whatsapp: l.whatsapp,
      telefone: l.whatsapp,
      origem: "Site (syngroup.online)",
      canalOrigem: "marketing",
      temperatura: "quente",
      tags: tags.join(","),
      etapa: "lead_frio",
      observacoes: resumo,
    });
    await db.update(crmContatos).set({ proximoFollowupEm: agora }).where(eq(crmContatos.id, id));
    await registrarAuditoria(db, { adminId: null, acao: "site.lead", alvo: id, depois: { negocio: l.negocio, interesse: l.interesse }, sucesso: true });
  }

  await db.insert(crmTarefas).values({
    contatoId: id,
    tipo: "followup",
    titulo: `${PREFIXO_TAREFA_SITE}: ${l.interesse === "teste" ? "quer o teste grátis" : "quer conversar"}${l.plano ? ` · ${l.plano}` : ""}`,
    inicio: agora,
  });
  const { avisarTelaMudou } = await import("../ao-vivo");
  avisarTelaMudou();
  return { id, novo: !existente };
}
