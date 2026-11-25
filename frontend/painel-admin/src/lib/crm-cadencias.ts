import { and, asc, eq, inArray, like, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { crmCadencias, crmContatos, crmLeadCadencias, crmTarefas, crmTemplates, TIPOS_INTERACAO, type PassoCadencia } from "@/db/schema";
import { diaParaData, dataParaDia, somarDias } from "./agenda-datas";
import { registrarAuditoria } from "./auditoria";
import { NOMES_TIPO } from "./crm-interacoes";

/**
 * OPERAÇÃO, ETAPA 6 (25/11/2026): CADÊNCIAS + MODELOS DE MENSAGEM.
 * Cadência = sequência de contatos (dia 0 DM, dia 2 WhatsApp, dia 4 ligação…). Ao colocar um lead
 * numa cadência, cada passo vira uma tarefa na Agenda (às 9h do dia), com a chave
 * "cadencia:<id do vínculo>:<n>" para não duplicar. Concluir a tarefa avança o passo.
 * Quando o lead responde (resultado respondeu/interessado/agendou), a cadência PAUSA sozinha e as
 * tarefas futuras dela somem. NADA é enviado sozinho: os botões só abrem o app com o texto pronto.
 */
export type Canal = (typeof TIPOS_INTERACAO)[number];
export const CANAIS_CADENCIA = TIPOS_INTERACAO.filter((c) => c !== "nota");
const HORA_PASSO = 9;

// ── modelos de mensagem ──
export type DadosLeadModelo = { empresa: string; responsavel?: string | null; nicho?: string | null; cidade?: string | null };

/** Troca {{nome}}, {{empresa}}, {{segmento}} e {{cidade}} pelos dados do lead. */
export function preencherModelo(texto: string, lead: DadosLeadModelo) {
  const primeiroNome = lead.responsavel?.trim().split(/\s+/)[0];
  const valores: Record<string, string> = {
    nome: primeiroNome || lead.empresa,
    empresa: lead.empresa,
    segmento: lead.nicho?.trim() || "empresas",
    cidade: lead.cidade?.trim() || "",
  };
  return texto.replace(/\{\{\s*(\w+)\s*\}\}/g, (todo, v: string) => valores[v.toLowerCase()] ?? todo);
}

export function listarModelos(db: Db) {
  return db.select().from(crmTemplates).orderBy(asc(crmTemplates.canal), asc(crmTemplates.nome));
}

export async function salvarModelo(db: Db, adminId: string | null, d: { id?: string | null; canal: string; nome: string; texto: string }) {
  if (!(CANAIS_CADENCIA as readonly string[]).includes(d.canal)) throw new Error("Canal inválido.");
  const nome = d.nome.trim();
  const texto = d.texto.trim();
  if (!nome) throw new Error("Dê um nome ao modelo.");
  if (!texto) throw new Error("Escreva o texto do modelo.");
  if (nome.length > 80 || texto.length > 2000) throw new Error("Nome até 80 letras e texto até 2.000.");
  const valores = { canal: d.canal as Canal, nome, texto };
  if (d.id) {
    const [m] = await db.update(crmTemplates).set(valores).where(eq(crmTemplates.id, d.id)).returning({ id: crmTemplates.id });
    if (!m) throw new Error("Esse modelo não existe mais.");
  } else await db.insert(crmTemplates).values(valores);
  await registrarAuditoria(db, { adminId, acao: d.id ? "crm.modelo.editar" : "crm.modelo.criar", alvo: nome, sucesso: true });
}

export async function excluirModelo(db: Db, adminId: string | null, id: string) {
  const [m] = await db.delete(crmTemplates).where(eq(crmTemplates.id, id)).returning({ nome: crmTemplates.nome });
  if (!m) throw new Error("Esse modelo não existe mais.");
  await registrarAuditoria(db, { adminId, acao: "crm.modelo.excluir", alvo: m.nome, sucesso: true });
}

// ── cadências ──
export function lerPassos(texto: string): PassoCadencia[] {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw new Error("Passos inválidos.");
  }
  if (!Array.isArray(bruto) || !bruto.length) throw new Error("A cadência precisa de pelo menos um passo.");
  if (bruto.length > 20) throw new Error("No máximo 20 passos.");
  const passos = bruto.map((p, i) => {
    const dia = Number(p?.dia);
    const canal = String(p?.canal ?? "");
    const texto = String(p?.texto ?? "").trim();
    if (!Number.isInteger(dia) || dia < 0 || dia > 90) throw new Error(`Passo ${i + 1}: o dia vai de 0 a 90.`);
    if (!(CANAIS_CADENCIA as readonly string[]).includes(canal)) throw new Error(`Passo ${i + 1}: escolha o canal.`);
    if (texto.length > 300) throw new Error(`Passo ${i + 1}: descrição longa demais (máx. 300 letras).`);
    return { dia, canal: canal as Canal, texto: texto || NOMES_TIPO[canal as Canal] };
  });
  return passos.sort((a, b) => a.dia - b.dia);
}

