import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "@/db";
import {
  clinicaIa,
  contatos,
  conversas,
  gastosIa,
  mensagens,
  recursosControle,
  respostasIa,
} from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { mesmoNumero } from "./numero-clinica";

/** "Números que a IA responde" do cliente (vazio = todo mundo). Recurso do Controle não tem lista. */
async function numerosDaIa(db: Db, dono: Dono): Promise<string[]> {
  if (dono.tipo !== "clinica") return [];
  const [ia] = await db.select({ n: clinicaIa.numerosIa }).from(clinicaIa).where(eq(clinicaIa.clinicaId, dono.id));
  return ia?.n ?? [];
}
const foraDaLista = (lista: string[], telefone: string) => lista.length > 0 && !lista.some((n) => mesmoNumero(n, telefone));

/**
 * Conversas (só leitura) de uma clínica ou de um recurso do Controle. Quem grava é o n8n
 * (contrato em docs/specs/contrato-n8n.md); o painel lê e liga/desliga a IA.
 */

export type Dono = { tipo: "clinica" | "recurso"; id: string };

/**
 * Os grupos que a SYN criou para o cliente (agenda, alertas, Fale com a IA). 10/12/2026 (pedido do
 * Matheus: "em conversas tem tanto de clientes quanto de grupos"): a conversa deles aparece junto com a
 * dos contatos do cliente. Cada grupo é de um cliente só (config.clinicaId).
 */
const gruposSynSql = (clinicaId: string) =>
  sql`(select r.id from recursos_controle r where r.tipo = 'grupo_whatsapp' and r.excluido_em is null and r.config->>'clinicaId' = ${clinicaId})`;

/**
 * De quem é o contato. `so`: "todos" (contatos + grupos da SYN), "cliente" (tudo do número do cliente,
 * como sempre foi: CRM etc.), "contatos" (só pessoas, sem grupo) ou "grupos" (os grupos da SYN e os do
 * WhatsApp do cliente — Conversas → Grupos, 10/12/2026).
 */
type So = "todos" | "cliente" | "contatos" | "grupos";
const ehGrupoSql = sql`${contatos.telefone} like '%@g.us'`;
const contatoDoDonoSql = (dono: Dono, so: So = "todos") => {
  if (dono.tipo !== "clinica") return eq(contatos.recursoId, dono.id);
  const doCliente = eq(contatos.clinicaId, dono.id);
  const daSyn = sql`${contatos.recursoId} in ${gruposSynSql(dono.id)}`;
  if (so === "cliente") return doCliente;
  if (so === "contatos") return and(doCliente, sql`${contatos.telefone} not like '%@g.us'`)!;
  if (so === "grupos") return or(daSyn, and(doCliente, ehGrupoSql))!;
  return or(doCliente, daSyn)!;
};
const mensagemDoDonoSql = (dono: Dono) =>
  dono.tipo === "clinica"
    ? or(eq(mensagens.clinicaId, dono.id), sql`${mensagens.recursoId} in ${gruposSynSql(dono.id)}`)!
    : eq(mensagens.recursoId, dono.id);

/**
 * Só os contatos deste dono, dentre os ids pedidos (exportar conversas, 10/12/2026): um id de outro
 * cliente simplesmente não volta. Inclui os grupos da SYN do cliente.
 */
export async function contatosDoDono(db: Db, dono: Dono, ids: string[]) {
  if (!ids.length) return [];
  return db
    .select({ id: contatos.id, nome: contatos.nome, telefone: contatos.telefone, grupoSyn: sql<string | null>`(select r.nome from recursos_controle r where r.id = ${contatos.recursoId})` })
    .from(contatos)
    .where(and(inArray(contatos.id, ids), contatoDoDonoSql(dono, "todos")));
}

/**
 * Contatos (ou grupos) com a última mensagem, do mais recente para o mais antigo. Padrão: tudo do número
 * do cliente (CRM). Aba Conversas: `so: "contatos"` (só pessoas) ou `so: "grupos"` (grupos da SYN + do cliente).
 */
/**
 * A última mensagem do contato, sem ler todas (21/12/2026, "conversa com muita mensagem demora a
 * abrir"): para cada conversa dele, só a mais recente pelo índice (conversa, data), e fica a maior.
 */
