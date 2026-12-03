import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  clinicaWhatsapp,
  contatos,
  conversas,
  mensagens,
  preferencias,
  respostasIa,
} from "@/db/schema";
import { montarClinica, type Dependencias } from "@/lib/orquestracao";
import { JaEmAndamento } from "@/lib/provisao";
import { dataParaDia, diaParaData, somarDias } from "@/lib/agenda-datas";
import { avisarTelaMudou } from "@/lib/ao-vivo";
import { registrarAuditoria } from "@/lib/auditoria";
import { PAUSA_HORAS } from "@/lib/pausa-humana";
import type { PeriodoCliente } from "./dados";
import { dashboardCliente } from "./dados";

/**
 * RECURSOS DO PAINEL DO CLIENTE (26/11/2026): suporte da SYN pelo WhatsApp, controle da conversa
 * (pausar a IA, devolver para a IA, marcar como resolvida), "seu retorno" e a planilha do relatório.
 * Tudo recebe o `clinicaId` da SESSÃO e confere que o contato é dessa clínica.
 */

// ── Suporte da SYN (número escolhido no admin) ──
const CHAVE_SUPORTE = "painel_cliente.suporte_whatsapp";

/** Número do WhatsApp de suporte da SYN (só dígitos, com DDI) ou null. */
export async function suporteSyn(db: Db): Promise<string | null> {
  const [l] = await db
    .select()
    .from(preferencias)
    .where(eq(preferencias.chave, CHAVE_SUPORTE));
  const v = (l?.valor ?? null) as { numero?: unknown } | null;
  return v && typeof v.numero === "string" && v.numero ? v.numero : null;
}

export async function salvarSuporteSyn(
  db: Db,
  adminId: string | null,
  numero: string,
) {
  let n = numero.replace(/\D/g, "");
  if (n && n.length <= 11) n = `55${n}`; // número brasileiro sem o 55
  if (n && (n.length < 12 || n.length > 13))
    throw new Error(
      "Número inválido. Use DDD + número, por exemplo (15) 99999-9999.",
    );
  if (!n)
    await db.delete(preferencias).where(eq(preferencias.chave, CHAVE_SUPORTE));
  else {
    await db
      .insert(preferencias)
      .values({
        chave: CHAVE_SUPORTE,
        valor: { numero: n },
        atualizadoPor: adminId,
      })
      .onConflictDoUpdate({
        target: preferencias.chave,
        set: {
          valor: { numero: n },
          atualizadoPor: adminId,
          atualizadoEm: new Date(),
        },
      });
  }
  await registrarAuditoria(db, {
    adminId,
    acao: "painel_cliente.suporte",
    alvo: n || "(sem número)",
    sucesso: true,
  });
}

