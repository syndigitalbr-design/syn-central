import { and, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { lerReais } from "./dinheiro";
import type { Db } from "@/db";
import { admins, CANAIS_CRM, clinicas, crmContatos, crmInteracoes, ETAPAS_CRM, preferencias, TEMPERATURAS_CRM } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { criarClinica } from "./clinicas";

export const NOMES_ETAPA: Record<(typeof ETAPAS_CRM)[number], string> = {
  lead_frio: "Lead frio",
  primeiro_contato: "Primeiro contato feito",
  nao_respondeu: "Não respondeu",
  respondeu: "Respondeu",
  conversando: "Conversando",
  reuniao: "Reunião marcada",
  proposta: "Proposta enviada",
  negociacao: "Negociação",
  fechado: "Fechado",
  perdido: "Perdido",
};
export type Etapa = (typeof ETAPAS_CRM)[number];
export type Canal = (typeof CANAIS_CRM)[number];
export type Temperatura = (typeof TEMPERATURAS_CRM)[number];

export const NOMES_CANAL: Record<Canal, string> = {
  instagram: "Instagram",
  linkedin: "LinkedIn",
  whatsapp: "WhatsApp",
  google: "Google",
  marketing: "Marketing",
  cold_call: "Cold call",
  cold_email: "Cold e-mail",
  indicacao: "Indicação",
  outro: "Outro",
};
export const NOMES_TEMPERATURA: Record<Temperatura, string> = { frio: "Frio", morno: "Morno", quente: "Quente" };

/** Etapas em que o lead ainda está "em jogo" (precisa de próximo passo). */
export const ETAPAS_ATIVAS = ETAPAS_CRM.filter((e) => e !== "fechado" && e !== "perdido");
export const ehAtiva = (e: Etapa) => e !== "fechado" && e !== "perdido";

// ── Configurações da prospecção (preferencias) ─────────────────────────
export type ConfigCrm = { atrasoDias: number; metaDiaria: number };
export const CONFIG_PADRAO: ConfigCrm = { atrasoDias: 3, metaDiaria: 30 };

export async function lerConfigCrm(db: Db): Promise<ConfigCrm> {
  const linhas = await db.select().from(preferencias).where(inArray(preferencias.chave, ["crm.atraso_dias", "crm.meta_diaria"]));
  const valor = (k: string, padrao: number) => {
    const v = Number(linhas.find((l) => l.chave === k)?.valor);
    return Number.isFinite(v) && v > 0 ? v : padrao;
  };
  return { atrasoDias: valor("crm.atraso_dias", CONFIG_PADRAO.atrasoDias), metaDiaria: valor("crm.meta_diaria", CONFIG_PADRAO.metaDiaria) };
}

/**
 * Atrasado = lead ativo com o follow-up vencido, OU sem contato há mais de `atrasoDias`
 * (sem nenhum contato ainda, conta desde quando foi criado).
 */
export function estaAtrasado(
  l: { etapa: Etapa; proximoFollowupEm: Date | null; ultimoContatoEm: Date | null; criadoEm: Date },
  agora: Date,
  atrasoDias: number,
): boolean {
  if (!ehAtiva(l.etapa)) return false;
  if (l.proximoFollowupEm && l.proximoFollowupEm < agora) return true;
  const base = l.ultimoContatoEm ?? l.criadoEm;
  return agora.getTime() - base.getTime() > atrasoDias * 86_400_000;
}

/** Dias inteiros desde o último contato (ou desde a criação). */
export const diasSemContato = (l: { ultimoContatoEm: Date | null; criadoEm: Date }, agora: Date) =>
  Math.floor((agora.getTime() - (l.ultimoContatoEm ?? l.criadoEm).getTime()) / 86_400_000);

const opcional = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((v) => v || null);

const reaisParaCentavos = z
  .string()
  .trim()
  .optional()
  .transform((v) => lerReais(v) ?? 0)
  .pipe(z.number({ message: "Valor inválido (ex.: 497,00)." }).min(0).max(1_000_000))
  .transform((v) => Math.round(v * 100));

export const esquemaContato = z.object({
  empresa: z.string().trim().min(2, "Digite o nome da empresa").max(120),
  responsavel: opcional,
  telefone: opcional,
  email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .refine((v) => !v || /^\S+@\S+\.\S+$/.test(v), "E-mail inválido.")
    .transform((v) => v || null),
  nicho: opcional,
  cidade: opcional,
  // prospecção com IA (03/12/2026): sem o campo no formulário, não mexe no que já está gravado
  bairro: z.string().trim().max(120).optional().transform((v) => (v === undefined ? undefined : v || null)),
  porque: z.string().trim().max(500).optional().transform((v) => (v === undefined ? undefined : v || null)),
  origem: opcional,
  cargo: opcional,
  instagram: opcional,
  linkedinUrl: opcional,
  whatsapp: opcional,
  site: opcional,
  canalOrigem: z
    .string()
    .optional()
    .transform((v) => ((CANAIS_CRM as readonly string[]).includes(v ?? "") ? (v as Canal) : null)),
  temperatura: z.enum(TEMPERATURAS_CRM).default("frio"),
  tags: z
    .string()
    .optional()
    .transform((v) => [...new Set((v ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 20)),
  responsavelId: z
    .string()
    .optional()
    .transform((v) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : null)),
  /** "2026-11-20T14:30" (do campo data e hora); vazio = sem follow-up. */
  proximoFollowup: z
    .string()
    .optional()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v), "Data do próximo follow-up inválida.")
    .transform((v) => v || null),
  motivoPerda: opcional,
  etapa: z.enum(ETAPAS_CRM).default("lead_frio"),
  valorMensal: reaisParaCentavos,
  proximoContato: z
    .string()
    .optional()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.")
    .transform((v) => v || null),
  observacoes: z
    .string()
    .trim()
    .max(5000)
    .optional()
    .transform((v) => v || null),
});
export type DadosContato = z.input<typeof esquemaContato>;

