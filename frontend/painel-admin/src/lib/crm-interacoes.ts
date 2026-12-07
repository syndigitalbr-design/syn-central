import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { admins, crmContatos, crmInteracoes, crmTarefas, RESULTADOS_INTERACAO, RESULTADOS_RESPOSTA, TIPOS_INTERACAO } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { type Etapa, ehAtiva, lerDataHora, NOMES_ETAPA } from "./crm";

/**
 * REGISTRAR CONTATO COM O LEAD (Operação, etapa 3 — 25/11/2026).
 * Cada ligação, WhatsApp, e-mail, DM ou reunião vira uma linha na linha do tempo do lead, com o
 * resultado. Regra de ouro: lead ativo nunca fica sem PRÓXIMO PASSO (data e hora obrigatórias).
 * Regras automáticas:
 *  - primeiro contato com um "Lead frio" → "Primeiro contato feito";
 *  - sem resposta (não atendeu, caixa postal, visualizou…) no começo do funil → "Não respondeu" (07/12/2026);
 *  - "respondeu"/"interessado" ainda no começo do funil → "Respondeu";
 *  - "agendou" → "Reunião marcada" e cria a reunião na agenda (no horário do próximo passo);
 *  - o próximo passo vira uma tarefa na agenda (aba Hoje/Agenda).
 */
export const NOMES_TIPO: Record<(typeof TIPOS_INTERACAO)[number], string> = {
  ligacao: "Ligação",
  whatsapp: "WhatsApp",
  email: "E-mail",
  dm_instagram: "DM no Instagram",
  msg_linkedin: "Mensagem no LinkedIn",
  visita: "Visita",
  reuniao: "Reunião",
  nota: "Anotação",
};
export const NOMES_RESULTADO: Record<(typeof RESULTADOS_INTERACAO)[number], string> = {
  sem_resposta: "Sem resposta",
  nao_atendeu: "Não atendeu",
  caixa_postal: "Caixa postal",
  respondeu: "Respondeu",
  interessado: "Interessado",
  nao_interessado: "Não tem interesse",
  agendou: "Agendou reunião",
  atendeu: "Atendeu (conversou)",
  falou_recepcao: "Falou com recepção/secretária",
  pediu_retorno: "Pediu para retornar depois",
  visualizou: "Visualizou e não respondeu",
  numero_invalido: "Número indisponível/errado",
};

/** Resultados que fazem sentido para cada jeito de contato (os botões da sessão e do registrar). */
export const RESULTADOS_POR_CANAL: Record<string, (typeof RESULTADOS_INTERACAO)[number][]> = {
  ligacao: ["nao_atendeu", "caixa_postal", "numero_invalido", "atendeu", "falou_recepcao", "pediu_retorno", "interessado", "agendou", "nao_interessado"],
  whatsapp: ["sem_resposta", "visualizou", "numero_invalido", "respondeu", "pediu_retorno", "interessado", "agendou", "nao_interessado"],
  dm_instagram: ["sem_resposta", "visualizou", "respondeu", "pediu_retorno", "interessado", "agendou", "nao_interessado"],
  msg_linkedin: ["sem_resposta", "visualizou", "respondeu", "pediu_retorno", "interessado", "agendou", "nao_interessado"],
  email: ["sem_resposta", "numero_invalido", "respondeu", "pediu_retorno", "interessado", "agendou", "nao_interessado"],
  visita: ["falou_recepcao", "atendeu", "pediu_retorno", "interessado", "agendou", "nao_interessado"],
};

const esquema = z.object({
  tipo: z.enum(TIPOS_INTERACAO, { message: "Escolha o que foi feito." }),
  direcao: z.enum(["enviada", "recebida"]).default("enviada"),
  resultado: z.enum(RESULTADOS_INTERACAO).optional().or(z.literal("").transform(() => undefined)),
  conteudo: z.string().trim().max(3000, "Texto grande demais (máx. 3 mil letras).").optional(),
  proximoPasso: z.string().trim().optional(),
  proximoTipo: z.enum(["followup", "ligacao", "reuniao", "tarefa"]).default("followup"),
});
export type DadosInteracao = z.input<typeof esquema>;

const COMECO: Etapa[] = ["lead_frio", "primeiro_contato", "nao_respondeu"];
/** A pessoa não deu retorno: o lead vai para "Não respondeu" (e não fica tudo em "contato feito"). */
const SEM_RETORNO = ["sem_resposta", "visualizou", "nao_atendeu", "caixa_postal"];

