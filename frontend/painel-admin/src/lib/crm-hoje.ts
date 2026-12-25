import { and, asc, count, eq, gte, inArray, isNull, lte, ne, or } from "drizzle-orm";
import type { Db } from "@/db";
import { crmContatos, crmInteracoes, crmMetas, crmTarefas } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { criarContato, ehAtiva, ETAPAS_ATIVAS, lerConfigCrm, type Etapa } from "./crm";

/**
 * OPERAÇÃO, ETAPA 4 (25/11/2026): aba Hoje (fila do dia + meta), Follow-ups (grupos + ações em
 * lote) e Prospecção (importar planilha CSV avisando duplicados). Dias no horário de Brasília.
 */
const FUSO_MS = 3 * 3600_000;
/** Começo do dia (Brasília) com `deslocamento` dias. */
export function inicioDoDia(agora: Date, deslocamento = 0): Date {
  const local = new Date(agora.getTime() - FUSO_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + deslocamento) + FUSO_MS);
}

// ── Hoje ──
export async function filaDeHoje(db: Db, agora = new Date()) {
  const fimHoje = inicioDoDia(agora, 1);
  const [tarefas, semProximo, [feitos], config, [metaEquipe]] = await Promise.all([
    db
      .select({
        id: crmTarefas.id,
        tipo: crmTarefas.tipo,
        titulo: crmTarefas.titulo,
        inicio: crmTarefas.inicio,
        chave: crmTarefas.chave,
        contatoId: crmTarefas.contatoId,
        empresa: crmContatos.empresa,
        email: crmContatos.email,
        telefone: crmContatos.telefone,
        whatsapp: crmContatos.whatsapp,
        etapa: crmContatos.etapa,
      })
      .from(crmTarefas)
      .leftJoin(crmContatos, eq(crmContatos.id, crmTarefas.contatoId))
      .where(and(eq(crmTarefas.concluida, false), lte(crmTarefas.inicio, fimHoje)))
      .orderBy(asc(crmTarefas.inicio))
      .limit(200),
    db
      .select({ id: crmContatos.id, empresa: crmContatos.empresa, etapa: crmContatos.etapa, telefone: crmContatos.telefone, whatsapp: crmContatos.whatsapp })
      .from(crmContatos)
      .where(and(inArray(crmContatos.etapa, ETAPAS_ATIVAS), isNull(crmContatos.proximoFollowupEm)))
      .limit(100),
    db
      .select({ n: count() })
      .from(crmInteracoes)
      .where(and(ne(crmInteracoes.tipo, "nota"), gte(crmInteracoes.data, inicioDoDia(agora)))),
    lerConfigCrm(db),
    db
      .select({ alvo: crmMetas.alvo })
      .from(crmMetas)
      .where(and(isNull(crmMetas.pessoaId), eq(crmMetas.periodo, "dia"), eq(crmMetas.tipo, "contatos"))),
  ]);
  // tarefa de lead que já não está ativo (fechou/perdeu) não entra na fila
  const ativas = tarefas.filter((t) => !t.etapa || ehAtiva(t.etapa as Etapa));
  return {
    atrasadas: ativas.filter((t) => t.inicio < inicioDoDia(agora)),
    hoje: ativas.filter((t) => t.inicio >= inicioDoDia(agora)),
    semProximo,
    feitosHoje: Number(feitos?.n ?? 0),
    // a meta da equipe "contatos por dia" (aba Metas) vence a configuração antiga
    meta: metaEquipe?.alvo ?? config.metaDiaria,
  };
}

export async function concluirTarefa(db: Db, adminId: string | null, id: string) {
  const [t] = await db
    .update(crmTarefas)
    .set({ concluida: true, concluidaEm: new Date() })
    .where(eq(crmTarefas.id, id))
    .returning({ contatoId: crmTarefas.contatoId, chave: crmTarefas.chave });
  if (!t) throw new Error("Tarefa não encontrada.");
  // tarefa de cadência: o lead avança para o passo seguinte
  const { avancarPasso } = await import("./crm-cadencias");
  await avancarPasso(db, t.chave);
  await registrarAuditoria(db, { adminId, acao: "crm.tarefa.concluir", alvo: t.contatoId, depois: { tarefa: id }, sucesso: true });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}