/** "2026-11-20T14:30" ou "2026-11-20" (09:00) no horário de Brasília → Date. */
export function lerDataHora(v: string): Date {
  const [dia, hora = "09:00"] = v.split("T");
  return new Date(`${dia}T${hora}:00-03:00`);
}

const paraBanco = (d: z.output<typeof esquemaContato>) => {
  const { valorMensal, proximoFollowup, proximoContato, ...resto } = d;
  // o campo antigo (só data) ainda vale; o novo (data e hora) vence
  const quando = proximoFollowup ?? proximoContato;
  const followup = quando ? lerDataHora(quando) : null;
  return {
    ...resto,
    valorMensalCentavos: valorMensal,
    proximoFollowupEm: followup,
    // mantido em dia para dar para desfazer a migration 0014 sem perder a data
    proximoContato: followup ? new Date(followup.getTime() - 3 * 3600_000).toISOString().slice(0, 10) : null,
  };
};

export async function criarContato(db: Db, adminId: string | null, dados: DadosContato): Promise<string> {
  const d = paraBanco(esquemaContato.parse(dados));
  const [c] = await db.insert(crmContatos).values({ ...d, criadoPor: adminId }).returning({ id: crmContatos.id });
  await registrarAuditoria(db, { adminId, acao: "crm.criar", alvo: c.id, depois: { empresa: d.empresa, etapa: d.etapa }, sucesso: true });
  return c.id;
}

export async function atualizarContato(db: Db, adminId: string | null, id: string, dados: DadosContato) {
  const d = paraBanco(esquemaContato.parse(dados));
  const [antes] = await db.select().from(crmContatos).where(eq(crmContatos.id, id));
  if (!antes) throw new Error("Contato não encontrado.");
  await db.update(crmContatos).set({ ...d, atualizadoEm: new Date() }).where(eq(crmContatos.id, id));
  await registrarAuditoria(db, {
    adminId, acao: "crm.atualizar", alvo: id,
    antes: { empresa: antes.empresa, etapa: antes.etapa }, depois: { empresa: d.empresa, etapa: d.etapa }, sucesso: true,
  });
}

export async function moverEtapa(db: Db, adminId: string | null, id: string, etapa: Etapa) {
  if (!ETAPAS_CRM.includes(etapa)) throw new Error("Etapa inválida.");
  const [antes] = await db
    .update(crmContatos)
    .set({ etapa, atualizadoEm: new Date() })
    .where(eq(crmContatos.id, id))
    .returning({ empresa: crmContatos.empresa });
  if (!antes) throw new Error("Contato não encontrado.");
  await db.insert(crmInteracoes).values({ contatoId: id, usuarioId: adminId, tipo: "nota", conteudo: `Mudou para “${NOMES_ETAPA[etapa]}”.` });
  await registrarAuditoria(db, { adminId, acao: "crm.etapa", alvo: id, depois: { etapa }, sucesso: true });
}

