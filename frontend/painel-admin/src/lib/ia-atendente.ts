import { and, asc, desc, eq, gt, inArray, isNotNull, lte, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  clinicaIa,
  clinicaRegras,
  clinicas,
  clinicaWhatsapp,
  contatos,
  conversas,
  custosIa,
  followupsIa,
  mensagens,
  preferencias,
  respostasIa,
  type Horarios, eventos } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { avancarSozinho } from "./cliente/crm";
import { extrairSinais } from "./sinais-ia";
import { registrarAuditoria } from "./auditoria";
import { custoUsd, modeloDaTabela } from "./ia-modelos";
import type { Evolution } from "./integracoes/evolution";
import { mesmoNumero } from "./numero-clinica";
import { anotarEnvioDaIa } from "./envios-ia";
import { esquecerAgenda, lerInicio, quandoLegivel } from "./agenda-ia";

/** Cria o horário combinado na agenda do cliente (trocável nos testes). */
export type CriarEvento = (db: Db, calendario: string, e: { titulo: string; inicio: Date; fim: Date; descricao: string }) => Promise<string>;
const criarEventoGoogle: CriarEvento = async (db, calendario, e) => (await import("./integracoes/google")).criarEventoNaAgenda(db, calendario, e);
import { humanoAssumiu } from "./pausa-humana";
import { pausaAoPedirHumano } from "./avisos-grupo";
import { montarSistema } from "./ia-contexto";
import { montarPedidoIa, type ClienteIa, type FalaSimulada } from "./simulador";

/**
 * ATENDENTE DE IA DO PAINEL (23/11/2026): é quem responde no WhatsApp quando o cliente está no
 * modo IA. As mensagens chegam direto no painel (src/lib/whatsapp-entrada.ts) e ficam gravadas;
 * a cada 2 s o painel olha as mensagens novas de clientes no modo IA e, passados os segundos de
 * espera escolhidos na aba IA, responde com a Claude, usando EXATAMENTE o mesmo pedido do
 * simulador (prompt publicado + modelo, nada acrescentado). O que se vê no simulador é o que o
 * contato recebe. No histórico, só entram as respostas que a própria IA do painel deu (as
 * respostas automáticas antigas do n8n ficam de fora, para a IA não imitar).
 *
 * Regras (as mesmas do contrato com o n8n): resposta ligada para o contato, número fora dos
 * ignorados, dentro do horário, sem alguém da empresa respondendo pelo celular há pouco
 * (pausa humana), gasto abaixo do limite; nunca em grupo. Cada mensagem vira uma linha em
 * `respostas_ia` (impede responder duas vezes e guarda o motivo quando não respondeu).
 */
export const JANELA_MIN = 10;
/** Espera padrão (o cliente escolhe na aba IA): o contato para de digitar e vira uma resposta só. */
export const ESPERA_PADRAO_S = 5;
/** Limites da espera escolhida na aba IA. */
export const ESPERA_MIN_S = 0;
export const ESPERA_MAX_S = 300;

export type DepsAtendente = {
  evo: () => Promise<Evolution>;
  claude: (apiKey: string) => ClienteIa;
  chave: (db: Db) => Promise<string | undefined>;
  agora: () => Date;
  /** Cria o horário combinado na agenda do cliente (padrão: Google). */
  criarEvento?: CriarEvento;
};

const FUSO_MS = 3 * 3600_000; // Brasília, UTC−3
const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;

/** Dentro do horário de atendimento? Sem horário configurado nenhum = sempre aberto. */
export function dentroDoHorario(horarios: Partial<Horarios>, agora: Date): boolean {
  const configurado = Object.values(horarios).some((faixas) => (faixas ?? []).length > 0);
  if (!configurado) return true;
  const local = new Date(agora.getTime() - FUSO_MS);
  const dia = DIAS_SEMANA[local.getUTCDay()];
  const hhmm = `${String(local.getUTCHours()).padStart(2, "0")}:${String(local.getUTCMinutes()).padStart(2, "0")}`;
  return (horarios[dia] ?? []).some(([abre, fecha]) => hhmm >= abre && hhmm < fecha);
}