/** Adia tarefas abertas e o próximo passo dos leads em N dias (mesmo horário). */
export async function adiarLeads(db: Db, adminId: string | null, ids: string[], dias: number) {
  if (!ids.length) throw new Error("Escolha pelo menos um lead.");
  if (!Number.isInteger(dias) || dias < 1 || dias > 60) throw new Error("Adiar de 1 a 60 dias.");
  const leads = await db.select().from(crmContatos).where(inArray(crmContatos.id, ids));
  const base = inicioDoDia(new Date(), dias);
  for (const l of leads) {
    // sem próximo passo ou vencido: vira "daqui a N dias, 9h"; com data futura: soma N dias
    const atual = l.proximoFollowupEm;
    const novo = atual && atual > new Date() ? new Date(atual.getTime() + dias * 86_400_000) : new Date(base.getTime() + 9 * 3600_000);
    await db
      .update(crmContatos)
      .set({ proximoFollowupEm: novo, proximoContato: new Date(novo.getTime() - FUSO_MS).toISOString().slice(0, 10), atualizadoEm: new Date() })
      .where(eq(crmContatos.id, l.id));
    await db
      .update(crmTarefas)
      .set({ inicio: novo })
      .where(and(eq(crmTarefas.contatoId, l.id), eq(crmTarefas.concluida, false)));
  }
  await registrarAuditoria(db, { adminId, acao: "crm.adiar", depois: { leads: ids.length, dias }, sucesso: true });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
  return leads.length;
}

export async function definirResponsavel(db: Db, adminId: string | null, ids: string[], responsavelId: string | null) {
  if (!ids.length) throw new Error("Escolha pelo menos um lead.");
  await db.update(crmContatos).set({ responsavelId, atualizadoEm: new Date() }).where(inArray(crmContatos.id, ids));
  await registrarAuditoria(db, { adminId, acao: "crm.responsavel", depois: { leads: ids.length, responsavelId }, sucesso: true });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}

// ── Follow-ups ──
export type GrupoFollowup = "atrasados" | "hoje" | "amanha" | "semana" | "depois" | "sem_proximo";
export const NOMES_GRUPO: Record<GrupoFollowup, string> = {
  atrasados: "Atrasados",
  hoje: "Hoje",
  amanha: "Amanhã",
  semana: "Esta semana",
  depois: "Mais para frente",
  sem_proximo: "Sem próximo passo",
};

export async function followupsAgrupados(db: Db, agora = new Date()) {
  const leads = await db
    .select()
    .from(crmContatos)
    .where(inArray(crmContatos.etapa, ETAPAS_ATIVAS))
    .orderBy(asc(crmContatos.proximoFollowupEm));
  const hoje = inicioDoDia(agora);
  const amanha = inicioDoDia(agora, 1);
  const depoisDeAmanha = inicioDoDia(agora, 2);
  const semana = inicioDoDia(agora, 7);
  const grupos: Record<GrupoFollowup, typeof leads> = { atrasados: [], hoje: [], amanha: [], semana: [], depois: [], sem_proximo: [] };
  for (const l of leads) {
    const p = l.proximoFollowupEm;
    if (!p) grupos.sem_proximo.push(l);
    else if (p < agora && p < hoje) grupos.atrasados.push(l);
    else if (p < amanha) (p < agora ? grupos.atrasados : grupos.hoje).push(l);
    else if (p < depoisDeAmanha) grupos.amanha.push(l);
    else if (p < semana) grupos.semana.push(l);
    else grupos.depois.push(l);
  }
  return grupos;
}

// ── Prospecção: importar CSV ──
/** Lê o CSV (separado por vírgula ou ponto e vírgula, primeira linha = nomes das colunas). */
export function lerCsv(texto: string): Record<string, string>[] {
  const linhas = texto.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (linhas.length < 2) return [];
  const sep = (linhas[0].match(/;/g)?.length ?? 0) > (linhas[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const partir = (l: string) => {
    const out: string[] = [];
    let atual = "";
    let aspas = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '"') {
        if (aspas && l[i + 1] === '"') {
          atual += '"';
          i++;
        } else aspas = !aspas;
      } else if (c === sep && !aspas) {
        out.push(atual);
        atual = "";
      } else atual += c;
    }
    out.push(atual);
    return out.map((x) => x.trim());
  };
  const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const cab = partir(linhas[0]).map(semAcento);
  return linhas.slice(1).map((l) => Object.fromEntries(partir(l).map((v, i) => [cab[i] ?? `col${i}`, v])));
}

const pegar = (l: Record<string, string>, ...nomes: string[]) => nomes.map((n) => l[n]).find((v) => v && v.trim()) ?? "";
const soDigitos = (s: string) => s.replace(/\D/g, "");

export type ResultadoImportacao = { criados: number; duplicados: string[]; erros: string[] };

/**
 * Importa leads de uma planilha. Colunas aceitas (com ou sem acento): empresa (obrigatória),
 * contato/responsavel, telefone, whatsapp, email, cidade, nicho/segmento, instagram, site, origem.
 * Duplicado = mesmo telefone, e-mail ou nome de empresa de um lead que já existe (não importa).
 */
export async function importarLeads(db: Db, adminId: string | null, texto: string, canalPadrao: string): Promise<ResultadoImportacao> {
  const linhas = lerCsv(texto);
  if (!linhas.length) throw new Error("A planilha está vazia ou sem a linha de títulos (empresa, telefone…).");
  if (linhas.length > 2000) throw new Error("Planilha grande demais (máx. 2.000 linhas por vez).");
  return cadastrarLinhas(db, adminId, linhas, canalPadrao, "crm.importar", 2);
}