export async function registrarInteracao(db: Db, adminId: string | null, contatoId: string, dados: DadosInteracao, agora = new Date()) {
  const d = esquema.parse(dados);
  const [lead] = await db.select().from(crmContatos).where(eq(crmContatos.id, contatoId));
  if (!lead) throw new Error("Lead não encontrado.");

  // etapa nova pelas regras automáticas
  let etapa: Etapa = lead.etapa;
  // "não tem interesse" não perde o lead sozinho: mover para "Perdido" é decisão de quem atende
  if (d.resultado === "agendou") etapa = "reuniao";
  else if ((d.resultado === "respondeu" || d.resultado === "interessado" || d.resultado === "pediu_retorno") && COMECO.includes(etapa)) etapa = "respondeu";
  else if (d.resultado && SEM_RETORNO.includes(d.resultado) && COMECO.includes(etapa)) etapa = "nao_respondeu";
  else if (etapa === "lead_frio" && d.tipo !== "nota") etapa = "primeiro_contato";

  // próximo passo: obrigatório para lead ativo (anotação solta não precisa)
  const proximo = d.proximoPasso ? lerDataHora(d.proximoPasso) : null;
  if (proximo && Number.isNaN(proximo.getTime())) throw new Error("Data do próximo passo inválida.");
  if (!proximo && ehAtiva(etapa) && d.tipo !== "nota") {
    throw new Error("Marque o próximo passo (dia e hora). Lead ativo nunca fica sem próximo passo.");
  }

  await db.transaction(async (tx) => {
    await tx.insert(crmInteracoes).values({
      contatoId,
      usuarioId: adminId,
      tipo: d.tipo,
      direcao: d.direcao,
      resultado: d.resultado ?? null,
      conteudo: d.conteudo || null,
      data: agora,
    });
    if (etapa !== lead.etapa) {
      await tx.insert(crmInteracoes).values({ contatoId, usuarioId: adminId, tipo: "nota", conteudo: `Mudou para “${NOMES_ETAPA[etapa]}”.`, data: new Date(agora.getTime() + 1) });
    }
    await tx
      .update(crmContatos)
      .set({
        etapa,
        ...(d.tipo !== "nota" ? { ultimoContatoEm: agora } : {}),
        ...(proximo
          ? { proximoFollowupEm: proximo, proximoContato: new Date(proximo.getTime() - 3 * 3600_000).toISOString().slice(0, 10) }
          : {}),
        atualizadoEm: agora,
      })
      .where(eq(crmContatos.id, contatoId));
    // falou com o lead de verdade: o pedido do site dele deixa de ser urgente (site/pedidos.ts)
    if (d.tipo !== "nota") {
      const { concluirPedidosDoSite } = await import("./site/pedidos");
      await concluirPedidosDoSite(tx, contatoId, agora);
    }
    if (proximo) {
      const reuniao = d.resultado === "agendou";
      await tx.insert(crmTarefas).values({
        contatoId,
        tipo: reuniao ? "reuniao" : d.proximoTipo,
        titulo: `${reuniao ? "Reunião" : "Próximo passo"}: ${lead.empresa}`,
        inicio: proximo,
        fim: reuniao ? new Date(proximo.getTime() + 30 * 60_000) : null,
        usuarioId: adminId,
      });
    }
  });
  await registrarAuditoria(db, {
    adminId,
    acao: "crm.interacao",
    alvo: contatoId,
    depois: { tipo: d.tipo, resultado: d.resultado ?? null, etapa, proximo: proximo?.toISOString() ?? null },
    sucesso: true,
  });
  // regra automática (etapa 6): o lead respondeu → as cadências dele pausam
  if (d.resultado && (RESULTADOS_RESPOSTA as readonly string[]).includes(d.resultado)) {
    const { pausarCadenciasDoLead } = await import("./crm-cadencias");
    await pausarCadenciasDoLead(db, adminId, contatoId);
  }
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
  return { etapa };
}

/** Linha do tempo do lead: tudo o que foi feito, do mais novo para o mais antigo. */
export function linhaDoTempo(db: Db, contatoId: string, limite = 100) {
  return db
    .select({
      id: crmInteracoes.id,
      tipo: crmInteracoes.tipo,
      direcao: crmInteracoes.direcao,
      resultado: crmInteracoes.resultado,
      conteudo: crmInteracoes.conteudo,
      data: crmInteracoes.data,
      autor: admins.nome,
    })
    .from(crmInteracoes)
    .leftJoin(admins, eq(admins.id, crmInteracoes.usuarioId))
    .where(eq(crmInteracoes.contatoId, contatoId))
    .orderBy(desc(crmInteracoes.data))
    .limit(limite);
}