const ultimaDoContato = (campo: "criada_em" | "texto" | "origem") =>
  sql.raw(`(select u.${campo} from conversas cu cross join lateral (
    select mu.criada_em, mu.texto, mu.origem from mensagens mu where mu.conversa_id = cu.id order by mu.criada_em desc limit 1
  ) u where cu.contato_id = "contatos"."id" order by u.criada_em desc limit 1)`);

/** Conversas (22/12/2026): a lista abre com 30 e traz mais 30 cada vez que se rola até o fim. */
export const PAGINA_CONTATOS = 30;
/** Quantas conversas mostrar, pelo `?qt=` da URL (30, 60, 90… até 3000). */
export function quantosContatos(v: unknown) {
  const n = Math.round(Number(Array.isArray(v) ? v[0] : v));
  return Number.isFinite(n) && n > PAGINA_CONTATOS ? Math.min(3000, Math.ceil(n / PAGINA_CONTATOS) * PAGINA_CONTATOS) : PAGINA_CONTATOS;
}
/** Leva o `qt` no link, para a lista não encolher ao abrir uma conversa. */
export const comQuantos = (href: string, qt: number) => (qt > PAGINA_CONTATOS ? `${href}${href.includes("?") ? "&" : "?"}qt=${qt}` : href);

export const COM_ACENTO = "ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç";
export const SEM_ACENTO = "AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc";
/** Busca da lista de Conversas (23/12/2026): nome (sem ligar para acento, palavras em qualquer ordem) ou telefone. */
function buscaSql(busca?: string) {
  const b = (busca ?? "").trim().slice(0, 80);
  if (!b) return undefined;
  const nome = sql`lower(translate(coalesce((select rb.nome from recursos_controle rb where rb.id = "contatos"."recurso_id"), ${contatos.nome}, ''), ${COM_ACENTO}, ${SEM_ACENTO}))`;
  const palavras = b.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/\s+/);
  const porNome = and(...palavras.map((p) => sql`strpos(${nome}, ${p}) > 0`));
  const digitos = b.replace(/\D/g, "");
  // "(15) 99999-0000" também acha; número com 3 dígitos ou mais e sem letra
  return digitos.length >= 3 && !/\p{L}/u.test(b) ? or(porNome, sql`strpos(${contatos.telefone}, ${digitos}) > 0`) : porNome;
}

/** Quantos contatos (ou grupos) existem ao todo nesta lista (com `busca`, só os encontrados). */
export async function contarContatos(db: Db, dono: Dono, so?: "contatos" | "grupos", busca?: string) {
  const [r] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(contatos).where(and(contatoDoDonoSql(dono, so ?? "cliente"), buscaSql(busca)));
  return r?.n ?? 0;
}

