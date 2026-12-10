import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  ne,
  not,
  sql,
} from "drizzle-orm";
import type { Db } from "@/db";
import {
  admins,
  auditoria,
  clinicaIa,
  clinicas,
  clinicaTelegram,
  clinicaWhatsapp,
  conversas,
  contatos,
  crmContatos,
  mensagens,
  recursosControle,
  verificacoesApi,
} from "@/db/schema";
import { fraseDaAcao, geraAviso, tipoDaAcao, type TipoMudanca } from "./acoes";
import { NOMES_ETAPA } from "./crm";
import { hojeBrasilia } from "./periodo";

/**
 * Dados da tela Início: o que aconteceu hoje, o que precisa de alguém agora,
 * o que foi feito por último e como está a implantação de cada clínica.
 */

/** Humano esperando há mais que isso vira alerta. */
export const ESPERA_HUMANO_MIN = 10;
/** Tentativas de login erradas em 24 h que viram alerta de segurança. */
export const LOGINS_ERRADOS_ALERTA = 5;

const inicioDoDia = (agora: Date) =>
  new Date(`${hojeBrasilia(agora)}T00:00:00-03:00`);

export type NumerosDoDia = {
  /** Mensagens que clientes mandaram hoje para as clínicas (fora da lixeira). */
  mensagensHoje: number;
  /** Mensagens de hoje no Controle (grupos de teste), mostradas à parte. */
  mensagensControleHoje: number;
  /** Conversas passadas para humano em que a última mensagem é do cliente (ninguém respondeu). */
  humanosEsperando: number;
  clinicasAtivas: number;
};

/** Um número que não pode quebrar a tela: se a consulta falhar, vale 0 (e fica no log). */
async function contar(
  nome: string,
  consulta: Promise<{ n: number }[]>,
): Promise<number> {
  try {
    return Number((await consulta)[0]?.n ?? 0);
  } catch (e) {
    console.error(`[inicio] não contou ${nome}`, e);
    return 0;
  }
}

/**
 * Números do dia (item C da lista A–L), contados direto de mensagens e conversas:
 * hoje = desde 00:00 de Brasília; clínicas na lixeira não entram.
 */
export async function numerosDoDia(db: Db, agora: Date): Promise<NumerosDoDia> {
  const de = inicioDoDia(agora);
  const ultimaOrigem = sql`(select ${mensagens.origem} from ${mensagens} where ${mensagens.conversaId} = ${conversas.id} order by ${mensagens.criadaEm} desc limit 1)`;
  const [
    mensagensHoje,
    mensagensControleHoje,
    humanosEsperando,
    clinicasAtivas,
  ] = await Promise.all([
    contar(
      "mensagens de hoje",
      db
        .select({ n: count() })
        .from(mensagens)
        .innerJoin(clinicas, eq(clinicas.id, mensagens.clinicaId))
        .where(
          and(
            eq(mensagens.direcao, "entrada"),
            gte(mensagens.criadaEm, de),
            isNull(clinicas.excluidaEm),
          ),
        ),
    ),
    contar(
      "mensagens do Controle",
      db
        .select({ n: count() })
        .from(mensagens)
        .where(
          and(isNotNull(mensagens.recursoId), gte(mensagens.criadaEm, de)),
        ),
    ),
    contar(
      "pedidos de humano",
      db
        .select({ n: count() })
        .from(conversas)
        .innerJoin(clinicas, eq(clinicas.id, conversas.clinicaId))
        .where(
          and(
            eq(conversas.status, "aberta"),
            eq(conversas.transferida, true),
            isNull(clinicas.excluidaEm),
            sql`${ultimaOrigem} = 'paciente'`,
          ),
        ),
    ),
    contar(
      "clientes ativos",
      db
        .select({ n: count() })
        .from(clinicas)
        .where(and(eq(clinicas.status, "ativa"), isNull(clinicas.excluidaEm))),
    ),
  ]);
  return {
    mensagensHoje,
    mensagensControleHoje,
    humanosEsperando,
    clinicasAtivas,
  };
}