export async function listarCadencias(db: Db) {
  const [cadencias, uso] = await Promise.all([
    db.select().from(crmCadencias).orderBy(asc(crmCadencias.nome)),
    db
      .select({ cadenciaId: crmLeadCadencias.cadenciaId, n: sql<number>`count(*)::int` })
      .from(crmLeadCadencias)
      .where(eq(crmLeadCadencias.pausada, false))
      .groupBy(crmLeadCadencias.cadenciaId),
  ]);
  const ativos = new Map(uso.map((u) => [u.cadenciaId, Number(u.n)]));
  return cadencias.map((c) => ({ ...c, leadsAtivos: ativos.get(c.id) ?? 0 }));
}

export async function salvarCadencia(db: Db, adminId: string | null, d: { id?: string | null; nome: string; passos: PassoCadencia[]; ativa: boolean }) {
  const nome = d.nome.trim();
  if (!nome) throw new Error("Dê um nome à cadência.");
  if (nome.length > 80) throw new Error("Nome até 80 letras.");
  const [mesmo] = await db.select({ id: crmCadencias.id }).from(crmCadencias).where(eq(crmCadencias.nome, nome));
  if (mesmo && mesmo.id !== d.id) throw new Error("Já existe uma cadência com esse nome.");
  if (d.id) {
    const [c] = await db.update(crmCadencias).set({ nome, passos: d.passos, ativa: d.ativa }).where(eq(crmCadencias.id, d.id)).returning({ id: crmCadencias.id });
    if (!c) throw new Error("Essa cadência não existe mais.");
  } else await db.insert(crmCadencias).values({ nome, passos: d.passos, ativa: d.ativa });
  await registrarAuditoria(db, { adminId, acao: d.id ? "crm.cadencia.editar" : "crm.cadencia.criar", alvo: nome, sucesso: true });
}

export async function excluirCadencia(db: Db, adminId: string | null, id: string) {
  const vinculos = await db.select({ id: crmLeadCadencias.id }).from(crmLeadCadencias).where(eq(crmLeadCadencias.cadenciaId, id));
  await apagarTarefasPendentes(db, vinculos.map((v) => v.id));
  const [c] = await db.delete(crmCadencias).where(eq(crmCadencias.id, id)).returning({ nome: crmCadencias.nome });
  if (!c) throw new Error("Essa cadência não existe mais.");
  await registrarAuditoria(db, { adminId, acao: "crm.cadencia.excluir", alvo: c.nome, sucesso: true });
}

/** Chave da tarefa de um passo. */
const chavePasso = (vinculoId: string, n: number) => `cadencia:${vinculoId}:${n}`;

/**
 * Coloca leads numa cadência (começa hoje). Lead que já está nela fica como está. Cria uma tarefa
 * por passo (às 9h, horário de Brasília); passo de hoje que já passou das 9h fica para agora.
 * Devolve quantos entraram.
 */