/** `id`: só este contato (a conversa aberta que não está entre as carregadas). `semFoto`: não lê as fotos. `pular`: começa depois de tantos. */
export async function listarContatos(db: Db, dono: Dono, limite = 200, o: { so?: "contatos" | "grupos"; id?: string; semFoto?: boolean; pular?: number; busca?: string } = {}) {
  // 1) os contatos mais recentes: antes somava TODAS as mensagens do cliente a cada abertura (e a cada
  // 5 s, com a tela atualizando sozinha); agora é uma busca rápida por contato no índice
  const recentes = await db
    .select({ id: contatos.id })
    .from(contatos)
    .where(and(contatoDoDonoSql(dono, o.so ?? "cliente"), o.id ? eq(contatos.id, o.id) : undefined, buscaSql(o.busca)))
    .orderBy(sql`${ultimaDoContato("criada_em")} desc nulls last`, desc(contatos.criadoEm), contatos.id)
    .limit(limite)
    .offset(o.pular ?? 0);
  const ids = recentes.map((r) => r.id);
  if (!ids.length) return [];
  // 2) os detalhes só desses
  const linhas = await db
    .select({
      id: contatos.id,
      nome: contatos.nome,
      telefone: contatos.telefone,
      iaLigada: contatos.iaLigada,
      foto: o.semFoto ? sql<string | null>`null` : contatos.foto,
      criadoEm: contatos.criadoEm,
      recursoId: contatos.recursoId,
      // grupo da SYN: o nome dele no painel (ex.: "🤖 SYN | Bella")
      grupoSyn: sql<string | null>`(select r.nome from recursos_controle r where r.id = "contatos"."recurso_id")`,
      ultimaEm: sql<Date | null>`${ultimaDoContato("criada_em")}`.mapWith((v) => (v ? new Date(v) : null)),
      total: sql<number>`(select count(*) from mensagens mt join conversas ct2 on ct2.id = mt.conversa_id where ct2.contato_id = "contatos"."id")`,
      // IA parada nesta conversa (humano assumiu ou pediu uma pessoa)
      pausadaAte: sql<Date | null>`(select max(cp.ia_pausada_ate) from conversas cp where cp.contato_id = "contatos"."id" and cp.status = 'aberta')`.mapWith(
        (v) => (v ? new Date(v) : null),
      ),
      // conversa aberta passada para humano?
      transferida: sql<boolean>`exists (select 1 from conversas cx where cx.contato_id = "contatos"."id" and cx.status = 'aberta' and cx.transferida)`,
      ultimoTexto: sql<string | null>`${ultimaDoContato("texto")}`,
      ultimaOrigem: sql<"paciente" | "ia" | "humano" | null>`${ultimaDoContato("origem")}`,
    })
    .from(contatos)
    .where(inArray(contatos.id, ids));
  const ordem = new Map(ids.map((id, i) => [id, i]));
  linhas.sort((x, y) => ordem.get(x.id)! - ordem.get(y.id)!);
  // 04/12/2026: com "Números que a IA responde" preenchida, quem está fora da lista aparece com a
  // resposta DESLIGADA (é o que acontece de verdade); apagou a lista, volta ao que era
  const lista = await numerosDaIa(db, dono);
  return linhas.map((l) => ({
    ...l,
    iaLigada: l.iaLigada && !foraDaLista(lista, l.telefone),
    total: Number(l.total),
    transferida: !!l.transferida,
  }));
}

/**
 * Apaga TODO o contexto de um contato (01/12/2026): as conversas dele com as mensagens, as respostas e
 * os follow-ups da IA. O contato continua; a próxima mensagem começa do zero, sem a IA lembrar de nada.
 */
export async function apagarContexto(
  db: Db,
  adminId: string | null,
  dono: Dono,
  contatoId: string,
) {
  const [c] = await db
    .select()
    .from(contatos)
    .where(and(eq(contatos.id, contatoId), contatoDoDonoSql(dono)));
  if (!c) throw new Error("Esse contato não existe mais. Atualize a página.");
  const apagadas = await db
    .delete(conversas)
    .where(eq(conversas.contatoId, contatoId))
    .returning({ id: conversas.id });
  await registrarAuditoria(db, {
    adminId,
    acao: "conversa.apagar",
    alvo: dono.tipo === "clinica" ? dono.id : null,
    depois: { contato: c.nome ?? c.telefone, conversas: apagadas.length },
    sucesso: true,
  });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
  return apagadas.length;
}

export type ContatoDaLista = Awaited<ReturnType<typeof listarContatos>>[number];

/** A "vez" da IA de cada mensagem do cliente (mesma tabela, ligada pela mensagem recebida). */
const vez = alias(respostasIa, "vez_ia");

/** O motivo, em português, de uma mensagem do cliente ter ficado sem resposta (null = não sabemos). */
export function porQueSemResposta(status: string | null, motivo: string | null): string {
  if (status === "pulada") return `a IA não respondeu: ${motivo ?? "regra do cliente"}`;
  if (status === "erro") return `a IA deu erro: ${motivo ?? "sem detalhe"}`;
  if (status === "respondida" || status === "agrupada") return "a IA escreveu, mas a resposta não chegou ao WhatsApp";
  if (status === "processando") return "a IA travou no meio da resposta";
  return "a IA nem chegou a ver esta mensagem: confira se o modo de resposta está em IA (aba IA) e se o WhatsApp está conectado";
}

