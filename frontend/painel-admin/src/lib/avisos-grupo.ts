import { randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { auditoria, avisosGrupo, clinicaIa, clinicas, contatos, conversas, crmCliente, eventos, followupsIa, mensagens, recursosControle, respostasIa } from "@/db/schema";
import { diaParaData, somarDias } from "./agenda-datas";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { etapasDoCliente } from "./cliente/crm";
import { esperandoResposta } from "./cliente/relatorio";
import { reais, telefone as formatarTelefone } from "./formato";
import type { PessoaDoGrupo } from "./integracoes/evolution";
import type { N8n } from "./integracoes/n8n";
import { normalizarNumero } from "./regras";
import { textoAvisoReserva, type DadosReserva } from "./reservas";
import { frasesDoMotivo, inicioDoDia, lerConfigLimites, limitesDoCliente, pessoasAtendidasHoje, preencher, type ConfigLimites } from "./limites-plano";

/**
 * AVISOS DO ATENDIMENTO NUM GRUPO DO WHATSAPP (29/11/2026, pedido do Matheus). Cada grupo com a função
 * "avisos" e um CLIENTE escolhido recebe o que aconteceu no atendimento DAQUELE cliente (nunca de
 * outro). A cada rodada o painel olha o banco, monta o aviso e:
 *  1. reserva a vez em avisos_grupo (chave única: nunca avisa duas vezes, nem com o painel reiniciando);
 *  2. passa o texto pelo fluxo do grupo no n8n (que pode mudar ou barrar). Sem n8n, segue com o padrão;
 *  3. manda no grupo pelo número escolhido.
 * Só entra o que aconteceu DEPOIS de o grupo ser ligado (e nas últimas 6 h, se o painel ficou parado).
 */
export const TIPOS_AVISO = {
  contato_novo: { nome: "Novo contato atendido pela IA", explica: "A IA respondeu alguém pela primeira vez.", padrao: true },
  agendado: { nome: "Horário combinado pela IA", explica: "A IA combinou um dia e horário com o contato.", padrao: true },
  // 18/12/2026 (Rocks Pizzaria): desligado por padrão, para nenhum grupo antigo começar a receber sem querer.
  // Ligado em algum grupo do cliente, a IA passa a fazer reservas (src/lib/reservas.ts).
  reserva: { nome: "Reserva de mesa", explica: "A IA fechou, mudou ou cancelou uma reserva de mesa com o cliente (dia, pessoas, nome). Ligado, a IA deste cliente passa a fazer reservas.", padrao: false },
  pediu_humano: { nome: "Contato precisa da equipe (pediu uma pessoa ou a IA passou o assunto)", explica: "Pediu para falar com alguém, ou é algo que a IA não sabe responder ou não resolve: dúvida sem resposta, reclamação, show, parceria, mesa grande. Vem com a situação explicada.", padrao: true },
  humano_assumiu: { nome: "Equipe assumiu a conversa", explica: "Só com a IA ligada. Alguém respondeu pelo celular e a IA parou. Vem com resumo, jeito da pessoa, sugestão de mensagem e o código para ela voltar.", padrao: true },
  sem_resposta: { nome: "Contato esperando resposta", explica: "Só com a IA ligada. Ninguém respondeu depois do tempo escolhido abaixo.", padrao: true },
  followup_voltou: { nome: "Voltou depois do follow-up", explica: "O contato respondeu a mensagem de retomada da IA.", padrao: true },
  venda: { nome: "Venda marcada no CRM", explica: "O contato foi movido para a etapa de venda feita.", padrao: true },
  ia_erro: { nome: "A IA não conseguiu responder", explica: "Deu erro ao responder alguém.", padrao: true },
  resumo_dia: { nome: "Resumo do dia", explica: "Os números do dia, no horário escolhido abaixo.", padrao: true },
  limite_perto: { nome: "Limite do plano quase no fim", explica: "O dia chegou perto do limite de pessoas do plano (a porcentagem fica em Configurações → Planos e limites).", padrao: true },
  limite_atingido: { nome: "Limite do plano atingido", explica: "Uma pessoa ficou sem resposta da IA por causa do limite do plano: a IA mandou o recado e a conversa ficou para a equipe.", padrao: true },
} as const;
export type TipoAviso = keyof typeof TIPOS_AVISO;
const TODOS = Object.keys(TIPOS_AVISO) as TipoAviso[];

export type ConfigAvisos = { tipos: Record<TipoAviso, boolean>; minutosEspera: number; horaResumo: number; mostrarMensagem: boolean; pausarIa: boolean; desde: string | null; webhook: string | null; marcar: Marcado[] };
/** Quem o grupo marca com @ quando o aviso é urgente (23/12/2026, pedido do Matheus para a Rock's). */
export type Marcado = { nome: string; numero: string };
type Recurso = typeof recursosControle.$inferSelect;
type Bruta = { funcao?: string; clinicaId?: string; instancia?: string; avisos?: Partial<Omit<ConfigAvisos, "tipos">> & { tipos?: Partial<Record<TipoAviso, boolean>> } };
const bruta = (r: Pick<Recurso, "config">) => r.config as Bruta;

export function configAvisos(r: Pick<Recurso, "config">): ConfigAvisos {
  const a = bruta(r).avisos ?? {};
  return {
    tipos: Object.fromEntries(TODOS.map((t) => [t, a.tipos?.[t] ?? TIPOS_AVISO[t].padrao])) as Record<TipoAviso, boolean>,
    minutosEspera: a.minutosEspera ?? 30,
    horaResumo: a.horaResumo ?? 19,
    mostrarMensagem: a.mostrarMensagem ?? true,
    pausarIa: a.pausarIa ?? true,
    desde: a.desde ?? null,
    webhook: a.webhook ?? null,
    marcar: a.marcar ?? [],
  };
}

async function grupoPorId(db: Db, id: string) {
  const [g] = await db.select().from(recursosControle).where(and(eq(recursosControle.id, id), isNull(recursosControle.excluidoEm)));
  if (!g || g.tipo !== "grupo_whatsapp") throw new Error("Grupo não encontrado.");
  return g;
}
async function gravarAvisos(db: Db, g: Recurso, avisos: Partial<ConfigAvisos>) {
  const c = bruta(g);
  await db.update(recursosControle).set({ config: { ...c, avisos: { ...c.avisos, ...avisos } } }).where(eq(recursosControle.id, g.id));
  avisarTelaMudou();
}

/** "Ana, (15) 99999-0000", um por linha. Erro em português na primeira linha errada. */
export function lerMarcados(texto: string): Marcado[] {
  const l: Marcado[] = [];
  for (const linha of texto.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) {
    const m = linha.match(/^(.*?)[\s,;:–-]*(\+?\(?\d[\d\s().-]{8,})$/);
    const numero = m && normalizarNumero(m[2]);
    const nome = (m?.[1] ?? "").replace(/[*_~`@]/g, "").trim().slice(0, 60);
    if (!numero || !nome) throw new Error(`Não entendi "${linha}". Escreva o nome, uma vírgula e o número com DDD (ex.: Ana, 15 99999-0000).`);
    if (!l.some((x) => x.numero === numero)) l.push({ nome, numero });
  }
  if (l.length > 10) throw new Error("Dá para marcar até 10 pessoas.");
  return l;
}

export async function salvarConfigAvisos(db: Db, adminId: string | null, id: string, d: { tipos: string[]; minutosEspera: number; horaResumo: number; mostrarMensagem: boolean; pausarIa?: boolean; marcar?: string }) {
  if (!Number.isInteger(d.minutosEspera) || d.minutosEspera < 5 || d.minutosEspera > 1440) throw new Error("O tempo de espera vai de 5 a 1.440 minutos.");
  if (!Number.isInteger(d.horaResumo) || d.horaResumo < 0 || d.horaResumo > 23) throw new Error("A hora do resumo vai de 0 a 23.");
  const marcar = d.marcar === undefined ? undefined : lerMarcados(d.marcar);
  const g = await grupoPorId(db, id);
  const tipos = Object.fromEntries(TODOS.map((t) => [t, d.tipos.includes(t)])) as Record<TipoAviso, boolean>;
  await gravarAvisos(db, g, { tipos, minutosEspera: d.minutosEspera, horaResumo: d.horaResumo, mostrarMensagem: d.mostrarMensagem, pausarIa: d.pausarIa ?? true, ...(marcar ? { marcar } : {}) });
  await registrarAuditoria(db, { adminId, acao: "controle.grupo.avisos", alvo: id, depois: { ...d }, sucesso: true });
}

/** Este grupo quer este aviso deste cliente? (usado também por "humano assumiu") */
export function grupoQuer(r: Pick<Recurso, "config">, clinicaId: string, tipo: TipoAviso) {
  const c = bruta(r);
  const a = configAvisos(r);
  return c.funcao === "avisos" && !!c.clinicaId && c.clinicaId === clinicaId && !!a.desde && a.tipos[tipo];
}

/**
 * Desde quando a IA deste cliente está ligada (null = não está). 29/12/2026, caso do Rafael Modenuti:
 * com a IA desligada é a própria empresa que atende, então "esperando resposta" e "equipe assumiu" não
 * saem. A hora vem da Auditoria, para religar a IA não soltar um monte de aviso atrasado.
 */
export async function iaLigadaDesde(db: Db, clinicaId: string): Promise<Date | null> {
  const [ia] = await db.select({ modo: clinicaIa.modoResposta }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  if (ia?.modo !== "ia") return null;
  const [ligou] = await db
    .select({ em: auditoria.criadoEm })
    .from(auditoria)
    .where(
      or(
        and(eq(auditoria.acao, "ia.modo"), eq(auditoria.alvo, clinicaId), sql`${auditoria.depois}->>'modo' = 'ia'`),
        and(eq(auditoria.acao, "ia.religar_todas"), sql`${auditoria.depois}->'clientes' @> ${JSON.stringify([clinicaId])}::jsonb`),
      ),
    )
    .orderBy(desc(auditoria.criadoEm))
    .limit(1);
  return ligou?.em ?? new Date(0);
}

/** Última linha do aviso de "pediu uma pessoa": se a IA parou, como fazê-la voltar. */
async function linhaDaPausa(db: Db, conversaId: string | null) {
  const [cv] = conversaId ? await db.select({ ate: conversas.iaPausadaAte, codigo: conversas.iaPausaCodigo }).from(conversas).where(eq(conversas.id, conversaId)) : [];
  if (cv?.ate && cv.ate > new Date() && cv.codigo) return `A IA parou nesta conversa e o contato aguarda a resposta de vocês pelo WhatsApp da empresa. Para a IA voltar, responda aqui: *IA ${cv.codigo}*`;
  return "A IA avisou que vocês vão entrar em contato e segue tirando dúvidas até alguém responder. Quando vocês responderem pelo WhatsApp da empresa, ela para sozinha nesta conversa.";
}

/** Quando pedem uma pessoa, a IA para na conversa? Sim se algum grupo do cliente avisa isso e não desligou a opção. */
export async function pausaAoPedirHumano(db: Db, clinicaId: string) {
  const l = await db.select().from(recursosControle).where(and(eq(recursosControle.tipo, "grupo_whatsapp"), isNull(recursosControle.excluidoEm)));
  return l.some((r) => grupoQuer(r, clinicaId, "pediu_humano") && configAvisos(r).pausarIa);
}

/** Algum grupo deste cliente quer saber quando pedem uma pessoa? (só então a IA recebe a regra da marca) */
export async function querSinalDeEquipe(db: Db, clinicaId: string) {
  const l = await db.select({ config: recursosControle.config }).from(recursosControle).where(and(eq(recursosControle.tipo, "grupo_whatsapp"), isNull(recursosControle.excluidoEm)));
  return l.some((r) => grupoQuer(r, clinicaId, "pediu_humano"));
}

// ── n8n: pasta ("categoria") e fluxo do grupo ──

export const nomePastaGrupo = (nome: string) => `Grupo — ${nome}`;
export const nomeFluxoAvisos = (nome: string) => `Avisos — ${nome}`;

/**
 * Cria (ou reaproveita) a pasta e o fluxo do grupo e liga o fluxo. Pode rodar de novo à vontade: só
 * faz o que falta. Os IDs são gravados a cada passo, para uma falha no meio não criar repetido.
 */
export async function montarN8nDoGrupo(db: Db, n8n: N8n, adminId: string | null, id: string) {
  let g = await grupoPorId(db, id);
  if (bruta(g).funcao !== "avisos") throw new Error("Só grupos de avisos têm fluxo no n8n.");
  const projeto = await n8n.projetoId();
  let pasta = g.n8nPastaId;
  const pastas = await n8n.pastas(projeto);
  if (!pasta || !pastas.some((p) => p.id === pasta)) {
    pasta = pastas.find((p) => p.nome === nomePastaGrupo(g.nome))?.id ?? (await n8n.criarPasta(projeto, nomePastaGrupo(g.nome)));
    await db.update(recursosControle).set({ n8nPastaId: pasta }).where(eq(recursosControle.id, id));
  }
  let fluxo = g.n8nFluxoId;
  const existe = fluxo ? await n8n.fluxo(fluxo) : null;
  if (!existe || existe.arquivado) {
    const caminho = configAvisos(g).webhook ?? `syn-avisos-${randomBytes(16).toString("hex")}`;
    fluxo = await n8n.criarFluxoAvisos(nomeFluxoAvisos(g.nome), pasta, caminho);
    await db.update(recursosControle).set({ n8nFluxoId: fluxo }).where(eq(recursosControle.id, id));
    g = await grupoPorId(db, id);
    await gravarAvisos(db, g, { webhook: caminho });
  }
  await n8n.ativarFluxo(fluxo!);
  await registrarAuditoria(db, { adminId, acao: "controle.grupo.n8n", alvo: id, depois: { pasta, fluxo }, sucesso: true });
  return { pasta, fluxo: fluxo! };
}

/** Passa o aviso pelo fluxo. Devolve o texto (mudado ou não), null = o fluxo barrou; erro vai para cima. */
export type PassarPeloN8n = (caminho: string, corpo: { tipo: string; cliente: string; grupo: string; texto: string; dados: Record<string, unknown> }) => Promise<string | null>;

export function criarPassarPeloN8n(base: string, buscar: typeof fetch = fetch): PassarPeloN8n {
  const raiz = new URL(base).origin;
  return async (caminho, corpo) => {
    const r = await buscar(`${raiz}/webhook/${caminho}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (!r.ok) throw new Error(`o n8n respondeu erro ${r.status}`);
    const bruto = (await r.json()) as unknown;
    const d = (Array.isArray(bruto) ? bruto[0] : bruto) as { enviar?: unknown; texto?: unknown } | null;
    if (d?.enviar === false || d?.enviar === "false") return null;
    if (typeof d?.texto !== "string" || !d.texto.trim()) throw new Error("o fluxo não devolveu o campo texto");
    return d.texto.slice(0, 4_000);
  };
}

// ── montar os avisos ──

export type DepsAvisos = {
  enviar: (instancia: string, para: string, texto: string, marcados?: string[]) => Promise<unknown>;
  /** Quem está no grupo (para marcar com @). Sem isto, ninguém é marcado. */
  pessoas?: (instancia: string, grupo: string) => Promise<PessoaDoGrupo[]>;
  n8n: PassarPeloN8n | null; agora: () => Date };
/** lead_site*: avisos do grupo "Leads do site" (só da SYN, não aparecem na escolha do grupo do cliente). */
type Aviso = { tipo: TipoAviso | "lead_site" | "lead_site_lembrete" | "formulario"; chave: string; texto: string; dados: Record<string, unknown> };

const FUSO = { timeZone: "America/Sao_Paulo" } as const;
const hora = (d: Date) => d.toLocaleString("pt-BR", { ...FUSO, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const diaLocal = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
const horaLocal = (d: Date) => new Date(d.getTime() - 3 * 3600_000).getUTCHours();
/** Tira os sinais de formatação do WhatsApp: texto do contato não pode "desenhar" no aviso. */
const citar = (t: string) => `"${t.replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim().slice(0, 220)}"`;
const quem = (c: { nome: string | null; telefone: string }) => {
  const tel = formatarTelefone(c.telefone);
  const nome = (c.nome ?? "").replace(/[*_~`\r\n]/g, " ").trim();
  return nome ? `*${nome}* (${tel})` : `*${tel}*`;
};
const juntar = (...l: (string | null | false)[]) => l.filter((x): x is string => !!x).join("\n");

async function ultimaDoContato(db: Db, conversaId: string, ate?: Date) {
  const [m] = await db
    .select({ texto: mensagens.texto })
    .from(mensagens)
    .where(and(eq(mensagens.conversaId, conversaId), eq(mensagens.origem, "paciente"), ate ? lt(mensagens.criadaEm, new Date(ate.getTime() + 1)) : undefined))
    .orderBy(desc(mensagens.criadaEm))
    .limit(1);
  return m?.texto ?? null;
}

async function reunir(db: Db, g: Recurso, cfg: ConfigAvisos, clinicaId: string, cliente: string, desde: Date, agora: Date): Promise<Aviso[]> {
  const l: Aviso[] = [];
  const t = cfg.tipos;
  const titulo = (emoji: string, texto: string) => `${emoji} *${texto}* | ${cliente}`;
  const contato = { id: contatos.id, nome: contatos.nome, telefone: contatos.telefone };
  const fala = (txt: string | null) => (cfg.mostrarMensagem && txt ? `Mensagem: ${citar(txt)}` : null);

  if (t.contato_novo) {
    // a 1ª resposta da IA na vida deste contato caiu na janela
    const rs = await db
      .select({ ...contato, conversaId: conversas.id, primeira: sql<Date>`min(${respostasIa.criadoEm})`.mapWith((v) => new Date(v)) })
      .from(respostasIa)
      .innerJoin(conversas, eq(conversas.id, respostasIa.conversaId))
      .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
      .where(and(eq(respostasIa.clinicaId, clinicaId), eq(respostasIa.status, "respondida"), gte(respostasIa.criadoEm, desde), sql`not exists (select 1 from respostas_ia r2 join conversas c2 on c2.id = r2.conversa_id where c2.contato_id = "contatos"."id" and r2.status = 'respondida' and r2.criado_em < ${desde.toISOString()}::timestamptz)`))
      .groupBy(contatos.id, contatos.nome, contatos.telefone, conversas.id);
    for (const r of rs) {
      l.push({ tipo: "contato_novo", chave: `contato:${r.id}`, dados: { contato: r.nome, telefone: r.telefone }, texto: juntar(titulo("🆕", "Novo contato atendido pela IA"), `Contato: ${quem(r)}`, fala(await ultimaDoContato(db, r.conversaId, r.primeira)), `Quando: ${hora(r.primeira)}`) });
    }
  }

  // sem nenhum grupo que receba "pediu uma pessoa", os pedidos de mesa grande (o responsável
  // confirma) vão para o grupo de Reservas: antes não chegavam a ninguém (22/12/2026)
  const mesaAoResponsavel = t.pediu_humano || (t.reserva && !(await querSinalDeEquipe(db, clinicaId)));
  const tipoMesa = t.pediu_humano ? ("pediu_humano" as const) : ("reserva" as const);
  if (t.agendado || mesaAoResponsavel) {
    const evs = await db
      .select({ ...contato, eventoId: eventos.id, tipo: eventos.tipo, dados: eventos.dados, em: eventos.criadoEm, conversaId: conversas.id })
      .from(eventos)
      .innerJoin(conversas, eq(conversas.id, eventos.conversaId))
      .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
      .where(and(eq(eventos.clinicaId, clinicaId), eq(conversas.clinicaId, clinicaId), inArray(eventos.tipo, ["agendamento", "transferencia"]), gte(eventos.criadoEm, desde)));
    for (const e of evs) {
      const d = e.dados as { quando?: string; servico?: string; motivo?: string; origem?: string; mesaGrande?: { quando: string; pessoas: number; nome: string; obs?: string; livres?: number } };
      if (e.tipo === "agendamento" && t.agendado) {
        l.push({ tipo: "agendado", chave: `agenda:${e.eventoId}`, dados: { contato: e.nome, telefone: e.telefone, ...d }, texto: juntar(titulo("📅", "Horário combinado pela IA"), `Contato: ${quem(e)}`, d.quando ? `Quando: *${d.quando}*` : null, d.servico ? `Para: ${d.servico}` : null, "Confira e coloque na agenda.") });
      }
      // mesa grande (21/12/2026): a IA não reserva, o responsável confirma. Aviso próprio, com os dados do pedido
      if (e.tipo === "transferencia" && mesaAoResponsavel && d.origem === "ia" && d.mesaGrande) {
        const m = d.mesaGrande;
        l.push({ tipo: tipoMesa, chave: `pessoa:${e.eventoId}`, dados: { contato: e.nome, telefone: e.telefone, ...d }, texto: juntar(titulo("🍽️", m.livres ? "Pedido de reserva SEM LUGAR SUFICIENTE: o responsável precisa ver" : "Pedido de MESA GRANDE: o responsável precisa confirmar"), `Contato: ${quem(e)}`, `📅 ${m.quando}`, `👥 *${m.pessoas} pessoas*`, m.livres ? `⚠️ Nesse dia só ${m.livres === 1 ? "resta *1 lugar*" : `restam *${m.livres} lugares*`}` : null, m.nome ? `🙋 ${m.nome}` : null, m.obs ? `📝 ${m.obs}` : null, "A IA NÃO reservou: combine com o cliente e, se fechar, faça a reserva no painel (aba Reservas).") });
        continue;
      }
      if (e.tipo === "transferencia" && t.pediu_humano && d.origem === "ia") {
        l.push({ tipo: "pediu_humano", chave: `pessoa:${e.eventoId}`, dados: { contato: e.nome, telefone: e.telefone, ...d }, texto: juntar(titulo("🙋", "Contato precisa da equipe"), `Contato: ${quem(e)}`, d.motivo ? `📋 Situação: ${d.motivo}` : null, fala(await ultimaDoContato(db, e.conversaId, e.em)), await linhaDaPausa(db, e.conversaId)) });
      }
    }
  }

  if (t.reserva) {
    // reserva de mesa (18/12/2026): nova, alterada ou cancelada, cada uma um aviso só (vem da IA, da tela ou do grupo)
    const [ia] = await db.select({ fuso: clinicaIa.agendaFuso }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
    const rs = await db
      .select({ eventoId: eventos.id, dados: eventos.dados })
      .from(eventos)
      .where(and(eq(eventos.clinicaId, clinicaId), eq(eventos.tipo, "reserva"), gte(eventos.criadoEm, desde)))
      .orderBy(asc(eventos.criadoEm));
    for (const e of rs) {
      const d = e.dados as DadosReserva;
      l.push({ tipo: "reserva", chave: `reserva:${e.eventoId}`, dados: { ...d }, texto: textoAvisoReserva(d, { cliente, fuso: ia?.fuso, agora }) });
    }
  }

  if (t.followup_voltou) {
    const fs = await db
      .select({ ...contato, fid: followupsIa.id, conversaId: followupsIa.conversaId, volta: sql<Date | null>`(select min(m.criada_em) from mensagens m where m.conversa_id = "followups_ia"."conversa_id" and m.origem = 'paciente' and m.criada_em > "followups_ia"."criado_em")`.mapWith((v) => (v ? new Date(v) : null)) })
      .from(followupsIa)
      .innerJoin(conversas, eq(conversas.id, followupsIa.conversaId))
      .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
      .where(and(eq(followupsIa.clinicaId, clinicaId), eq(followupsIa.status, "enviado"), gte(followupsIa.criadoEm, new Date(agora.getTime() - 8 * 86_400_000))));
    for (const f of fs) {
      if (!f.volta || f.volta < desde) continue;
      l.push({ tipo: "followup_voltou", chave: `followup:${f.fid}`, dados: { contato: f.nome, telefone: f.telefone }, texto: juntar(titulo("🔁", "Voltou depois do follow-up"), `Contato: ${quem(f)}`, fala(await ultimaDoContato(db, f.conversaId, f.volta))) });
    }
  }

  if (t.venda) {
    const ganho = (await etapasDoCliente(db, clinicaId)).find((e) => e.tipo === "ganho")!;
    const vs = await db
      .select({ ...contato, valor: crmCliente.valorCentavos, interesse: crmCliente.interesse, em: crmCliente.etapaDesde })
      .from(crmCliente)
      .innerJoin(contatos, eq(contatos.id, crmCliente.contatoId))
      .where(and(eq(crmCliente.clinicaId, clinicaId), eq(crmCliente.etapa, ganho.chave), gte(crmCliente.etapaDesde, desde)));
    for (const v of vs) {
      l.push({ tipo: "venda", chave: `venda:${v.id}:${v.em.getTime()}`, dados: { contato: v.nome, telefone: v.telefone, valorCentavos: v.valor }, texto: juntar(titulo("✅", "Venda marcada no CRM"), `Contato: ${quem(v)}`, v.valor ? `Valor: *${reais(v.valor)}*` : null, v.interesse ? `Para: ${v.interesse}` : null) });
    }
  }

  if (t.ia_erro) {
    const es = await db
      .select({ ...contato, rid: respostasIa.id, conversaId: conversas.id, em: respostasIa.criadoEm })
      .from(respostasIa)
      .innerJoin(conversas, eq(conversas.id, respostasIa.conversaId))
      .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
      .where(and(eq(respostasIa.clinicaId, clinicaId), eq(respostasIa.status, "erro"), gte(respostasIa.criadoEm, desde)));
    const vistos = new Set<string>();
    for (const e of es) {
      // uma vez por hora por conversa (um erro repetido não enche o grupo)
      const chave = `erro:${e.conversaId}:${Math.floor(e.em.getTime() / 3_600_000)}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      l.push({ tipo: "ia_erro", chave, dados: { contato: e.nome, telefone: e.telefone }, texto: juntar(titulo("⚠️", "A IA não conseguiu responder"), `Contato: ${quem(e)}`, fala(await ultimaDoContato(db, e.conversaId, e.em)), "Responda pelo WhatsApp da empresa.") });
    }
  }

  const iaDesde = t.sem_resposta ? await iaLigadaDesde(db, clinicaId) : null;
  if (iaDesde) {
    const limite = new Date(agora.getTime() - cfg.minutosEspera * 60_000);
    for (const e of await esperandoResposta(db, clinicaId, agora, cfg.minutosEspera)) {
      if (e.em > limite || e.em < desde || e.em < iaDesde) continue;
      l.push({ tipo: "sem_resposta", chave: `espera:${e.contatoId}:${e.em.getTime()}`, dados: { contato: e.nome, telefone: e.telefone }, texto: juntar(titulo("⏳", `Esperando resposta há ${cfg.minutosEspera} min`), `Contato: ${quem(e)}`, `Última mensagem: ${hora(e.em)}`) });
    }
  }

  if (t.limite_perto || t.limite_atingido) l.push(...(await avisosDeLimite(db, clinicaId, cliente, desde, agora, { perto: t.limite_perto, atingido: t.limite_atingido })));

  if (t.resumo_dia && horaLocal(agora) >= cfg.horaResumo) {
    const dia = diaLocal(agora);
    // não manda o resumo de um dia em que o grupo foi ligado depois da hora do resumo
    if (!cfg.desde || diaLocal(new Date(cfg.desde)) !== dia || horaLocal(new Date(cfg.desde)) < cfg.horaResumo) {
      l.push({ tipo: "resumo_dia", chave: `resumo:${dia}`, dados: { dia }, texto: await textoResumo(db, clinicaId, cliente, dia) });
    }
  }
  return l;
}

/**
 * Avisos do limite do plano (04/12/2026): "está acabando" (uma vez por dia, ao passar da porcentagem
 * escolhida) e "acabou" (a cada pessoa que ficou para a equipe). Os textos vêm de Configurações →
 * Planos e limites. Usado pelo grupo do cliente e pelo grupo da SYN (todos os clientes).
 */
async function avisosDeLimite(db: Db, clinicaId: string, cliente: string, desde: Date, agora: Date, quer: { perto: boolean; atingido: boolean }, cfgLimites?: ConfigLimites): Promise<Aviso[]> {
  const cfg = cfgLimites ?? (await lerConfigLimites(db));
  const lim = await limitesDoCliente(db, clinicaId, cfg);
  if (lim.semLimite) return [];
  const l: Aviso[] = [];
  if (quer.perto && lim.contatosDia > 0) {
    const usados = await pessoasAtendidasHoje(db, clinicaId, agora);
    if (usados >= Math.ceil((lim.contatosDia * cfg.avisarEm) / 100)) {
      l.push({ tipo: "limite_perto", chave: `limite_perto:${clinicaId}:${diaLocal(agora)}`, dados: { plano: lim.plano, usados, limite: lim.contatosDia }, texto: preencher(cfg.textoPerto, { cliente, plano: lim.plano, usados, limite: lim.contatosDia }) });
    }
  }
  if (quer.atingido) {
    const desdeHoje = new Date(Math.max(desde.getTime(), inicioDoDia(agora).getTime()));
    const evs = await db
      .select({ id: contatos.id, nome: contatos.nome, telefone: contatos.telefone, eventoId: eventos.id, dados: eventos.dados })
      .from(eventos)
      .innerJoin(conversas, eq(conversas.id, eventos.conversaId))
      .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
      .where(and(eq(eventos.clinicaId, clinicaId), eq(eventos.tipo, "limite_plano"), gte(eventos.criadoEm, desdeHoje)));
    for (const e of evs) {
      const d = e.dados as { motivo?: string; usados?: number; limite?: number; plano?: string };
      const usados = d.usados ?? 0;
      const limite = d.limite ?? 0;
      l.push({ tipo: "limite_atingido", chave: `limite:${e.eventoId}`, dados: { contato: e.nome, telefone: e.telefone, ...d }, texto: preencher(cfg.textoAtingido, { cliente, plano: d.plano ?? lim.plano, motivo: frasesDoMotivo(d.motivo ?? "pessoas", usados, limite), contato: quem(e), usados, limite }) });
    }
  }
  return l;
}

async function textoResumo(db: Db, clinicaId: string, cliente: string, dia: string) {
  const de = diaParaData(dia)!;
  const ate = diaParaData(somarDias(dia, 1))!;
  const [m] = await db
    .select({
      recebidas: sql<number>`count(*) filter (where ${mensagens.origem} = 'paciente')`.mapWith(Number),
      ia: sql<number>`count(*) filter (where ${mensagens.origem} = 'ia')`.mapWith(Number),
      equipe: sql<number>`count(*) filter (where ${mensagens.origem} = 'humano')`.mapWith(Number),
      pessoas: sql<number>`count(distinct ${conversas.contatoId}) filter (where ${mensagens.origem} = 'paciente')`.mapWith(Number),
    })
    .from(mensagens)
    .innerJoin(conversas, eq(conversas.id, mensagens.conversaId))
    .where(and(eq(mensagens.clinicaId, clinicaId), gte(mensagens.criadaEm, de), lt(mensagens.criadaEm, ate)));
  const [{ n: agenda }] = await db.select({ n: count() }).from(eventos).where(and(eq(eventos.clinicaId, clinicaId), eq(eventos.tipo, "agendamento"), gte(eventos.criadoEm, de), lt(eventos.criadoEm, ate)));
  return juntar(
    `📊 *Resumo de ${dia.slice(8)}/${dia.slice(5, 7)}* | ${cliente}`,
    `Pessoas que falaram: *${m.pessoas}*`,
    `Mensagens recebidas: *${m.recebidas}*`,
    `Respostas da IA: *${m.ia}*`,
    `Respostas da equipe: *${m.equipe}*`,
    `Horários combinados: *${agenda}*`,
  );
}

// ── rodada ──

/** Janela para trás se o painel ficou parado (aviso velho não ajuda ninguém). */
const JANELA_MS = 6 * 3600_000;

export async function rodarAvisos(db: Db, deps: DepsAvisos): Promise<{ enviados: number; erros: number }> {
  const agora = deps.agora();
  const total = { enviados: 0, erros: 0 };
  const grupos = await db.select().from(recursosControle).where(and(eq(recursosControle.tipo, "grupo_whatsapp"), isNull(recursosControle.excluidoEm))).orderBy(asc(recursosControle.criadoEm));
  for (const g of grupos) {
    const c = bruta(g);
    if (c.funcao === "limites_syn" && c.instancia && g.whatsappGrupoId) {
      await rodarGrupoDaSyn(db, deps, g, c.instancia, agora, total);
      continue;
    }
    if (c.funcao === "leads_site" && c.instancia && g.whatsappGrupoId) {
      await rodarGrupoLeadsSite(db, deps, g, c.instancia, agora, total);
      continue;
    }
    if (c.funcao !== "avisos" || !c.clinicaId || !c.instancia || !g.whatsappGrupoId) continue;
    const [cl] = await db.select({ nome: clinicas.nome, excluida: clinicas.excluidaEm }).from(clinicas).where(eq(clinicas.id, c.clinicaId));
    if (!cl || cl.excluida) continue;
    const cfg = configAvisos(g);
    // grupo de antes desta função: fica calado até alguém salvar de novo em Controle → Grupos
    if (!cfg.desde) continue;
    const desde = new Date(Math.max(agora.getTime() - JANELA_MS, Date.parse(cfg.desde)));
    try {
      for (const a of await reunir(db, g, cfg, c.clinicaId, cl.nome, desde, agora)) {
        const r = await mandar(db, deps, g, cfg, c.instancia, c.clinicaId, cl.nome, a);
        if (r === "enviado") total.enviados++;
        if (r === "erro") total.erros++;
      }
    } catch (e) {
      console.error("[avisos do grupo]", g.nome, e instanceof Error ? e.message : e);
    }
  }
  if (total.enviados || total.erros) avisarTelaMudou();
  return total;
}

/** Grupo da SYN com os limites de TODOS os clientes (para oferecer o plano acima). */
async function rodarGrupoDaSyn(db: Db, deps: DepsAvisos, g: Recurso, instancia: string, agora: Date, total: { enviados: number; erros: number }) {
  const cfgAvisos = configAvisos(g);
  const desde = new Date(Math.max(agora.getTime() - JANELA_MS, Date.parse(cfgAvisos.desde ?? g.criadoEm.toISOString())));
  const cfg = await lerConfigLimites(db);
  const cls = await db.select({ id: clinicas.id, nome: clinicas.nome }).from(clinicas).where(isNull(clinicas.excluidaEm));
  for (const cl of cls) {
    try {
      for (const a of await avisosDeLimite(db, cl.id, cl.nome, desde, agora, { perto: true, atingido: true }, cfg)) {
        const r = await mandar(db, deps, g, cfgAvisos, instancia, cl.id, cl.nome, a);
        if (r === "enviado") total.enviados++;
        if (r === "erro") total.erros++;
      }
    } catch (e) {
      console.error("[avisos de limite da SYN]", cl.nome, e instanceof Error ? e.message : e);
    }
  }
}

/**
 * Grupo da SYN com os pedidos de contato do site (05/12/2026): aviso na hora e um lembrete se ninguém
 * chamar (src/lib/site/pedidos.ts). Só pedidos feitos depois de o grupo ser ligado e nas últimas 6 h.
 */
async function rodarGrupoLeadsSite(db: Db, deps: DepsAvisos, g: Recurso, instancia: string, agora: Date, total: { enviados: number; erros: number }) {
  const { MINUTOS_LEMBRETE_SITE, pedidosDoSiteDesde, textoLeadNovo, textoLembreteLead } = await import("./site/pedidos");
  const cfgAvisos = configAvisos(g);
  const desde = new Date(Math.max(agora.getTime() - JANELA_MS, g.criadoEm.getTime()));
  try {
    for (const p of await pedidosDoSiteDesde(db, desde)) {
      const dados = { contatoId: p.contatoId, nome: p.nome, negocio: p.negocio, whatsapp: p.whatsapp, interesse: p.interesse };
      const avisos: Aviso[] = [{ tipo: "lead_site", chave: `site:${p.tarefaId}`, dados, texto: textoLeadNovo(p) }];
      if (!p.concluida && agora.getTime() - p.desde.getTime() >= MINUTOS_LEMBRETE_SITE * 60_000) {
        avisos.push({ tipo: "lead_site_lembrete", chave: `site-lembrete:${p.tarefaId}`, dados, texto: textoLembreteLead(p, agora) });
      }
      for (const a of avisos) {
        const r = await mandar(db, deps, g, cfgAvisos, instancia, null, "SYN", a);
        if (r === "enviado") total.enviados++;
        if (r === "erro") total.erros++;
      }
    }
  } catch (e) {
    console.error("[avisos de leads do site]", g.nome, e instanceof Error ? e.message : e);
  }
}

/** Logo depois de um pedido do site: avisa já nos grupos "Leads do site", sem esperar a rodada de 30 s. */
export async function avisarLeadsDoSiteAgora(db: Db, deps: DepsAvisos): Promise<void> {
  const agora = deps.agora();
  const total = { enviados: 0, erros: 0 };
  const grupos = await db.select().from(recursosControle).where(and(eq(recursosControle.tipo, "grupo_whatsapp"), isNull(recursosControle.excluidoEm)));
  for (const g of grupos) {
    const c = bruta(g);
    if (c.funcao === "leads_site" && c.instancia && g.whatsappGrupoId) await rodarGrupoLeadsSite(db, deps, g, c.instancia, agora, total);
  }
  if (total.enviados || total.erros) avisarTelaMudou();
}

/** Precisa de alguém olhando logo? Reserva nova é rotina; mudada ou cancelada pelo cliente, não. */
export function avisoUrgente(a: Pick<Aviso, "tipo" | "dados">): boolean {
  if (a.dados.teste === true) return a.tipo === "contato_novo"; // o botão "Mandar aviso de teste"; reserva de teste não
  if (a.tipo === "pediu_humano" || a.tipo === "ia_erro" || a.tipo === "sem_resposta" || a.dados.mesaGrande) return true;
  if (a.tipo !== "reserva" || !a.dados.porIa) return false;
  const d = a.dados as unknown as DadosReserva;
  // só a observação mudou (ex.: cadeirinha): vai o aviso, sem marcar ninguém
  return d.acao === "cancelada" || (d.acao === "alterada" && (d.antes?.inicio !== d.inicio || d.antes?.pessoas !== d.pessoas));
}

/** Mesmo celular? Compara DDD + 8 últimos (o WhatsApp às vezes guarda sem o 9). */
const mesmoCelular = (a: string, b: string) => a.slice(0, 4) === b.slice(0, 4) && a.slice(-8) === b.slice(-8);

/** A linha com o nome e o @ de cada responsável ("👀 Ana @5515… · Beto @5511…", 27/12/2026) e os endereços para o WhatsApp avisar cada um. Só marca quem está mesmo no grupo. */
async function marcacao(deps: DepsAvisos, cfg: ConfigAvisos, instancia: string, grupo: string) {
  if (!cfg.marcar.length || !deps.pessoas) return null;
  let pessoas: PessoaDoGrupo[];
  try {
    pessoas = await deps.pessoas(instancia, grupo);
  } catch {
    // o aviso não pode depender disto: marca pelo número
    pessoas = cfg.marcar.map((m) => ({ id: `${m.numero}@s.whatsapp.net`, telefone: m.numero }));
  }
  const ids: string[] = [];
  const nomes: string[] = [];
  const fora: string[] = [];
  for (const m of cfg.marcar) {
    const p = pessoas.find((x) => x.telefone && mesmoCelular(x.telefone, m.numero));
    if (p) {
      ids.push(p.id);
      nomes.push(`${m.nome} @${p.id.split(/[@:]/)[0]}`);
    } else fora.push(m.nome);
  }
  return {
    ids,
    linha: nomes.length ? `👀 ${nomes.join(" · ")}` : "",
    detalhe: fora.length ? `Não marquei ${fora.join(", ")}: não achei no grupo.` : null,
  };
}

async function mandar(db: Db, deps: DepsAvisos, g: Recurso, cfg: ConfigAvisos, instancia: string, clinicaId: string | null, cliente: string, a: Aviso): Promise<"enviado" | "silenciado" | "erro" | "repetido"> {
  let [vez] = await db.insert(avisosGrupo).values({ recursoId: g.id, clinicaId, tipo: a.tipo, chave: a.chave, texto: a.texto, criadoEm: deps.agora() }).onConflictDoNothing().returning({ id: avisosGrupo.id });
  // reserva de mesa "não pode errar" (18/12/2026): se não saiu (WhatsApp fora do ar etc.), tenta de novo a
  // cada rodada por até 2 h. Só pega a linha que ainda está com erro, então nunca manda duas vezes.
  if (!vez && (a.tipo === "reserva" || a.dados.mesaGrande)) {
    [vez] = await db
      .update(avisosGrupo)
      .set({ status: "enviando" })
      .where(and(eq(avisosGrupo.recursoId, g.id), eq(avisosGrupo.chave, a.chave), eq(avisosGrupo.status, "erro"), gte(avisosGrupo.criadoEm, new Date(deps.agora().getTime() - 2 * 3600_000))))
      .returning({ id: avisosGrupo.id });
  }
  if (!vez) return "repetido";
  const fechar = (d: Partial<typeof avisosGrupo.$inferInsert>) => db.update(avisosGrupo).set(d).where(eq(avisosGrupo.id, vez.id));
  let texto: string | null = a.texto;
  let via = "painel";
  let detalhe: string | null = null;
  if (cfg.webhook && deps.n8n) {
    try {
      texto = await deps.n8n(cfg.webhook, { tipo: a.tipo, cliente, grupo: g.nome, texto: a.texto, dados: a.dados });
      via = "n8n";
    } catch (e) {
      detalhe = `O n8n não respondeu (${e instanceof Error ? e.message : "erro"}); mandei direto.`;
    }
  }
  if (texto === null) {
    await fechar({ status: "silenciado", via, detalhe: "O fluxo do n8n escolheu não mandar." });
    return "silenciado";
  }
  const marca = avisoUrgente(a) ? await marcacao(deps, cfg, instancia, g.whatsappGrupoId!) : null;
  if (marca?.linha) texto = `${texto}\n\n${marca.linha}`;
  if (marca?.detalhe) detalhe = [detalhe, marca.detalhe].filter(Boolean).join(" ");
  try {
    if (marca?.ids.length) await deps.enviar(instancia, g.whatsappGrupoId!, texto, marca.ids);
    else await deps.enviar(instancia, g.whatsappGrupoId!, texto);
    await fechar({ status: "enviado", via, texto, detalhe });
    return "enviado";
  } catch (e) {
    await fechar({ status: "erro", via, texto, detalhe: (e instanceof Error ? e.message : "erro ao enviar").slice(0, 300) });
    return "erro";
  }
}

/**
 * Formulário respondido (09/12/2026, pedido do Matheus): quando o cliente envia as respostas, os
 * grupos da SYN com a função "Formulários respondidos" recebem o aviso, uma vez por envio.
 */
export async function avisarFormularioRespondido(db: Db, deps: DepsAvisos, clinicaId: string, d: { quem: string; feitas: number; total: number; quando: string; qual?: "geral" | "agenda" }) {
  const agenda = d.qual === "agenda";
  const [cli] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, clinicaId));
  if (!cli) return 0;
  const grupos = await db.select().from(recursosControle).where(and(eq(recursosControle.tipo, "grupo_whatsapp"), isNull(recursosControle.excluidoEm)));
  let enviados = 0;
  for (const g of grupos) {
    const c = bruta(g);
    if (c.funcao !== "formularios_syn" || !c.instancia || !g.whatsappGrupoId) continue;
    const r = await mandar(db, deps, g, configAvisos(g), c.instancia, clinicaId, cli.nome, {
      tipo: "formulario",
      chave: `${agenda ? "formulario-agenda" : "formulario"}:${clinicaId}:${d.quando}`,
      dados: { ...d },
      texto: juntar(
        agenda ? `📅 *Ficha da agenda respondida* | ${cli.nome}` : `📝 *Formulário respondido* | ${cli.nome}`,
        `Respondido por: *${d.quem}*`,
        `Perguntas respondidas: *${d.feitas} de ${d.total}*`,
        `Ver as respostas: https://admin.syngroup.online/clinicas/${clinicaId}/${agenda ? "agenda" : "formulario"}`,
      ),
    });
    if (r === "enviado") enviados++;
  }
  if (enviados) avisarTelaMudou();
  return enviados;
}

/** Manda um aviso de teste no grupo, pelo mesmo caminho dos de verdade (n8n e WhatsApp). */
export async function avisoDeTeste(db: Db, deps: DepsAvisos, id: string) {
  const g = await grupoPorId(db, id);
  const c = bruta(g);
  if (c.funcao !== "avisos" || !c.clinicaId) throw new Error("Escolha a função “Avisos do atendimento” e o cliente antes de testar.");
  if (!c.instancia || !g.whatsappGrupoId) throw new Error("Este grupo não tem um número para falar.");
  const [cl] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, c.clinicaId));
  const r = await mandar(db, deps, g, configAvisos(g), c.instancia, c.clinicaId, cl?.nome ?? "cliente", {
    tipo: "contato_novo",
    chave: `teste:${deps.agora().getTime()}`,
    texto: `🔔 *Teste de avisos* | ${cl?.nome ?? "cliente"}\nEste grupo está pronto para receber os avisos do atendimento.`,
    dados: { teste: true },
  });
  const [l] = await db.select().from(avisosGrupo).where(eq(avisosGrupo.recursoId, id)).orderBy(desc(avisosGrupo.criadoEm)).limit(1);
  if (r === "erro") throw new Error(l?.detalhe ?? "Não deu para mandar.");
  return { via: l?.via ?? "painel", silenciado: r === "silenciado", detalhe: l?.detalhe ?? null };
}

export function ultimosAvisos(db: Db, id: string, limite = 6) {
  return db.select().from(avisosGrupo).where(eq(avisosGrupo.recursoId, id)).orderBy(desc(avisosGrupo.criadoEm)).limit(limite);
}