/** Zera o gasto quando vira o mês (o painel cuida sozinho; não depende do n8n). */
async function virarMesSePreciso(db: Db, agora: Date) {
  const mes = new Date(agora.getTime() - FUSO_MS).toISOString().slice(0, 7);
  const [p] = await db.select().from(preferencias).where(eq(preferencias.chave, "ia.mes_do_gasto"));
  if (p?.valor === mes) return;
  if (p) await db.update(clinicaIa).set({ gastoMesCentavos: 0, gastoMesMicrodolares: 0 });
  await db
    .insert(preferencias)
    .values({ chave: "ia.mes_do_gasto", valor: mes })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: mes, atualizadoEm: new Date() } });
}

async function cotacao(db: Db): Promise<number> {
  const [p] = await db.select().from(preferencias).where(eq(preferencias.chave, "ia.cotacao_dolar"));
  const v = Number(p?.valor);
  return Number.isFinite(v) && v > 0 ? v : 5.5;
}

/**
 * Soma o custo de uma chamada da IA no gasto do cliente: exato em milionésimos de dólar no mês e,
 * no financeiro (custos_ia), em reais sem perder centavos. Usado pelo atendente e pelo follow-up.
 */
export async function contarCusto(db: Db, clinicaId: string, micro: number) {
  if (micro <= 0) return;
  const [ia] = await db
    .select({ gasto: clinicaIa.gastoMesMicrodolares, pendente: clinicaIa.custoPendenteMicroreais })
    .from(clinicaIa)
    .where(eq(clinicaIa.clinicaId, clinicaId));
  if (!ia) return;
  const gastoMicro = ia.gasto + micro;
  const pendenteReais = ia.pendente + Math.round(micro * (await cotacao(db)));
  const centavosReais = Math.floor(pendenteReais / 10_000);
  await db
    .update(clinicaIa)
    .set({
      gastoMesMicrodolares: gastoMicro,
      gastoMesCentavos: Math.floor(gastoMicro / 10_000),
      custoPendenteMicroreais: pendenteReais - centavosReais * 10_000,
    })
    .where(eq(clinicaIa.clinicaId, clinicaId));
  if (centavosReais > 0) await db.insert(custosIa).values({ clinicaId, centavos: centavosReais });
}

type Pendente = { id: string; conversaId: string; clinicaId: string; criadaEm: Date; espera: number };

/** Uma rodada: responde o que tiver para responder. Devolve quantas respondeu e pulou. */
export async function rodarAtendente(db: Db, deps: DepsAtendente): Promise<{ respondidas: number; puladas: number; erros: number }> {
  const agora = deps.agora();
  await virarMesSePreciso(db, agora);
  const desde = new Date(agora.getTime() - (JANELA_MIN * 60 + ESPERA_MAX_S) * 1000);

  // mensagens de contatos, recentes, de clientes no modo IA, que o atendente ainda não viu
  const candidatas = await db
    .select({ id: mensagens.id, conversaId: mensagens.conversaId, clinicaId: mensagens.clinicaId, criadaEm: mensagens.criadaEm, espera: clinicaIa.esperaSegundos })
    .from(mensagens)
    .innerJoin(clinicaIa, eq(clinicaIa.clinicaId, mensagens.clinicaId))
    .where(
      and(
        isNotNull(mensagens.clinicaId),
        eq(mensagens.direcao, "entrada"),
        eq(mensagens.origem, "paciente"),
        gt(mensagens.criadaEm, desde),
        eq(clinicaIa.modoResposta, "ia"),
        sql`not exists (select 1 from ${respostasIa} r where r.mensagem_id = ${mensagens.id})`,
      ),
    )
    .orderBy(asc(mensagens.criadaEm));

  const porConversa = new Map<string, Pendente[]>();
  for (const c of candidatas) {
    const lista = porConversa.get(c.conversaId) ?? [];
    lista.push(c as Pendente);
    porConversa.set(c.conversaId, lista);
  }

  const total = { respondidas: 0, puladas: 0, erros: 0 };
  for (const [, pendentes] of porConversa) {
    const ultima = pendentes.at(-1)!;
    // espera os segundos escolhidos na aba IA (o contato pode mandar mais): responde tudo de uma vez
    if (agora.getTime() - ultima.criadaEm.getTime() < ultima.espera * 1000) continue;
    const r = await atenderConversa(db, deps, pendentes, agora);
    total[r]++;
  }
  if (total.respondidas || total.puladas || total.erros) avisarTelaMudou();
  return total;
}