/** Histórico do contato (todas as conversas dele), só se ele for deste dono. Mais antigas primeiro. */
export async function historicoDoContato(
  db: Db,
  dono: Dono,
  contatoId: string,
  limite = 300,
) {
  const linhas = await db
    .select({
      id: mensagens.id,
      direcao: mensagens.direcao,
      origem: mensagens.origem,
      texto: mensagens.texto,
      autorNome: mensagens.autorNome,
      autorNumero: mensagens.autorNumero,
      criadaEm: mensagens.criadaEm,
      // resposta da IA: tokens e custo (24/11/2026)
      tokens: sql<
        number | null
      >`${respostasIa.tokensEntrada} + ${respostasIa.tokensSaida}`,
      custoMicro: respostasIa.custoMicrodolares,
      // API oficial (03/12/2026): enviada, entregue, lida ou falhou
      statusEntrega: mensagens.statusEntrega,
      statusErro: mensagens.statusErro,
      // separado (03/12/2026): o que a IA leu (prompt, base, histórico, mensagem) e o que escreveu
      tokensLidos: respostasIa.tokensEntrada,
      tokensEscritos: respostasIa.tokensSaida,
      // por que a IA não respondeu esta mensagem do cliente (04/12/2026): pulada (motivo), erro, etc.
      iaStatus: vez.status,
      iaMotivo: vez.motivo,
    })
    .from(mensagens)
    .innerJoin(conversas, eq(conversas.id, mensagens.conversaId))
    .leftJoin(respostasIa, eq(respostasIa.respostaMensagemId, mensagens.id))
    .leftJoin(vez, eq(vez.mensagemId, mensagens.id))
    .where(and(eq(conversas.contatoId, contatoId), mensagemDoDonoSql(dono)))
    .orderBy(desc(mensagens.criadaEm))
    .limit(limite);
  return linhas.reverse();
}

export type MensagemDoHistorico = Awaited<
  ReturnType<typeof historicoDoContato>
>[number];

/** Conversas pesadas (03/12/2026): abrem com as 100 mais recentes; "Ver anteriores" traz mais 100. */
export const PAGINA_MENSAGENS = 100;

/** Quantas mensagens mostrar, pelo `?ver=` da URL (100, 200, 300… até 5000). */
export function quantasVer(v: unknown) {
  const n = Math.round(Number(Array.isArray(v) ? v[0] : v));
  return Number.isFinite(n) && n > PAGINA_MENSAGENS
    ? Math.min(5000, Math.ceil(n / PAGINA_MENSAGENS) * PAGINA_MENSAGENS)
    : PAGINA_MENSAGENS;
}

/** As últimas `quantas` mensagens do contato e se existem mais antigas que essas. */
export async function historicoPaginado(
  db: Db,
  dono: Dono,
  contatoId: string,
  quantas = PAGINA_MENSAGENS,
) {
  const linhas = await historicoDoContato(db, dono, contatoId, quantas + 1);
  const temMais = linhas.length > quantas;
  return { mensagens: temMais ? linhas.slice(1) : linhas, temMais };
}

/** O contato é deste dono? (protege as ações de ligar/desligar) */
async function contatoDoDono(db: Db, dono: Dono, contatoId: string) {
  const [c] = await db
    .select()
    .from(contatos)
    .where(and(eq(contatos.id, contatoId), contatoDoDonoSql(dono)));
  if (!c) throw new Error("Contato não encontrado.");
  return c;
}

/** IA geral do dono: a da clínica (clinica_ia.ligada) ou a do recurso do Controle. */
export async function iaGeral(db: Db, dono: Dono): Promise<boolean> {
  if (dono.tipo === "clinica") {
    const [ia] = await db
      .select({ ligada: clinicaIa.ligada })
      .from(clinicaIa)
      .where(eq(clinicaIa.clinicaId, dono.id));
    return !!ia?.ligada;
  }
  const [r] = await db
    .select({ ligada: recursosControle.iaLigada })
    .from(recursosControle)
    .where(eq(recursosControle.id, dono.id));
  return !!r?.ligada;
}