/**
 * Cadastra várias linhas de lead de uma vez (planilha ou cadastro rápido da Mineração, etapa 8),
 * pulando quem já existe. `primeira` = número da 1ª linha nas mensagens de erro.
 */
export async function cadastrarLinhas(
  db: Db,
  adminId: string | null,
  linhas: Record<string, string>[],
  canalPadrao: string,
  acao: "crm.importar" | "crm.minerar" = "crm.importar",
  primeira = 1,
  /** Com quem os leads ficam (24/12/2026: quem traz com a IA já recebe os seus). Vazio = sem dono. */
  responsavelId?: string,
): Promise<ResultadoImportacao> {
  const existentes = await db.select({ empresa: crmContatos.empresa, telefone: crmContatos.telefone, whatsapp: crmContatos.whatsapp, email: crmContatos.email }).from(crmContatos);
  const fones = new Set(existentes.flatMap((e) => [e.telefone, e.whatsapp]).filter(Boolean).map((t) => soDigitos(t!).slice(-9)));
  const emails = new Set(existentes.map((e) => e.email?.toLowerCase()).filter(Boolean));
  const nomes = new Set(existentes.map((e) => e.empresa.trim().toLowerCase()));
  const r: ResultadoImportacao = { criados: 0, duplicados: [], erros: [] };
  for (const [i, l] of linhas.entries()) {
    const empresa = pegar(l, "empresa", "nome", "razao social", "estabelecimento");
    const telefone = pegar(l, "telefone", "fone", "celular");
    const whatsapp = pegar(l, "whatsapp", "zap");
    const email = pegar(l, "email", "e-mail");
    if (!empresa) {
      r.erros.push(`Linha ${i + primeira}: sem nome da empresa.`);
      continue;
    }
    const fone9 = soDigitos(whatsapp || telefone).slice(-9);
    if ((fone9.length >= 8 && fones.has(fone9)) || (email && emails.has(email.toLowerCase())) || nomes.has(empresa.trim().toLowerCase())) {
      r.duplicados.push(empresa);
      continue;
    }
    try {
      await criarContato(db, adminId, {
        empresa,
        responsavel: pegar(l, "contato", "responsavel", "pessoa"),
        telefone,
        whatsapp,
        email,
        cidade: pegar(l, "cidade", "municipio"),
        bairro: pegar(l, "bairro") || undefined,
        porque: pegar(l, "porque", "por que", "motivo") || undefined,
        nicho: pegar(l, "nicho", "segmento", "area"),
        instagram: pegar(l, "instagram"),
        site: pegar(l, "site", "website"),
        origem: pegar(l, "origem", "fonte"),
        // origem da própria linha (cadastro rápido) ou a escolhida para todas
        canalOrigem: pegar(l, "canal") || canalPadrao,
        etapa: "lead_frio",
        responsavelId,
      });
      r.criados++;
      if (fone9.length >= 8) fones.add(fone9);
      if (email) emails.add(email.toLowerCase());
      nomes.add(empresa.trim().toLowerCase());
    } catch (e) {
      r.erros.push(`Linha ${i + primeira} (${empresa}): ${e instanceof Error ? e.message.slice(0, 120) : "erro"}`);
    }
  }
  await registrarAuditoria(db, { adminId, acao, depois: { criados: r.criados, duplicados: r.duplicados.length, erros: r.erros.length }, sucesso: true });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
  return r;
}

/** Leads da prospecção fria (ainda no começo do funil). */
export function leadsDaProspeccao(db: Db) {
  return db
    .select()
    .from(crmContatos)
    .where(or(eq(crmContatos.etapa, "lead_frio"), eq(crmContatos.etapa, "primeiro_contato"), eq(crmContatos.etapa, "nao_respondeu")))
    .orderBy(asc(crmContatos.criadoEm))
    .limit(1000);
}

// ── "O que fazer hoje" no Dashboard (04/12/2026) ──
export const DIAS_PROPOSTA_PARADA = 7;
/** Proposta enviada sem contato nenhum há mais de 7 dias (último contato, ou a criação do lead). */
export const propostaParada = (c: { etapa: string; ultimoContatoEm: Date | null; criadoEm: Date }, agora = new Date()) =>
  c.etapa === "proposta" && (c.ultimoContatoEm ?? c.criadoEm).getTime() < agora.getTime() - DIAS_PROPOSTA_PARADA * 86_400_000;

/** Os três números da faixa: follow-ups atrasados, leads sem próximo passo e propostas paradas. */
export async function oQueFazerHoje(db: Db, agora = new Date()) {
  const g = await followupsAgrupados(db, agora);
  const propostas = await db
    .select({ etapa: crmContatos.etapa, ultimoContatoEm: crmContatos.ultimoContatoEm, criadoEm: crmContatos.criadoEm })
    .from(crmContatos)
    .where(eq(crmContatos.etapa, "proposta"));
  return { atrasados: g.atrasados.length, semProximo: g.sem_proximo.length, propostasParadas: propostas.filter((c) => propostaParada(c, agora)).length };
}
