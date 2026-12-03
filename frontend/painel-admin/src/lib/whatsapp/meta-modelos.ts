import { and, desc, eq, gte, like } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaWhatsapp, enviosIa, followupsIa, mensagens } from "@/db/schema";
import { registrarAuditoria } from "../auditoria";
import { avisarTelaMudou } from "../ao-vivo";
import { configMeta, criarMeta } from "../integracoes/meta";

/**
 * JANELA DE 24 H E MODELOS (03/12/2026, etapa 5 da API oficial).
 * Na Meta, só dá para mandar texto livre até 24 h depois da última mensagem do contato. Depois disso,
 * só um MODELO aprovado (template). O painel:
 * - lista, cria e apaga os modelos da conta pela API (sem abrir a Meta), com um botão que cria os
 *   modelos prontos da SYN;
 * - deixa cada cliente escolher qual modelo cada automação usa (lembrete da agenda, follow-up);
 * - fora das 24 h manda o modelo sozinho; sem modelo aprovado, não manda e avisa.
 */
export const JANELA_MS = 24 * 3600_000;
export type TipoAutomacao = "lembrete" | "followup";
export const AUTOMACOES: {
  id: TipoAutomacao;
  nome: string;
  variaveis: string;
}[] = [
  {
    id: "lembrete",
    nome: "Lembrete da agenda",
    variaveis: "{{1}} nome · {{2}} serviço · {{3}} quando · {{4}} empresa",
  },
  {
    id: "followup",
    nome: "Follow-up (retomar quem sumiu)",
    variaveis: "{{1}} nome · {{2}} empresa",
  },
];

/** Os modelos prontos da SYN (criados com um botão). Nomes fixos: só letras minúsculas e _. */
export const MODELOS_PRONTOS: {
  nome: string;
  tipo: TipoAutomacao;
  categoria: "UTILITY" | "MARKETING";
  texto: string;
  exemplo: string[];
}[] = [
  {
    nome: "syn_lembrete_horario",
    tipo: "lembrete",
    categoria: "UTILITY",
    texto:
      "Olá, {{1}}! Passando para lembrar do seu horário de {{2}} {{3}} na {{4}}. Se precisar remarcar, é só responder esta mensagem.",
    exemplo: ["Maria", "Limpeza", "sáb 05/12 às 09:00", "Clínica Sorriso"],
  },
  {
    nome: "syn_retomar_conversa",
    tipo: "followup",
    categoria: "MARKETING",
    texto:
      "Oi, {{1}}! Aqui é da {{2}}. Ficou alguma dúvida? Se quiser, é só responder esta mensagem que a gente continua de onde parou.",
    exemplo: ["Maria", "Clínica Sorriso"],
  },
];

/** O contato escreveu nas últimas 24 h? (só então dá para mandar texto livre pela Meta) */
export async function dentroDaJanela(
  db: Db,
  conversaId: string,
  agora = new Date(),
) {
  const [m] = await db
    .select({ em: mensagens.criadaEm })
    .from(mensagens)
    .where(
      and(
        eq(mensagens.conversaId, conversaId),
        eq(mensagens.origem, "paciente"),
      ),
    )
    .orderBy(desc(mensagens.criadaEm))
    .limit(1);
  return !!m && agora.getTime() - m.em.getTime() < JANELA_MS;
}

export type ModeloMeta = {
  id: string;
  nome: string;
  status: string;
  categoria: string;
  idioma: string;
  texto: string;
  motivo: string | null;
};

async function metaDaSyn(db: Db) {
  const c = await configMeta(db);
  if (!c.token)
    throw new Error(
      "Falta o token da Meta em Configurações → APIs → WhatsApp oficial (Meta).",
    );
  return {
    meta: criarMeta({
      token: c.token,
      appSecret: c.appSecret,
      versao: c.versao,
      timeoutMs: 20_000,
    }),
    wabaId: c.wabaId,
  };
}

const cache = globalThis as unknown as {
  __synModelosMeta?: { em: number; lista: ModeloMeta[] };
};
const CACHE_MS = 5 * 60_000;

/** Os modelos da conta (com cache de 5 min; `novo` força ler de novo). */
export async function listarModelos(
  db: Db,
  novo = false,
): Promise<ModeloMeta[]> {
  if (
    !novo &&
    cache.__synModelosMeta &&
    Date.now() - cache.__synModelosMeta.em < CACHE_MS
  )
    return cache.__synModelosMeta.lista;
  const { meta, wabaId } = await metaDaSyn(db);
  const lista = (await meta.modelos(wabaId)).map((t) => ({
    id: t.id,
    nome: t.name,
    status: t.status ?? "?",
    categoria: t.category ?? "",
    idioma: t.language ?? "",
    texto: t.components?.find((c) => c.type === "BODY")?.text ?? "",
    motivo:
      t.rejected_reason && t.rejected_reason !== "NONE"
        ? t.rejected_reason
        : null,
  }));
  cache.__synModelosMeta = { em: Date.now(), lista };
  return lista;
}
const esquecer = () => delete cache.__synModelosMeta;