/** Liga/desliga a IA só para um contato. Fica na Auditoria (quem mudou). */
export async function alternarIaContato(
  db: Db,
  adminId: string | null,
  dono: Dono,
  contatoId: string,
  ligada: boolean,
) {
  const c = await contatoDoDono(db, dono, contatoId);
  // ligar um contato que está fora de "Números que a IA responde" põe o número dele na lista (04/12/2026);
  // desligar não mexe na lista (tirar o último número liberaria todo mundo)
  const lista = await numerosDaIa(db, dono);
  const entraNaLista = ligada && foraDaLista(lista, c.telefone);
  if (c.iaLigada === ligada && !entraNaLista) return;
  if (entraNaLista)
    await db.update(clinicaIa).set({ numerosIa: [...lista, c.telefone.replace(/\D/g, "")] }).where(eq(clinicaIa.clinicaId, dono.id));
  await db
    .update(contatos)
    .set({ iaLigada: ligada })
    .where(eq(contatos.id, contatoId));
  await registrarAuditoria(db, {
    adminId,
    acao: ligada ? "ia.contato.ligar" : "ia.contato.desligar",
    alvo: contatoId,
    antes: { iaLigada: c.iaLigada },
    depois: { iaLigada: ligada, contato: c.nome ?? c.telefone, ...(entraNaLista ? { entrouNaLista: true } : {}) },
    sucesso: true,
  });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}

/** Liga/desliga a IA de um recurso do Controle. (Clínica: usa alternarIa, que exige prompt e modelo.) */
export async function alternarIaRecurso(
  db: Db,
  adminId: string | null,
  recursoId: string,
  ligada: boolean,
) {
  const [r] = await db
    .select()
    .from(recursosControle)
    .where(eq(recursosControle.id, recursoId));
  if (!r) throw new Error("Recurso não encontrado.");
  if (r.iaLigada === ligada) return;
  await db
    .update(recursosControle)
    .set({ iaLigada: ligada })
    .where(eq(recursosControle.id, recursoId));
  await registrarAuditoria(db, {
    adminId,
    acao: ligada ? "ia.recurso.ligar" : "ia.recurso.desligar",
    alvo: recursoId,
    antes: { iaLigada: r.iaLigada },
    depois: { iaLigada: ligada },
    sucesso: true,
  });
}

/** Recursos do Controle que podem ter conversas (grupos e instâncias), para escolher na tela. */
export function recursosComConversas(db: Db) {
  return db
    .select({
      id: recursosControle.id,
      nome: recursosControle.nome,
      tipo: recursosControle.tipo,
      iaLigada: recursosControle.iaLigada,
    })
    .from(recursosControle)
    .where(
      sql`${recursosControle.excluidoEm} is null and ${recursosControle.tipo} in ('grupo_whatsapp', 'instancia', 'grupo_telegram')`,
    )
    .orderBy(asc(recursosControle.criadoEm));
}

/** Tokens e custo da IA: de um contato ou grupo (todas as conversas dele) ou do cliente inteiro. Sem cliente (Controle), só com o contato. */
export async function gastoIaConversas(
  db: Db,
  clinicaId: string | null,
  contatoId?: string,
) {
  const [r] = await db
    .select({
      tokens: sql<number>`coalesce(sum(${gastosIa.tokensEntrada} + ${gastosIa.tokensSaida}), 0)::bigint`,
      lidos: sql<number>`coalesce(sum(${gastosIa.tokensEntrada}), 0)::bigint`,
      escritos: sql<number>`coalesce(sum(${gastosIa.tokensSaida}), 0)::bigint`,
      micro: sql<number>`coalesce(sum(${gastosIa.custoMicrodolares}), 0)::bigint`,
      respostas: sql<number>`count(*) filter (where ${gastosIa.tipo} = 'resposta')::int`,
    })
    // livro de gastos (03/12/2026): continua contando mesmo depois de apagar a conversa
    .from(gastosIa)
    .where(
      and(
        clinicaId ? eq(gastosIa.clinicaId, clinicaId) : undefined,
        contatoId ? eq(gastosIa.contatoId, contatoId) : clinicaId ? undefined : sql`false`,
      ),
    );
  return {
    tokens: Number(r?.tokens ?? 0),
    lidos: Number(r?.lidos ?? 0),
    escritos: Number(r?.escritos ?? 0),
    micro: Number(r?.micro ?? 0),
    respostas: Number(r?.respostas ?? 0),
  };
}