export async function adicionarNota(db: Db, adminId: string | null, id: string, texto: string) {
  const t = texto.trim();
  if (!t) throw new Error("Escreva a anotação.");
  if (t.length > 3000) throw new Error("Anotação grande demais.");
  await db.insert(crmInteracoes).values({ contatoId: id, usuarioId: adminId, tipo: "nota", conteudo: t });
  await db.update(crmContatos).set({ atualizadoEm: new Date() }).where(eq(crmContatos.id, id));
  await registrarAuditoria(db, { adminId, acao: "crm.nota", alvo: id, sucesso: true });
}

export type FiltroLeads = { busca?: string; etapa?: string; responsavel?: string; canal?: string; temperatura?: string };

export async function listarContatos(db: Db, filtro: FiltroLeads = {}) {
  const busca = filtro.busca?.trim();
  return db
    .select()
    .from(crmContatos)
    .where(
      and(
        busca
          ? or(
              ilike(crmContatos.empresa, `%${busca}%`),
              ilike(crmContatos.responsavel, `%${busca}%`),
              ilike(crmContatos.telefone, `%${busca}%`),
              ilike(crmContatos.cidade, `%${busca}%`),
            )
          : undefined,
        filtro.etapa && (ETAPAS_CRM as readonly string[]).includes(filtro.etapa)
          ? eq(crmContatos.etapa, filtro.etapa as Etapa)
          : undefined,
        // filtros da Operação (etapa 2): responsável ("ninguem" = sem responsável), canal e temperatura
        filtro.responsavel === "ninguem"
          ? isNull(crmContatos.responsavelId)
          : filtro.responsavel && /^[0-9a-f-]{36}$/i.test(filtro.responsavel)
            ? eq(crmContatos.responsavelId, filtro.responsavel)
            : undefined,
        filtro.canal && (CANAIS_CRM as readonly string[]).includes(filtro.canal) ? eq(crmContatos.canalOrigem, filtro.canal as Canal) : undefined,
        filtro.temperatura && (TEMPERATURAS_CRM as readonly string[]).includes(filtro.temperatura)
          ? eq(crmContatos.temperatura, filtro.temperatura as Temperatura)
          : undefined,
      ),
    )
    .orderBy(desc(crmContatos.atualizadoEm));
}

export async function obterContato(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [c] = await db.select().from(crmContatos).where(eq(crmContatos.id, id));
  if (!c) return null;
  // anotações = interações do tipo "nota" (a linha do tempo completa chega no drawer, etapa 3)
  const notas = await db
    .select({ id: crmInteracoes.id, texto: sql<string>`coalesce(${crmInteracoes.conteudo}, '')`, criadoEm: crmInteracoes.data, autor: admins.nome })
    .from(crmInteracoes)
    .leftJoin(admins, eq(admins.id, crmInteracoes.usuarioId))
    .where(and(eq(crmInteracoes.contatoId, id), eq(crmInteracoes.tipo, "nota")))
    .orderBy(desc(crmInteracoes.data));
  return { ...c, notas };
}