/** Cria um modelo (vai para a aprovação da Meta: costuma levar de minutos a 1 dia). */
export async function criarModelo(
  db: Db,
  adminId: string | null,
  d: {
    nome: string;
    categoria: "UTILITY" | "MARKETING";
    texto: string;
    exemplo?: string[];
    idioma?: string;
  },
) {
  const nome = d.nome.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,60}$/.test(nome))
    throw new Error(
      "Nome do modelo: só letras minúsculas, números e _ (ex.: lembrete_horario).",
    );
  const texto = d.texto.trim();
  if (texto.length < 10 || texto.length > 1024)
    throw new Error("O texto do modelo vai de 10 a 1024 letras.");
  const qtd = new Set(texto.match(/\{\{\d+\}\}/g) ?? []).size;
  const exemplo = (d.exemplo ?? []).map((e) => e.trim()).filter(Boolean);
  if (qtd && exemplo.length < qtd)
    throw new Error(
      `O texto tem ${qtd} ${qtd === 1 ? "campo" : "campos"} ({{1}}…): escreva um exemplo para cada um.`,
    );
  const { meta, wabaId } = await metaDaSyn(db);
  await meta.criarModelo(wabaId, {
    nome,
    categoria: d.categoria,
    idioma: d.idioma ?? "pt_BR",
    texto,
    exemplo: exemplo.slice(0, qtd),
  });
  esquecer();
  await registrarAuditoria(db, {
    adminId,
    acao: "meta.modelo.criar",
    alvo: nome,
    sucesso: true,
  });
  avisarTelaMudou();
}

/** Cria os modelos prontos da SYN que ainda não existem na conta. */
export async function criarModelosProntos(db: Db, adminId: string | null) {
  const existentes = new Set(
    (await listarModelos(db, true)).map((m) => m.nome),
  );
  const criados: string[] = [];
  for (const m of MODELOS_PRONTOS) {
    if (existentes.has(m.nome)) continue;
    await criarModelo(db, adminId, {
      nome: m.nome,
      categoria: m.categoria,
      texto: m.texto,
      exemplo: m.exemplo,
    });
    criados.push(m.nome);
  }
  return criados;
}

export async function apagarModelo(
  db: Db,
  adminId: string | null,
  nome: string,
) {
  const { meta, wabaId } = await metaDaSyn(db);
  await meta.apagarModelo(wabaId, nome);
  esquecer();
  await registrarAuditoria(db, {
    adminId,
    acao: "meta.modelo.apagar",
    alvo: nome,
    sucesso: true,
  });
  avisarTelaMudou();
}

/** Qual modelo o cliente usa para cada automação (o escolhido, ou o pronto da SYN). */
export async function modelosDoCliente(
  db: Db,
  clinicaId: string,
): Promise<Record<TipoAutomacao, string>> {
  const [w] = await db
    .select({ m: clinicaWhatsapp.metaModelos })
    .from(clinicaWhatsapp)
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  const escolhidos = (w?.m ?? {}) as Partial<Record<TipoAutomacao, string>>;
  return {
    lembrete:
      escolhidos.lembrete ||
      MODELOS_PRONTOS.find((m) => m.tipo === "lembrete")!.nome,
    followup:
      escolhidos.followup ||
      MODELOS_PRONTOS.find((m) => m.tipo === "followup")!.nome,
  };
}

export async function escolherModelo(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  tipo: TipoAutomacao,
  nome: string,
) {
  const [w] = await db
    .select({ m: clinicaWhatsapp.metaModelos })
    .from(clinicaWhatsapp)
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  const m = {
    ...((w?.m ?? {}) as Record<string, string>),
    [tipo]: nome.trim(),
  };
  await db
    .update(clinicaWhatsapp)
    .set({ metaModelos: m })
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId,
    acao: "meta.modelo.escolher",
    alvo: clinicaId,
    depois: { [tipo]: nome },
    sucesso: true,
  });
  avisarTelaMudou();
}

/** O modelo aprovado para a automação do cliente (null = não tem aprovado: não dá para mandar fora das 24 h). */
export async function modeloAprovado(
  db: Db,
  clinicaId: string,
  tipo: TipoAutomacao,
) {
  const nome = (await modelosDoCliente(db, clinicaId))[tipo];
  const m = (await listarModelos(db).catch(() => [])).find(
    (x) => x.nome === nome && x.status === "APPROVED",
  );
  return m ? { nome: m.nome, idioma: m.idioma || "pt_BR" } : null;
}

export const MOTIVO_SEM_MODELO = "fora das 24 h da Meta e sem modelo aprovado";

/** Quantas mensagens automáticas não saíram nas últimas 24 h por falta de modelo aprovado (aviso no Início). */
export async function barradasPelaJanela(db: Db, agora = new Date()) {
  const desde = new Date(agora.getTime() - JANELA_MS);
  const padrao = `${MOTIVO_SEM_MODELO}%`;
  const [envios, followups] = await Promise.all([
    db
      .select({ id: enviosIa.id })
      .from(enviosIa)
      .where(
        and(
          eq(enviosIa.status, "cancelada"),
          like(enviosIa.motivo, padrao),
          gte(enviosIa.iniciarEm, desde),
        ),
      ),
    db
      .select({ id: followupsIa.id })
      .from(followupsIa)
      .where(
        and(
          eq(followupsIa.status, "pulado"),
          like(followupsIa.motivo, padrao),
          gte(followupsIa.criadoEm, desde),
        ),
      ),
  ]);
  return envios.length + followups.length;
}