/** 1 = agora (alguém esperando, cliente sem atendimento) · 2 = hoje · 3 = quando der. */
export type Urgencia = 1 | 2 | 3;
export type Alerta = {
  id: string;
  urgencia: Urgencia;
  titulo: string;
  detalhe: string;
  href: string;
  acao: string;
};

type Contexto = {
  agora: Date;
  /**
   * O painel está atrás da Cloudflare Access? true/false quando dá para saber (no servidor),
   * null no PC (não faz sentido alertar lá).
   */
  acessoProtegido: boolean | null;
};

const minutos = (ms: number) => Math.max(1, Math.round(ms / 60_000));
const tempo = (min: number) =>
  min < 60
    ? `${min} min`
    : `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ""}`.trim();

export async function alertas(db: Db, ctx: Contexto): Promise<Alerta[]> {
  const lista: Alerta[] = [];
  const umDiaAtras = new Date(ctx.agora.getTime() - 24 * 3600_000);

  const [esperando, clinicasAtivas, falhas, chavesRuins] = await Promise.all([
    // conversas passadas para humano cuja última mensagem é do paciente (ninguém respondeu ainda)
    db
      .select({
        conversaId: conversas.id,
        clinicaId: conversas.clinicaId,
        clinica: clinicas.nome,
        contato: contatos.nome,
        telefone: contatos.telefone,
        ultima: sql<Date>`(select max(${mensagens.criadaEm}) from ${mensagens} where ${mensagens.conversaId} = ${conversas.id})`,
        ultimaOrigem: sql<
          string | null
        >`(select ${mensagens.origem} from ${mensagens} where ${mensagens.conversaId} = ${conversas.id} order by ${mensagens.criadaEm} desc limit 1)`,
      })
      .from(conversas)
      .innerJoin(clinicas, eq(clinicas.id, conversas.clinicaId))
      .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
      .where(
        and(
          eq(conversas.status, "aberta"),
          eq(conversas.transferida, true),
          isNull(clinicas.excluidaEm),
        ),
      ),
    db
      .select({
        id: clinicas.id,
        nome: clinicas.nome,
        whatsapp: clinicaWhatsapp.status,
        numero: clinicaWhatsapp.numero,
        numeroEsperado: clinicaWhatsapp.numeroEsperado,
        chatId: clinicaTelegram.chatId,
        iaLigada: clinicaIa.ligada,
        prompt: clinicaIa.prompt,
      })
      .from(clinicas)
      .leftJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
      .leftJoin(clinicaTelegram, eq(clinicaTelegram.clinicaId, clinicas.id))
      .leftJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id))
      .where(and(eq(clinicas.status, "ativa"), isNull(clinicas.excluidaEm))),
    db
      .select({ acao: auditoria.acao, n: count() })
      .from(auditoria)
      .where(
        and(eq(auditoria.sucesso, false), gte(auditoria.criadoEm, umDiaAtras)),
      )
      .groupBy(auditoria.acao),
    db
      .select({ nome: verificacoesApi.nome })
      .from(verificacoesApi)
      .where(eq(verificacoesApi.ok, false)),
  ]);

  // 1 — pediu contato pelo site e ninguém chamou (05/12/2026): o mais quente de todos, vem primeiro
  try {
    const { pedidosDoSiteEsperando } = await import("./site/pedidos");
    for (const p of await pedidosDoSiteEsperando(db)) {
      lista.push({
        id: `site-${p.contatoId}`,
        urgencia: 1,
        titulo: `🔥 ${p.nome ?? "Alguém"} pediu contato pelo site há ${tempo(minutos(ctx.agora.getTime() - p.desde.getTime()))}`,
        detalhe: `${p.negocio}${p.interesse ? `: ${p.interesse}` : ""}. Lead interessado: chame no WhatsApp agora.`,
        href: `/operacao?lead=${p.contatoId}`,
        acao: "Chamar",
      });
    }
  } catch (e) {
    console.error("[início] pedidos do site", e instanceof Error ? e.message : e);
  }

  // 1 — humano esperando
  for (const e of esperando) {
    if (e.ultimaOrigem !== "paciente" || !e.ultima) continue;
    const espera = minutos(ctx.agora.getTime() - new Date(e.ultima).getTime());
    if (espera < ESPERA_HUMANO_MIN) continue;
    lista.push({
      id: `humano-${e.conversaId}`,
      urgencia: 1,
      titulo: `${e.contato ?? e.telefone} espera um humano há ${tempo(espera)}`,
      detalhe: `${e.clinica}: a IA passou a conversa para a equipe e ninguém respondeu ainda.`,
      href: `/clinicas/${e.clinicaId}/conversas?c=${e.conversaId}`,
      acao: "Abrir conversa",
    });
  }

  // 1 — conectaram o celular errado (número diferente do cadastrado)
  const { mesmoNumero } = await import("./numero-clinica");
  for (const c of clinicasAtivas) {
    if (
      c.whatsapp !== "conectado" ||
      !c.numero ||
      !c.numeroEsperado ||
      mesmoNumero(c.numero, c.numeroEsperado)
    )
      continue;
    lista.push({
      id: `numero-${c.id}`,
      urgencia: 1,
      titulo: `${c.nome}: conectaram o número errado`,
      detalhe: `Está conectado +${c.numero}, mas o WhatsApp da empresa é +${c.numeroEsperado}.`,
      href: `/clinicas/${c.id}/whatsapp`,
      acao: "Corrigir",
    });
  }

  // 1 — clínica ativa sem WhatsApp funcionando
  for (const c of clinicasAtivas) {
    if (c.whatsapp === "conectado") continue;
    lista.push({
      id: `whatsapp-${c.id}`,
      urgencia: 1,
      titulo: `WhatsApp de ${c.nome} desconectado`,
      detalhe:
        "O cliente está ativo, mas os pacientes não estão sendo atendidos. Gere o QR Code e escaneie de novo.",
      href: `/clinicas/${c.id}/whatsapp`,
      acao: "Reconectar",
    });
  }

  // 2 — segurança
  if (ctx.acessoProtegido === false) {
    lista.push({
      id: "cloudflare-access",
      urgencia: 2,
      titulo: "Painel aberto para a internet",
      detalhe:
        "A Cloudflare Access ainda não está protegendo admin.syngroup.online. Qualquer pessoa chega até a tela de login.",
      href: "https://one.dash.cloudflare.com/",
      acao: "Abrir a Cloudflare",
    });
  }
  const loginsErrados = falhas.find((f) => f.acao === "login.senha")?.n ?? 0;
  if (loginsErrados >= LOGINS_ERRADOS_ALERTA) {
    lista.push({
      id: "logins-errados",
      urgencia: 2,
      titulo: `${loginsErrados} tentativas de login erradas em 24 h`,
      detalhe:
        "Pode ser alguém tentando adivinhar uma senha. Veja na Auditoria quais e-mails foram usados.",
      href: "/auditoria",
      acao: "Ver na Auditoria",
    });
  }

  // 2 — webhook da Meta (API oficial do WhatsApp, 03/12/2026) com problema nas últimas 24 h
  {
    const { lerSituacaoWebhookMeta, problemaRecente } =
      await import("./meta-webhook");
    const motivo = problemaRecente(await lerSituacaoWebhookMeta(db), ctx.agora);
    if (motivo) {
      lista.push({
        id: "webhook-meta",
        urgencia: 2,
        titulo: "Webhook do WhatsApp oficial (Meta) com problema",
        detalhe: motivo,
        href: "/configuracoes?aba=apis",
        acao: "Ver em APIs",
      });
    }
  }

  // 2 — mensagens automáticas que não saíram: fora das 24 h da Meta e sem modelo aprovado (etapa 5)
  {
    const { barradasPelaJanela } = await import("./whatsapp/meta-modelos");
    const n = await barradasPelaJanela(db, ctx.agora);
    if (n > 0) {
      lista.push({
        id: "meta-sem-modelo",
        urgencia: 2,
        titulo:
          n === 1
            ? "1 mensagem automática não saiu (falta modelo aprovado)"
            : `${n} mensagens automáticas não saíram (falta modelo aprovado)`,
        detalhe:
          "Lembretes ou follow-ups de clientes na API oficial: o contato não escrevia há mais de 24 h e não havia modelo aprovado na Meta.",
        href: "/configuracoes?aba=modelos-whatsapp",
        acao: "Ver os modelos",
      });
    }
  }

  // 2 — erros recentes
  const outrasFalhas = falhas
    .filter((f) => !f.acao.startsWith("login."))
    .reduce((s, f) => s + f.n, 0);
  if (outrasFalhas > 0) {
    lista.push({
      id: "falhas",
      urgencia: 2,
      titulo:
        outrasFalhas === 1
          ? "1 ação deu erro nas últimas 24 h"
          : `${outrasFalhas} ações deram erro nas últimas 24 h`,
      detalhe:
        "Algo que alguém tentou fazer no painel não funcionou (ex.: conectar WhatsApp, testar Telegram).",
      href: "/auditoria",
      acao: "Ver o que foi",
    });
  }
  if (chavesRuins.length > 0) {
    lista.push({
      id: "chaves",
      urgencia: 2,
      titulo:
        chavesRuins.length === 1
          ? "1 chave de API com problema"
          : `${chavesRuins.length} chaves de API com problema`,
      detalhe: `Não funcionaram na última conferência: ${chavesRuins.map((c) => c.nome).join(", ")}.`,
      href: "/configuracoes?aba=apis",
      acao: "Conferir chaves",
    });
  }

  // 3 — clínica ativa com configuração faltando
  for (const c of clinicasAtivas) {
    const falta: [string, string][] = [];
    // Telegram saiu do painel (03/12/2026, pedido do Matheus)
    if (!c.prompt?.trim()) falta.push(["prompt da IA", "ia"]);
    else if (!c.iaLigada) falta.push(["IA ligada", "ia"]);
    if (falta.length === 0) continue;
    lista.push({
      id: `config-${c.id}`,
      urgencia: 3,
      titulo: `${c.nome}: falta ${falta.map(([n]) => n).join(" e ")}`,
      detalhe: "O cliente está ativo, mas a configuração não está completa.",
      href: `/clinicas/${c.id}/${falta[0][1]}`,
      acao: "Completar",
    });
  }

  return lista.sort((a, b) => a.urgencia - b.urgencia);
}

