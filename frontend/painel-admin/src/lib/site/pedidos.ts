import { and, asc, eq, gte, like } from "drizzle-orm";
import type { Db } from "@/db";
import { crmContatos, crmTarefas } from "@/db/schema";
import { haQuanto, hora } from "../formato";
import { PREFIXO_TAREFA_SITE, whatsappLegivel } from "./lead";

export { PREFIXO_TAREFA_SITE };

/**
 * PEDIDO DO SITE ESPERANDO (05/12/2026, pedido do Breno). Quem preenche o formulário do site já está
 * interessado: precisa ser chamado logo. Enquanto a tarefa "Chamar no WhatsApp (site)" do lead estiver
 * aberta, ele é URGENTE no admin (faixa no topo da Operação, cartão pulsando, selo no menu, alerta
 * "Agora" no Início) e o grupo "Leads do site" recebe o aviso na hora e um lembrete se ninguém chamar.
 * Para de ser urgente quando alguém registra o contato (WhatsApp, ligação…), marca a tarefa como feita
 * ou clica em "Já chamei".
 */
/** Sem ninguém chamar depois disso, o grupo recebe um lembrete (uma vez). */
export const MINUTOS_LEMBRETE_SITE = 30;
/** Endereço do admin para o link da ficha no aviso. */
const ADMIN = "https://admin.syngroup.online";

export type PedidoSite = {
  tarefaId: string;
  contatoId: string;
  nome: string | null;
  negocio: string;
  whatsapp: string | null;
  /** "quer o teste grátis · SYN PRO" (o que vem depois de "Chamar no WhatsApp (site): "). */
  interesse: string;
  desde: Date;
  concluida: boolean;
  /** Já era lead antes deste pedido (pediu de novo). */
  repetido: boolean;
};

const ehDoSite = like(crmTarefas.titulo, `${PREFIXO_TAREFA_SITE}%`);

async function lerPedidos(db: Db, onde: ReturnType<typeof and>): Promise<PedidoSite[]> {
  const linhas = await db
    .select({
      tarefaId: crmTarefas.id,
      contatoId: crmContatos.id,
      nome: crmContatos.responsavel,
      negocio: crmContatos.empresa,
      whatsapp: crmContatos.whatsapp,
      telefone: crmContatos.telefone,
      titulo: crmTarefas.titulo,
      desde: crmTarefas.inicio,
      concluida: crmTarefas.concluida,
      leadDesde: crmContatos.criadoEm,
    })
    .from(crmTarefas)
    .innerJoin(crmContatos, eq(crmContatos.id, crmTarefas.contatoId))
    .where(onde)
    .orderBy(asc(crmTarefas.inicio));
  return linhas.map((l) => ({
    tarefaId: l.tarefaId,
    contatoId: l.contatoId,
    nome: l.nome,
    negocio: l.negocio,
    whatsapp: l.whatsapp || l.telefone,
    interesse: l.titulo.slice(PREFIXO_TAREFA_SITE.length).replace(/^:\s*/, "").trim(),
    desde: l.desde,
    concluida: l.concluida,
    repetido: l.desde.getTime() - l.leadDesde.getTime() > 60_000,
  }));
}

/** Leads do site que ainda ninguém chamou, um por lead (o pedido mais antigo), o mais antigo primeiro. */
export async function pedidosDoSiteEsperando(db: Db): Promise<PedidoSite[]> {
  const todos = await lerPedidos(db, and(ehDoSite, eq(crmTarefas.concluida, false)));
  const vistos = new Set<string>();
  return todos.filter((p) => !vistos.has(p.contatoId) && vistos.add(p.contatoId));
}

/** Pedidos do site feitos desde uma data (abertos ou não), para os avisos no grupo. */
export async function pedidosDoSiteDesde(db: Db, desde: Date): Promise<PedidoSite[]> {
  return lerPedidos(db, and(ehDoSite, gte(crmTarefas.inicio, desde)));
}