async function atenderConversa(db: Db, deps: DepsAtendente, pendentes: Pendente[], agora: Date): Promise<"respondidas" | "puladas" | "erros"> {
  const ultima = pendentes.at(-1)!;
  // "pega" as mensagens (se duas rodadas se cruzarem, só uma responde)
  const pegas = await db
    .insert(respostasIa)
    .values(pendentes.map((p) => ({ mensagemId: p.id, clinicaId: p.clinicaId, conversaId: p.conversaId, status: "processando" as const })))
    .onConflictDoNothing({ target: respostasIa.mensagemId })
    .returning({ mensagemId: respostasIa.mensagemId });
  if (!pegas.some((p) => p.mensagemId === ultima.id)) return "puladas";

  const marcar = async (
    status: "respondida" | "pulada" | "erro",
    campos: { motivo?: string; resposta?: string; modelo?: string; custo?: number; entrada?: number; saida?: number; respostaMensagemId?: string | null } = {},
  ) => {
    await db
      .update(respostasIa)
      .set({
        status,
        motivo: campos.motivo ?? null,
        resposta: campos.resposta ?? null,
        modelo: campos.modelo ?? null,
        custoMicrodolares: campos.custo ?? 0,
        tokensEntrada: campos.entrada ?? 0,
        tokensSaida: campos.saida ?? 0,
        respostaMensagemId: campos.respostaMensagemId ?? null,
      })
      .where(eq(respostasIa.mensagemId, ultima.id));
    const outras = pendentes.slice(0, -1).map((p) => p.id);
    if (outras.length) {
      await db
        .update(respostasIa)
        .set({ status: status === "respondida" ? "agrupada" : status, motivo: campos.motivo ?? null })
        .where(inArray(respostasIa.mensagemId, outras));
    }
  };
  const pular = async (motivo: string) => {
    await marcar("pulada", { motivo });
    return "puladas" as const;
  };

  const [l] = await db
    .select({ c: clinicas, ia: clinicaIa, w: clinicaWhatsapp, regras: clinicaRegras, contato: contatos, cv: conversas })
    .from(conversas)
    .innerJoin(clinicas, eq(clinicas.id, conversas.clinicaId))
    .innerJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id))
    .innerJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .leftJoin(clinicaRegras, eq(clinicaRegras.clinicaId, clinicas.id))
    .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
    .where(eq(conversas.id, ultima.conversaId));
  if (!l) return pular("conversa não encontrada");

  if (l.ia.modoResposta !== "ia") return pular("o cliente não está no modo IA");
  if (l.c.excluidaEm) return pular("cliente na lixeira");
  if (l.c.status === "pausada") return pular("cliente pausado");
  if (!l.w.instancia || l.w.status !== "conectado") return pular("o cliente não tem WhatsApp conectado");
  if (l.contato.telefone.endsWith("@g.us")) return pular("grupo: a IA não responde em grupo");
  if (!l.contato.iaLigada) return pular("resposta desligada para este contato");
  if ((l.regras?.numerosIgnorados ?? []).some((n) => mesmoNumero(n, l.contato.telefone))) return pular("número na lista de ignorados");
  if (l.ia.numerosIa.length && !l.ia.numerosIa.some((n) => mesmoNumero(n, l.contato.telefone))) {
    return pular("fora da lista de números que a IA responde");
  }
  if (!l.regras?.responderForaHorario && !dentroDoHorario(l.regras?.horarios ?? {}, agora)) return pular("fora do horário de atendimento");
  // humano assumiu: alguém da empresa respondeu pelo celular (a IA volta em 12 h, com o código no
  // grupo de alertas ou pelo botão em Conversas)
  if (l.cv.iaPausadaAte && l.cv.iaPausadaAte > agora) {
    return pular(`pausa humana: alguém da empresa assumiu a conversa (a IA volta às ${l.cv.iaPausadaAte.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })})`);
  }
  if (!modeloDaTabela(l.ia.modelo)) return pular("modelo da IA não escolhido");
  if (l.ia.limiteMensalCentavos > 0 && l.ia.gastoMesCentavos >= l.ia.limiteMensalCentavos) {
    await db.update(clinicaIa).set({ modoResposta: "desligado", ligada: false }).where(eq(clinicaIa.clinicaId, l.c.id));
    await registrarAuditoria(db, { adminId: null, acao: "ia.limite", alvo: l.c.id, depois: { limite: l.ia.limiteMensalCentavos }, sucesso: true });
    return pular("limite de gasto do mês atingido: a IA foi desligada");
  }
  const chave = await deps.chave(db);
  if (!chave) return pular("falta a chave da Anthropic em Configurações → APIs");

  try {
    // as últimas 30 mensagens da conversa: contato → "user", IA/equipe → "assistant". Respostas
    // automáticas que NÃO foram dadas pela IA do painel (a mensagem fixa antiga do n8n) ficam de fora.
    const daIa = new Set(
      (
        await db
          .select({ r: respostasIa.resposta })
          .from(respostasIa)
          .where(and(eq(respostasIa.conversaId, ultima.conversaId), eq(respostasIa.status, "respondida")))
      ).map((x) => (x.r ?? "").trim()),
    );
    // os follow-ups da IA (25/11/2026) também são falas dela
    for (const f of await db
      .select({ t: followupsIa.texto })
      .from(followupsIa)
      .where(and(eq(followupsIa.conversaId, ultima.conversaId), eq(followupsIa.status, "enviado")))) {
      if (f.t) daIa.add(f.t.trim());
    }
    const ultimas = (
      await db
        .select({ origem: mensagens.origem, direcao: mensagens.direcao, texto: mensagens.texto, criadaEm: mensagens.criadaEm })
        .from(mensagens)
        // até a mensagem que está sendo respondida (ela é a última, a "nova")
        .where(and(eq(mensagens.conversaId, ultima.conversaId), lte(mensagens.criadaEm, ultima.criadaEm)))
        .orderBy(desc(mensagens.criadaEm))
        .limit(40)
    )
      .filter((m) => !(m.direcao === "saida" && m.origem === "ia" && !daIa.has(m.texto.trim())))
      .slice(0, 30)
      .reverse();
    const falas: FalaSimulada[] = ultimas.map((m) => ({ de: m.origem === "paciente" ? "cliente" : "ia", texto: m.texto, em: m.criadaEm.toISOString() }));
    const nova = falas.pop()!;
    const sistema = await montarSistema(db, l.c.id, l.ia.prompt, agora);
    const r = await deps.claude(chave).beta.messages.create(montarPedidoIa(l.ia.modelo, sistema, falas, nova.texto));
    if (r.stop_reason === "refusal") return pular("a IA se recusou a responder (filtro de segurança da Anthropic)");
    // a marca escondida (horário combinado, pediu uma pessoa) sai do texto ANTES de mandar ao contato
    const { texto, agendamento, equipe } = extrairSinais(r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
    if (!texto) return pular("a IA não escreveu nada");

    // "digitando…" proporcional ao tamanho da resposta (entre 1,5 s e 5 s)
    const atraso = Math.min(5_000, 1_500 + texto.length * 25);
    anotarEnvioDaIa(ultima.conversaId, texto); // a cópia que o WhatsApp devolve não é "humano assumiu"
    const idWhats = await (await deps.evo()).enviarTexto(l.w.instancia, l.contato.telefone, texto, atraso);
    // se o n8n já gravou esta mesma mensagem (veio pelo webhook antes), corrige a origem para "ia"
    // (senão contaria como alguém da empresa respondendo e ligaria a pausa humana)
    const [enviada] = await db
      .insert(mensagens)
      .values({ clinicaId: l.c.id, conversaId: ultima.conversaId, direcao: "saida", origem: "ia", texto, whatsappId: idWhats, criadaEm: deps.agora() })
      .onConflictDoUpdate({ target: mensagens.whatsappId, set: { origem: "ia" } })
      .returning({ id: mensagens.id });

    // custo: exato em milionésimos de dólar; o financeiro (custos_ia) em reais, sem perder centavos
    const micro = Math.round((custoUsd(l.ia.modelo, r.usage.input_tokens ?? 0, r.usage.output_tokens ?? 0) ?? 0) * 1_000_000);
    await contarCusto(db, l.c.id, micro);

    await marcar("respondida", {
      resposta: texto,
      modelo: r.model,
      custo: micro,
      entrada: r.usage.input_tokens ?? 0,
      saida: r.usage.output_tokens ?? 0,
      respostaMensagemId: enviada?.id ?? null,
    });
    await registrarSinais(db, { clinicaId: l.c.id, conversaId: ultima.conversaId, contatoId: l.contato.id, agendamento, equipe, agenda: { calendario: l.ia.agendaLigada ? l.ia.agendaCalendario : "", duracaoMin: l.ia.agendaDuracaoMin, contato: l.contato.nome ?? l.contato.telefone, telefone: l.contato.telefone } }, deps.criarEvento);
    return "respondidas";
  } catch (e) {
    await marcar("erro", { motivo: (e instanceof Error ? e.message : "erro desconhecido").slice(0, 300) });
    return "erros";
  }
}

