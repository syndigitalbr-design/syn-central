import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { admins, clinicas, crmContatos, crmNotas, ETAPAS_CRM } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { criarClinica } from "./clinicas";

export const NOMES_ETAPA: Record<(typeof ETAPAS_CRM)[number], string> = {
  novo: "Novo contato",
  conversando: "Conversando",
  proposta: "Proposta enviada",
  fechado: "Fechado",
  perdido: "Perdido",
};
export type Etapa = (typeof ETAPAS_CRM)[number];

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
  .transform((v) => (v ? Number(v.replace(/[R$\s]/g, "").replace(/\./g, "").replace(",", ".")) : 0))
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
  origem: opcional,
  etapa: z.enum(ETAPAS_CRM).default("novo"),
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

const paraBanco = (d: z.output<typeof esquemaContato>) => {
  const { valorMensal, ...resto } = d;
  return { ...resto, valorMensalCentavos: valorMensal };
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
  await db.insert(crmNotas).values({ contatoId: id, adminId, texto: `Mudou para “${NOMES_ETAPA[etapa]}”.` });
  await registrarAuditoria(db, { adminId, acao: "crm.etapa", alvo: id, depois: { etapa }, sucesso: true });
}

export async function adicionarNota(db: Db, adminId: string | null, id: string, texto: string) {
  const t = texto.trim();
  if (!t) throw new Error("Escreva a anotação.");
  if (t.length > 3000) throw new Error("Anotação grande demais.");
  await db.insert(crmNotas).values({ contatoId: id, adminId, texto: t });
  await db.update(crmContatos).set({ atualizadoEm: new Date() }).where(eq(crmContatos.id, id));
  await registrarAuditoria(db, { adminId, acao: "crm.nota", alvo: id, sucesso: true });
}

export async function listarContatos(db: Db, filtro: { busca?: string; etapa?: string } = {}) {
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
      ),
    )
    .orderBy(desc(crmContatos.atualizadoEm));
}

export async function obterContato(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [c] = await db.select().from(crmContatos).where(eq(crmContatos.id, id));
  if (!c) return null;
  const notas = await db
    .select({ id: crmNotas.id, texto: crmNotas.texto, criadoEm: crmNotas.criadoEm, autor: admins.nome })
    .from(crmNotas)
    .leftJoin(admins, eq(admins.id, crmNotas.adminId))
    .where(eq(crmNotas.contatoId, id))
    .orderBy(desc(crmNotas.criadoEm));
  return { ...c, notas };
}

/** Números do funil. */
export async function resumoCrm(db: Db, hoje: string) {
  const linhas = await db
    .select({
      etapa: crmContatos.etapa,
      total: sql<number>`count(*)`,
      valor: sql<number>`coalesce(sum(${crmContatos.valorMensalCentavos}), 0)`,
      atrasados: sql<number>`count(*) filter (where ${crmContatos.proximoContato} < ${hoje})`,
    })
    .from(crmContatos)
    .groupBy(crmContatos.etapa);
  const por = Object.fromEntries(ETAPAS_CRM.map((e) => [e, { total: 0, valor: 0 }])) as Record<Etapa, { total: number; valor: number }>;
  let atrasados = 0;
  for (const l of linhas) {
    por[l.etapa] = { total: Number(l.total), valor: Number(l.valor) };
    if (l.etapa !== "fechado" && l.etapa !== "perdido") atrasados += Number(l.atrasados);
  }
  const decididos = por.fechado.total + por.perdido.total;
  return {
    porEtapa: por,
    emAberto: por.novo.total + por.conversando.total + por.proposta.total,
    valorEmProposta: por.proposta.valor,
    conversao: decididos ? Math.round((por.fechado.total / decididos) * 100) : null,
    atrasados,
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
  await db.insert(crmNotas).values({ contatoId: id, adminId, texto: "Virou clínica cliente." });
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
  if (!c) throw new Error("Clínica não encontrada.");
  const [novo] = await db
    .insert(crmContatos)
    .values({
      empresa: c.nome, responsavel: c.responsavel, telefone: c.telefone, nicho: c.nicho,
      etapa: "fechado", valorMensalCentavos: c.mensalidadeCentavos, clinicaId, criadoPor: adminId, origem: "Cadastro direto",
    })
    .returning({ id: crmContatos.id });
  await db.insert(crmNotas).values({ contatoId: novo.id, adminId, texto: "Ficha criada a partir da clínica já cadastrada." });
  await registrarAuditoria(db, { adminId, acao: "crm.criar", alvo: novo.id, depois: { empresa: c.nome, etapa: "fechado" }, sucesso: true });
  return novo.id;
}

/** Situação atual das clínicas ligadas aos contatos (para o quadro do CRM). */
export async function situacaoDasClinicas(db: Db) {
  const linhas = await db.select({ id: clinicas.id, status: clinicas.status }).from(clinicas);
  return Object.fromEntries(linhas.map((l) => [l.id, l.status])) as Record<string, string>;
}