/** Link do WhatsApp com a mensagem já escrita (null = sem número de suporte). */
export function linkWhatsapp(numero: string | null, texto: string) {
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

// ── Controle da conversa ──
async function contatoDaClinica(db: Db, clinicaId: string, contatoId: string) {
  const [c] = await db
    .select()
    .from(contatos)
    .where(and(eq(contatos.id, contatoId), eq(contatos.clinicaId, clinicaId)));
  if (!c) throw new Error("Conversa não encontrada.");
  return c;
}

async function conversaAberta(db: Db, clinicaId: string, contatoId: string) {
  const [cv] = await db
    .select()
    .from(conversas)
    .where(
      and(
        eq(conversas.clinicaId, clinicaId),
        eq(conversas.contatoId, contatoId),
        eq(conversas.status, "aberta"),
      ),
    );
  return cv ?? null;
}

/** Situação da conversa para os botões: aberta?, IA pausada até quando? */
export async function estadoConversa(
  db: Db,
  clinicaId: string,
  contatoId: string,
  agora = new Date(),
) {
  const c = await contatoDaClinica(db, clinicaId, contatoId);
  const cv = await conversaAberta(db, clinicaId, contatoId);
  const pausadaAte =
    cv?.iaPausadaAte && cv.iaPausadaAte > agora ? cv.iaPausadaAte : null;
  return {
    aberta: !!cv,
    pausadaAte,
    iaDoContato: c.iaLigada,
    telefone: c.telefone,
  };
}

/** "Vou atender eu": a IA para nesta conversa por 12 h (ou até devolver). */
export async function pausarIaCliente(
  db: Db,
  clinicaId: string,
  contatoId: string,
  quem: string,
  agora = new Date(),
) {
  await contatoDaClinica(db, clinicaId, contatoId);
  const cv = await conversaAberta(db, clinicaId, contatoId);
  if (!cv)
    throw new Error(
      "Esta conversa já terminou. A IA só atende quando o contato escrever de novo.",
    );
  await db
    .update(conversas)
    .set({ iaPausadaAte: new Date(agora.getTime() + PAUSA_HORAS * 3600_000) })
    .where(eq(conversas.id, cv.id));
  await registrarAuditoria(db, {
    adminId: null,
    acao: "painel_cliente.ia.pausar",
    alvo: clinicaId,
    depois: { contatoId, quem },
    sucesso: true,
  });
  avisarTelaMudou();
}

/** A IA volta a atender esta conversa. */
export async function devolverParaIa(
  db: Db,
  clinicaId: string,
  contatoId: string,
  quem: string,
) {
  await contatoDaClinica(db, clinicaId, contatoId);
  const cv = await conversaAberta(db, clinicaId, contatoId);
  if (cv)
    await db
      .update(conversas)
      .set({ iaPausadaAte: null, iaPausaCodigo: null })
      .where(eq(conversas.id, cv.id));
  await registrarAuditoria(db, {
    adminId: null,
    acao: "painel_cliente.ia.voltar",
    alvo: clinicaId,
    depois: { contatoId, quem },
    sucesso: true,
  });
  avisarTelaMudou();
}

/** Marca a conversa como resolvida (a próxima mensagem do contato abre uma conversa nova). */
export async function resolverConversa(
  db: Db,
  clinicaId: string,
  contatoId: string,
  quem: string,
  agora = new Date(),
) {
  await contatoDaClinica(db, clinicaId, contatoId);
  const cv = await conversaAberta(db, clinicaId, contatoId);
  if (!cv) return;
  await db
    .update(conversas)
    .set({
      status: "encerrada",
      encerradaEm: agora,
      iaPausadaAte: null,
      iaPausaCodigo: null,
    })
    .where(eq(conversas.id, cv.id));
  await registrarAuditoria(db, {
    adminId: null,
    acao: "painel_cliente.conversa.resolver",
    alvo: clinicaId,
    depois: { contatoId, quem },
    sucesso: true,
  });
  avisarTelaMudou();
}

// ── Seu retorno (Início) ──
/** Minutos que uma pessoa levaria, em média, para ler e responder uma mensagem (estimativa). */
export const MINUTOS_POR_RESPOSTA = 3;

/** Este mês: respostas da IA, horas economizadas (estimativa) e atendimentos resolvidos sem ninguém da equipe. */
export async function retornoDoMes(
  db: Db,
  clinicaId: string,
  agora = new Date(),
) {
  const hoje = dataParaDia(agora);
  const ini = diaParaData(`${hoje.slice(0, 8)}01`)!;
  const fim = diaParaData(somarDias(hoje, 1))!;
  const [[{ respostasIaN }], [{ semHumano }], [{ comIa }]] = await Promise.all([
    db
      .select({ respostasIaN: count() })
      .from(mensagens)
      .where(
        and(
          eq(mensagens.clinicaId, clinicaId),
          eq(mensagens.origem, "ia"),
          gte(mensagens.criadaEm, ini),
          lt(mensagens.criadaEm, fim),
        ),
      ),
    // conversas do mês em que a IA respondeu e ninguém da equipe precisou entrar
    db
      .select({ semHumano: count() })
      .from(conversas)
      .where(
        and(
          eq(conversas.clinicaId, clinicaId),
          gte(conversas.iniciadaEm, ini),
          lt(conversas.iniciadaEm, fim),
          eq(conversas.transferida, false),
          sql`exists (select 1 from mensagens m where m.conversa_id = "conversas"."id" and m.origem = 'ia')`,
          sql`not exists (select 1 from mensagens m where m.conversa_id = "conversas"."id" and m.origem = 'humano')`,
        ),
      ),
    db
      .select({ comIa: count() })
      .from(respostasIa)
      .where(
        and(
          eq(respostasIa.clinicaId, clinicaId),
          inArray(respostasIa.status, ["respondida", "agrupada"]),
          gte(respostasIa.criadoEm, ini),
          lt(respostasIa.criadoEm, fim),
        ),
      ),
  ]);
  const minutos = Number(comIa) * MINUTOS_POR_RESPOSTA;
  return {
    respostasIa: Number(respostasIaN),
    semHumano: Number(semHumano),
    horasEconomizadas: Math.round((minutos / 60) * 10) / 10,
    mes: hoje.slice(0, 7),
  };
}

/** Conta nova (menos de 14 dias de mensagens): esconde comparações que ainda não fazem sentido. */
export async function contaNova(db: Db, clinicaId: string, agora = new Date()) {
  const [p] = await db
    .select({ primeira: sql<Date | null>`min(${mensagens.criadaEm})` })
    .from(mensagens)
    .where(eq(mensagens.clinicaId, clinicaId));
  const primeira = p?.primeira ? new Date(p.primeira) : null;
  return !primeira || agora.getTime() - primeira.getTime() < 14 * 86_400_000;
}

// ── Planilha do relatório ──
const celula = (v: string | number) => {
  const s = String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV (separado por ";", abre direto no Excel em português) com um dia por linha. */
export async function planilhaRelatorio(
  db: Db,
  clinicaId: string,
  p: PeriodoCliente,
) {
  const r = await dashboardCliente(db, clinicaId, p);
  const linhas = [
    ["Dia", "Mensagens recebidas", "Respostas da IA"],
    ...r.dias.map((d) => [
      `${d.dia.slice(8)}/${d.dia.slice(5, 7)}/${d.dia.slice(0, 4)}`,
      d.recebidas,
      d.ia,
    ]),
  ];
  linhas.push([
    "Total",
    r.metricas.recebidas,
    r.dias.reduce((t, d) => t + d.ia, 0),
  ]);
  linhas.push(["Contatos novos", r.contatosNovos, ""]);
  linhas.push(["Passadas para a equipe", r.metricas.transferencias, ""]);
  return "﻿" + linhas.map((l) => l.map(celula).join(";")).join("\r\n") + "\r\n";
}

// ── WhatsApp do cliente: preparar a instância e a tela de boas-vindas ──
/**
 * Garante que o cliente tem a instância dele na Evolution (syn-<slug>, com o webhook do motor e a
 * pasta no n8n), do mesmo jeito que o admin monta ao criar o cliente. Rodar de novo não duplica nada.
 */
export async function prepararWhatsappCliente(
  db: Db,
  clinicaId: string,
  deps?: Dependencias,
): Promise<"pronto" | "preparando" | { erro: string }> {
  const instancia = async () =>
    (
      await db
        .select({ i: clinicaWhatsapp.instancia })
        .from(clinicaWhatsapp)
        .where(eq(clinicaWhatsapp.clinicaId, clinicaId))
    )[0]?.i;
  if (await instancia()) return "pronto";
  try {
    const r = await montarClinica(db, null, clinicaId, "criar", {
      deps,
      recomecar: true,
    });
    if (await instancia()) return "pronto";
    return { erro: r.erro ?? "Não deu para preparar o WhatsApp agora." };
  } catch (e) {
    if (e instanceof JaEmAndamento) return "preparando";
    return {
      erro:
        e instanceof Error
          ? e.message
          : "Não deu para preparar o WhatsApp agora.",
    };
  }
}

type SituacaoWhatsapp =
  | {
      whatsapp: string | null;
      numero: string | null;
      jaUsou?: boolean;
      conexao?: string | null;
    }
  | null
  | undefined;

/**
 * Nunca conectou um WhatsApp: não está conectado, não tem número guardado e não tem nenhuma
 * conversa gravada (desconectar apaga o número, mas as conversas continuam do cliente: não trava).
 */
export function semWhatsappConfigurado(cfg: SituacaoWhatsapp) {
  return cfg?.whatsapp !== "conectado" && !cfg?.numero && !cfg?.jaUsou;
}

/** Boas-vindas com o QR: só para quem NUNCA conectou um WhatsApp (sem número guardado) e não pulou. */
export function mostrarBoasVindas(
  cfg: SituacaoWhatsapp,
  pulou: boolean,
  admin = false,
) {
  // API oficial (03/12/2026): não tem QR; o número é preparado pela SYN e o código é digitado na tela WhatsApp
  if (admin || pulou || cfg?.conexao === "meta") return false;
  return semWhatsappConfigurado(cfg);
}

/**
 * Trava das telas com dados (28/11/2026, pedido do Matheus): quem pulou o QR e nunca conectou um
 * WhatsApp não vê conversas, números, CRM nem relatórios (só Configurações e a tela do WhatsApp).
 * O administrador do painel vê tudo.
 */
export function travadoSemWhatsapp(cfg: SituacaoWhatsapp, admin = false) {
  return !admin && semWhatsappConfigurado(cfg);
}