export type Atividade = {
  id: string;
  quem: string;
  frase: string;
  tipo: TipoMudanca;
  quando: Date;
};

/** As últimas ações que mudaram algo (as mesmas que viram aviso ao vivo). */
export async function ultimasAtividades(
  db: Db,
  limite = 10,
): Promise<Atividade[]> {
  const linhas = await db
    .select({
      id: auditoria.id,
      acao: auditoria.acao,
      alvo: auditoria.alvo,
      antes: auditoria.antes,
      depois: auditoria.depois,
      criadoEm: auditoria.criadoEm,
      quem: admins.nome,
      clinica: clinicas.nome,
      contato: crmContatos.empresa,
      recurso: recursosControle.nome,
    })
    .from(auditoria)
    .leftJoin(admins, eq(admins.id, auditoria.adminId))
    .leftJoin(clinicas, sql`${clinicas.id}::text = ${auditoria.alvo}`)
    .leftJoin(crmContatos, sql`${crmContatos.id}::text = ${auditoria.alvo}`)
    .leftJoin(
      recursosControle,
      sql`${recursosControle.id}::text = ${auditoria.alvo}`,
    )
    .where(
      and(
        eq(auditoria.sucesso, true),
        not(
          inArray(auditoria.acao, [
            "login.senha",
            "login.2fa",
            "logout",
            "telegram.teste",
          ]),
        ),
      ),
    )
    .orderBy(desc(auditoria.criadoEm))
    .limit(limite * 2);

  const UUID = /^[0-9a-f-]{36}$/i;
  return linhas
    .filter((l) => geraAviso(l.acao))
    .slice(0, limite)
    .map((l) => {
      const dados = (l.depois ?? l.antes ?? null) as Record<
        string,
        unknown
      > | null;
      let alvo: string | null = l.clinica ?? l.contato ?? null;
      if (l.acao.startsWith("lancamento.") && dados?.descricao)
        alvo = `“${String(dados.descricao)}”`;
      else if (
        l.acao.startsWith("ia.contato.") &&
        typeof dados?.contato === "string"
      )
        alvo = dados.contato;
      else if (l.acao.startsWith("ia.recurso.")) alvo = l.recurso;
      else if (l.acao === "ia.modo" && alvo)
        alvo = `${alvo} no modo ${({ desligado: "Desligado", teste: "Teste", ia: "IA" } as Record<string, string>)[String(dados?.modo)] ?? ""}`;
      else if (!alvo && l.alvo && !UUID.test(l.alvo)) alvo = l.alvo;
      // "moveu Odonto Prime" → "moveu Odonto Prime para “Proposta enviada”"
      const etapa = NOMES_ETAPA[dados?.etapa as keyof typeof NOMES_ETAPA];
      if (l.acao === "crm.etapa" && alvo && etapa)
        alvo = `${alvo} para “${etapa}”`;
      return {
        id: l.id,
        quem: l.quem?.trim().split(/\s+/)[0] ?? "Alguém",
        frase: fraseDaAcao(l.acao, alvo),
        tipo: tipoDaAcao(l.acao),
        quando: l.criadoEm,
      };
    });
}