export async function colocarNaCadencia(db: Db, adminId: string | null, contatoIds: string[], cadenciaId: string, agora = new Date()) {
  if (!contatoIds.length) throw new Error("Escolha pelo menos um lead.");
  const [cad] = await db.select().from(crmCadencias).where(eq(crmCadencias.id, cadenciaId));
  if (!cad) throw new Error("Essa cadência não existe mais.");
  if (!cad.ativa) throw new Error("Essa cadência está desligada. Ligue-a em Cadências.");
  const leads = await db.select().from(crmContatos).where(inArray(crmContatos.id, contatoIds));
  const hoje = dataParaDia(agora);
  let n = 0;
  for (const lead of leads) {
    const [v] = await db
      .insert(crmLeadCadencias)
      .values({ contatoId: lead.id, cadenciaId, iniciadaEm: agora })
      .onConflictDoNothing()
      .returning({ id: crmLeadCadencias.id });
    if (!v) continue;
    n++;
    const tarefas = cad.passos.map((p, i) => {
      const quando = new Date(diaParaData(somarDias(hoje, p.dia))!.getTime() + HORA_PASSO * 3600_000);
      return {
        contatoId: lead.id,
        tipo: p.canal === "ligacao" ? ("ligacao" as const) : p.canal === "reuniao" ? ("reuniao" as const) : ("followup" as const),
        titulo: `${NOMES_TIPO[p.canal]}: ${lead.empresa} (${cad.nome}, passo ${i + 1}/${cad.passos.length})`,
        inicio: quando < agora ? agora : quando,
        usuarioId: adminId,
        chave: chavePasso(v.id, i),
      };
    });
    if (tarefas.length) await db.insert(crmTarefas).values(tarefas).onConflictDoNothing();
    const primeiro = tarefas[0]?.inicio;
    if (primeiro && (!lead.proximoFollowupEm || lead.proximoFollowupEm > primeiro)) {
      await db.update(crmContatos).set({ proximoFollowupEm: primeiro, proximoContato: dataParaDia(primeiro), atualizadoEm: agora }).where(eq(crmContatos.id, lead.id));
    }
  }
  await registrarAuditoria(db, { adminId, acao: "crm.cadencia.colocar", alvo: cad.nome, depois: { leads: n }, sucesso: true });
  return n;
}

async function apagarTarefasPendentes(db: Db, vinculoIds: string[]) {
  for (const id of vinculoIds) {
    await db.delete(crmTarefas).where(and(like(crmTarefas.chave, `cadencia:${id}:%`), eq(crmTarefas.concluida, false)));
  }
}

/** Pausa (para de gerar contato): apaga as tarefas ainda não feitas dessa cadência. */
export async function pausarVinculo(db: Db, adminId: string | null, vinculoId: string, motivo = "manual") {
  const [v] = await db.update(crmLeadCadencias).set({ pausada: true }).where(eq(crmLeadCadencias.id, vinculoId)).returning();
  if (!v) throw new Error("Esse lead não está mais nessa cadência.");
  await apagarTarefasPendentes(db, [vinculoId]);
  await registrarAuditoria(db, { adminId, acao: "crm.cadencia.pausar", alvo: v.contatoId, depois: { motivo }, sucesso: true });
}

/** Tira o lead da cadência (apaga o vínculo e as tarefas não feitas). */
export async function tirarDaCadencia(db: Db, adminId: string | null, vinculoId: string) {
  await apagarTarefasPendentes(db, [vinculoId]);
  const [v] = await db.delete(crmLeadCadencias).where(eq(crmLeadCadencias.id, vinculoId)).returning();
  if (!v) throw new Error("Esse lead não está mais nessa cadência.");
  await registrarAuditoria(db, { adminId, acao: "crm.cadencia.tirar", alvo: v.contatoId, sucesso: true });
}