/** "Já chamei" ou contato registrado: fecha os pedidos do site abertos deste lead. Devolve quantos. */
export async function concluirPedidosDoSite(db: Pick<Db, "update">, contatoId: string, agora = new Date()): Promise<number> {
  const r = await db
    .update(crmTarefas)
    .set({ concluida: true, concluidaEm: agora })
    .where(and(eq(crmTarefas.contatoId, contatoId), ehDoSite, eq(crmTarefas.concluida, false)))
    .returning({ id: crmTarefas.id });
  return r.length;
}

const linkWa = (n: string | null) => (n ? `https://wa.me/${n.replace(/\D/g, "")}` : null);
const fone = (n: string | null) => (n ? whatsappLegivel(n.replace(/\D/g, "")) : "sem número");

/** Aviso no grupo assim que o pedido chega. */
export function textoLeadNovo(p: PedidoSite): string {
  return [
    `🔥 *LEAD DO SITE: chamar agora!*${p.repetido ? " (já era lead, pediu de novo)" : ""}`,
    "",
    `👤 *${p.nome ?? "Sem nome"}*`,
    `🏢 ${p.negocio}`,
    `📱 ${fone(p.whatsapp)}${linkWa(p.whatsapp) ? `\n👉 ${linkWa(p.whatsapp)}` : ""}`,
    p.interesse ? `🎯 ${p.interesse.charAt(0).toUpperCase()}${p.interesse.slice(1)}` : null,
    `⏱️ Pediu às ${hora(p.desde)}. Quanto antes chamar, maior a chance de fechar.`,
    "",
    `Ficha: ${ADMIN}/operacao?lead=${p.contatoId}`,
  ]
    .filter((l) => l !== null)
    .join("\n");
}

/** Lembrete quando ninguém chamou depois de MINUTOS_LEMBRETE_SITE. */
export function textoLembreteLead(p: PedidoSite, agora: Date): string {
  return [
    `⏰ *Ninguém chamou ainda:* ${p.nome ?? "lead do site"} (${p.negocio}) pediu contato pelo site ${haQuanto(p.desde, agora)}.`,
    linkWa(p.whatsapp) ? `👉 ${linkWa(p.whatsapp)}` : null,
    "",
    `Depois de chamar, clique em *Já chamei* na Operação (ou registre o contato) para o aviso sair: ${ADMIN}/operacao?lead=${p.contatoId}`,
  ]
    .filter((l) => l !== null)
    .join("\n");
}

/** Botão "Já chamei": fecha o pedido, anota na linha do tempo e conta como contato feito. */
export async function marcarPedidoChamado(db: Db, adminId: string | null, contatoId: string, agora = new Date()): Promise<void> {
  const { crmInteracoes } = await import("@/db/schema");
  const { registrarAuditoria } = await import("../auditoria");
  await db.transaction(async (tx) => {
    const n = await concluirPedidosDoSite(tx, contatoId, agora);
    if (!n) throw new Error("Este pedido já tinha sido atendido.");
    await tx.insert(crmInteracoes).values({ contatoId, usuarioId: adminId, tipo: "nota", conteudo: "Chamou no WhatsApp (pedido do site).", data: agora });
    // como registrar um contato: lead frio vira "Primeiro contato feito" e entra no quadro da Operação
    const [l] = await tx.select({ etapa: crmContatos.etapa }).from(crmContatos).where(eq(crmContatos.id, contatoId));
    const etapa = l?.etapa === "lead_frio" ? ("primeiro_contato" as const) : undefined;
    if (etapa) await tx.insert(crmInteracoes).values({ contatoId, usuarioId: adminId, tipo: "nota", conteudo: "Mudou para “Primeiro contato feito”.", data: new Date(agora.getTime() + 1) });
    await tx.update(crmContatos).set({ ultimoContatoEm: agora, atualizadoEm: agora, ...(etapa ? { etapa } : {}) }).where(eq(crmContatos.id, contatoId));
  });
  await registrarAuditoria(db, { adminId, acao: "site.lead.chamado", alvo: contatoId, sucesso: true });
  const { avisarTelaMudou } = await import("../ao-vivo");
  avisarTelaMudou();
}