/** Números do funil (o "agora" e o limite de atraso vêm da configuração da prospecção). */
export async function resumoCrm(db: Db, agora: Date = new Date()) {
  const { atrasoDias } = await lerConfigCrm(db);
  const limite = new Date(agora.getTime() - atrasoDias * 86_400_000);
  const linhas = await db
    .select({
      etapa: crmContatos.etapa,
      total: sql<number>`count(*)`,
      valor: sql<number>`coalesce(sum(${crmContatos.valorMensalCentavos}), 0)`,
      atrasados: sql<number>`count(*) filter (where ${crmContatos.proximoFollowupEm} < ${agora.toISOString()}
        or coalesce(${crmContatos.ultimoContatoEm}, ${crmContatos.criadoEm}) < ${limite.toISOString()})`,
      semProximoPasso: sql<number>`count(*) filter (where ${crmContatos.proximoFollowupEm} is null)`,
    })
    .from(crmContatos)
    .groupBy(crmContatos.etapa);
  const por = Object.fromEntries(ETAPAS_CRM.map((e) => [e, { total: 0, valor: 0 }])) as Record<Etapa, { total: number; valor: number }>;
  let atrasados = 0;
  let semProximoPasso = 0;
  for (const l of linhas) {
    por[l.etapa] = { total: Number(l.total), valor: Number(l.valor) };
    if (ehAtiva(l.etapa)) {
      atrasados += Number(l.atrasados);
      semProximoPasso += Number(l.semProximoPasso);
    }
  }
  const decididos = por.fechado.total + por.perdido.total;
  return {
    porEtapa: por,
    emAberto: ETAPAS_ATIVAS.reduce((t, e) => t + por[e].total, 0),
    valorEmProposta: por.proposta.valor + por.negociacao.valor,
    conversao: decididos ? Math.round((por.fechado.total / decididos) * 100) : null,
    atrasados,
    semProximoPasso,
  };
}

const NICHO_CLINICA: Record<string, string> = { odonto: "odonto", estetica: "estetica", fisio: "fisio" };

/** O contato fechou: vira clínica (com a mensalidade combinada) e fica ligado a ela. */
export async function virarClinica(db: Db, adminId: string | null, id: string): Promise<string> {
  const [c] = await db.select().from(crmContatos).where(eq(crmContatos.id, id));
  if (!c) throw new Error("Contato não encontrado.");
  if (c.clinicaId) return c.clinicaId;
  const clinicaId = await criarClinica(db, adminId, {
    nome: c.empresa,
    nicho: NICHO_CLINICA[(c.nicho ?? "").toLowerCase()] ?? "outro",
    responsavel: c.responsavel ?? undefined,
    telefone: c.telefone ?? undefined,
  });
  await db.update(clinicas).set({ mensalidadeCentavos: c.valorMensalCentavos }).where(eq(clinicas.id, clinicaId));
  await db.update(crmContatos).set({ etapa: "fechado", clinicaId, atualizadoEm: new Date() }).where(eq(crmContatos.id, id));
  await db.insert(crmInteracoes).values({ contatoId: id, usuarioId: adminId, tipo: "nota", conteudo: "Virou cliente." });
  await registrarAuditoria(db, { adminId, acao: "crm.virar_clinica", alvo: clinicaId, sucesso: true });
  return clinicaId;
}

/** Ficha do CRM ligada à clínica (ou null), com as últimas anotações. */
export async function contatoDaClinica(db: Db, clinicaId: string) {
  const [c] = await db.select({ id: crmContatos.id }).from(crmContatos).where(eq(crmContatos.clinicaId, clinicaId));
  return c ? obterContato(db, c.id) : null;
}

/** Clínica cadastrada direto (sem passar pelo CRM): cria a ficha dela já como cliente. */
export async function criarFichaDaClinica(db: Db, adminId: string | null, clinicaId: string): Promise<string> {
  const existente = await contatoDaClinica(db, clinicaId);
  if (existente) return existente.id;
  const [c] = await db.select().from(clinicas).where(eq(clinicas.id, clinicaId));
  if (!c) throw new Error("Cliente não encontrado.");
  const [novo] = await db
    .insert(crmContatos)
    .values({
      empresa: c.nome, responsavel: c.responsavel, telefone: c.telefone, nicho: c.nicho,
      etapa: "fechado", valorMensalCentavos: c.mensalidadeCentavos, clinicaId, criadoPor: adminId, origem: "Cadastro direto",
    })
    .returning({ id: crmContatos.id });
  await db.insert(crmInteracoes).values({ contatoId: novo.id, usuarioId: adminId, tipo: "nota", conteudo: "Ficha criada a partir do cliente já cadastrado." });
  await registrarAuditoria(db, { adminId, acao: "crm.criar", alvo: novo.id, depois: { empresa: c.nome, etapa: "fechado" }, sucesso: true });
  return novo.id;
}

/** Situação atual das clínicas ligadas aos contatos (para o quadro do CRM). */
export async function situacaoDasClinicas(db: Db) {
  const linhas = await db.select({ id: clinicas.id, status: clinicas.status }).from(clinicas);
  return Object.fromEntries(linhas.map((l) => [l.id, l.status])) as Record<string, string>;
}