export type Implantacao = {
  id: string;
  nome: string;
  status: string;
  passos: { nome: string; feito: boolean; href: string }[];
};

/** Quanto falta para cada clínica (em implantação ou ativa) estar funcionando. */
export async function progressoImplantacao(db: Db): Promise<Implantacao[]> {
  const linhas = await db
    .select({
      id: clinicas.id,
      nome: clinicas.nome,
      status: clinicas.status,
      whatsapp: clinicaWhatsapp.status,
      chatId: clinicaTelegram.chatId,
      prompt: clinicaIa.prompt,
      ia: clinicaIa.ligada,
    })
    .from(clinicas)
    .leftJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .leftJoin(clinicaTelegram, eq(clinicaTelegram.clinicaId, clinicas.id))
    .leftJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id))
    .where(and(ne(clinicas.status, "pausada"), isNull(clinicas.excluidaEm)))
    .orderBy(clinicas.nome);
  // 09/12/2026: quem está "Em implantação" e já tem tudo pronto vira "Ativa" sozinho (por fora, sem atrasar a tela)
  const emImplantacao = linhas.filter((c) => c.status === "implantacao").map((c) => c.id);
  if (emImplantacao.length) {
    void import("./pendencias-cliente")
      .then(async ({ concluirImplantacaoSePronta }) => {
        for (const id of emImplantacao) await concluirImplantacaoSePronta(db, id);
      })
      .catch((e) => console.error("[implantação pronta]", e instanceof Error ? e.message : e));
  }
  return linhas.map((c) => ({
    id: c.id,
    nome: c.nome,
    status: c.status,
    passos: [
      {
        nome: "WhatsApp",
        feito: c.whatsapp === "conectado",
        href: `/clinicas/${c.id}/whatsapp`,
      },
      {
        nome: "Prompt",
        feito: !!c.prompt?.trim(),
        href: `/clinicas/${c.id}/ia`,
      },
      { nome: "IA ligada", feito: !!c.ia, href: `/clinicas/${c.id}/ia` },
    ],
  }));
}

/** Atalho "Conversas": a clínica com a conversa mais recente (ou a lista de clínicas). */
export async function enderecoConversas(db: Db): Promise<string> {
  const [ultima] = await db
    .select({ clinicaId: mensagens.clinicaId })
    .from(mensagens)
    .where(isNotNull(mensagens.clinicaId))
    .orderBy(desc(mensagens.criadaEm))
    .limit(1);
  return ultima ? `/clinicas/${ultima.clinicaId}/conversas` : "/clinicas";
}