/** Regra automática: o lead respondeu → pausa todas as cadências dele. */
export async function pausarCadenciasDoLead(db: Db, adminId: string | null, contatoId: string) {
  const vs = await db
    .select({ id: crmLeadCadencias.id })
    .from(crmLeadCadencias)
    .where(and(eq(crmLeadCadencias.contatoId, contatoId), eq(crmLeadCadencias.pausada, false)));
  for (const v of vs) await pausarVinculo(db, adminId, v.id, "o lead respondeu");
  return vs.length;
}

/** Concluiu a tarefa de um passo → o vínculo avança para o passo seguinte. */
export async function avancarPasso(db: Db, chave: string | null) {
  const m = chave && /^cadencia:([0-9a-f-]{36}):(\d+)$/i.exec(chave);
  if (!m) return;
  await db
    .update(crmLeadCadencias)
    .set({ passoAtual: sql`greatest(${crmLeadCadencias.passoAtual}, ${Number(m[2]) + 1})` })
    .where(eq(crmLeadCadencias.id, m[1]));
}

/** Leads em cadência (para a aba Cadências). */
export async function leadsEmCadencia(db: Db) {
  const linhas = await db
    .select({
      id: crmLeadCadencias.id,
      contatoId: crmLeadCadencias.contatoId,
      empresa: crmContatos.empresa,
      cadencia: crmCadencias.nome,
      total: sql<number>`jsonb_array_length(${crmCadencias.passos})::int`,
      passoAtual: crmLeadCadencias.passoAtual,
      pausada: crmLeadCadencias.pausada,
      iniciadaEm: crmLeadCadencias.iniciadaEm,
    })
    .from(crmLeadCadencias)
    .innerJoin(crmContatos, eq(crmContatos.id, crmLeadCadencias.contatoId))
    .innerJoin(crmCadencias, eq(crmCadencias.id, crmLeadCadencias.cadenciaId))
    .orderBy(asc(crmLeadCadencias.pausada), asc(crmContatos.empresa))
    .limit(1000);
  return linhas.map((l) => ({ ...l, total: Number(l.total), terminou: l.passoAtual >= Number(l.total) }));
}

/**
 * Texto pronto de cada tarefa de cadência (para o botão WhatsApp/e-mail já abrir com a mensagem):
 * se existe um modelo do mesmo canal, usa o primeiro; senão, a descrição do passo.
 */
export async function textosDasTarefas(db: Db, chaves: (string | null)[]) {
  const ids = [...new Set(chaves.map((c) => c && /^cadencia:([0-9a-f-]{36}):\d+$/i.exec(c)?.[1]).filter((x): x is string => !!x))];
  const saida = new Map<string, { canal: Canal; texto: string }>();
  if (!ids.length) return saida;
  const [vinculos, modelos] = await Promise.all([
    db
      .select({ id: crmLeadCadencias.id, passos: crmCadencias.passos, empresa: crmContatos.empresa, responsavel: crmContatos.responsavel, nicho: crmContatos.nicho, cidade: crmContatos.cidade })
      .from(crmLeadCadencias)
      .innerJoin(crmCadencias, eq(crmCadencias.id, crmLeadCadencias.cadenciaId))
      .innerJoin(crmContatos, eq(crmContatos.id, crmLeadCadencias.contatoId))
      .where(inArray(crmLeadCadencias.id, ids)),
    listarModelos(db),
  ]);
  const porId = new Map(vinculos.map((v) => [v.id, v]));
  for (const c of chaves) {
    const m = c && /^cadencia:([0-9a-f-]{36}):(\d+)$/i.exec(c);
    const v = m && porId.get(m[1]);
    const passo = v && v.passos[Number(m[2])];
    if (!c || !v || !passo) continue;
    const modelo = modelos.find((x) => x.canal === passo.canal);
    saida.set(c, { canal: passo.canal, texto: preencherModelo(modelo?.texto ?? passo.texto, v) });
  }
  return saida;
}