/** Grava o que a IA sinalizou: vira evento (relatórios e avisos do grupo) e anda no CRM. Nunca derruba a resposta. */
async function registrarSinais(
  db: Db,
  p: {
    clinicaId: string;
    conversaId: string;
    contatoId: string;
    agendamento: { quando: string; servico: string } | null;
    equipe: string | null;
    agenda?: { calendario: string; duracaoMin: number; contato: string; telefone: string };
  },
  criarEvento: CriarEvento = criarEventoGoogle,
) {
  try {
    if (p.agendamento) {
      // agenda real: data no formato combinado vira evento na agenda do cliente (02/12/2026)
      const inicio = lerInicio(p.agendamento.quando);
      const dados: Record<string, unknown> = { ...p.agendamento, origem: "ia", ...(inicio ? { quando: quandoLegivel(inicio), inicio: inicio.toISOString() } : {}) };
      if (inicio && p.agenda?.calendario.trim()) {
        try {
          dados.googleEvento = await criarEvento(db, p.agenda.calendario.trim(), {
            titulo: `${p.agendamento.servico || "Atendimento"} — ${p.agenda.contato}`,
            inicio,
            fim: new Date(inicio.getTime() + p.agenda.duracaoMin * 60_000),
            descricao: `Marcado pela IA da SYN pelo WhatsApp.\nContato: ${p.agenda.contato}\nTelefone: ${p.agenda.telefone}`,
          });
          esquecerAgenda(p.clinicaId);
        } catch (e) {
          dados.erroAgenda = (e instanceof Error ? e.message : "erro").slice(0, 200);
          console.error("[agenda da IA] não criou o evento", dados.erroAgenda);
        }
      }
      await db.insert(eventos).values({ clinicaId: p.clinicaId, conversaId: p.conversaId, tipo: "agendamento", dados });
      await avancarSozinho(db, p.clinicaId, p.contatoId, "agendado");
    }
    if (p.equipe) {
      // pediu uma pessoa (ou a IA passou): a IA para SÓ nesta conversa, se o grupo de avisos quiser (padrão)
      if (await pausaAoPedirHumano(db, p.clinicaId)) await humanoAssumiu(db, { conversaId: p.conversaId, clinicaId: p.clinicaId, contatoId: p.contatoId });
      await db.insert(eventos).values({ clinicaId: p.clinicaId, conversaId: p.conversaId, tipo: "transferencia", dados: { motivo: p.equipe, origem: "ia" } });
    }
  } catch (e) {
    console.error("[sinais da IA]", e instanceof Error ? e.message : e);
  }
}
