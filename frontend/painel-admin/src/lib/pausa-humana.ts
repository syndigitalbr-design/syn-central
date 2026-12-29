import { randomInt } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaRegras, clinicas, contatos, conversas, mensagens, recursosControle, respostasIa } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { configAvisos, grupoQuer, iaLigadaDesde } from "./avisos-grupo";
import { linhasDoResumo, type Resumir } from "./resumo-humano";
import { registrarAuditoria } from "./auditoria";
import { telefone as formatarTelefone } from "./formato";

/**
 * HUMANO ASSUMIU (24/11/2026). Quando alguém da empresa responde um contato pelo celular, a IA
 * para NA HORA naquela conversa. Ela volta sozinha depois de 1h30 SEM NENHUM HUMANO FALAR (27/12/2026, pedido
 * do Matheus; antes eram 12 h fixas): cada mensagem da equipe recomeça a contagem; a do cliente, não. O tempo
 * é o "Minutos de pausa" do cliente (Horário da IA). Fora do horário da IA ela continua calada, mesmo com o
 * tempo vencido (o atendente confere o horário antes da pausa). Se a IA já tinha conversado com esse contato, o grupo
 * de alertas do cliente (criado no Controle, função "alerta_humano") recebe: cliente, contato,
 * última mensagem, o RESUMO feito pela IA (contexto, jeito da pessoa, como seguir e uma sugestão de
 * mensagem: src/lib/resumo-humano.ts) e um código. Para a IA voltar antes disso:
 *  - alguém responde no grupo "IA 4821" (o código), ou
 *  - clica em "Voltar ao atendimento com IA" em Conversas, no painel.
 * (O WhatsApp não oficial não mostra botões de verdade; o código funciona em qualquer celular.)
 */
export const PAUSA_PADRAO_MIN = 90;
/** Quantos minutos a IA espera, sem humano falar, para voltar neste cliente. */
export async function minutosDePausa(db: Db, clinicaId: string): Promise<number> {
  const [r] = await db.select({ min: clinicaRegras.pausaHumanaMinutos }).from(clinicaRegras).where(eq(clinicaRegras.clinicaId, clinicaId));
  return r && r.min >= 5 ? r.min : PAUSA_PADRAO_MIN;
}
/** 90 → "1h30"; 60 → "1h"; 45 → "45 min". */
export const tempoDePausa = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, "0") : ""}`);

/** Manda texto num grupo/contato: (instância, para quem, texto). */
export type Enviar = (instancia: string, para: string, texto: string) => Promise<unknown>;

type Recurso = typeof recursosControle.$inferSelect;
const funcao = (r: Recurso) => (r.config as { funcao?: string }).funcao;

/** Grupos de alerta deste cliente (ou de todos, quando o grupo não escolheu um cliente). */
async function gruposDeAlerta(db: Db, clinicaId: string) {
  const grupos = await db
    .select()
    .from(recursosControle)
    .where(and(eq(recursosControle.tipo, "grupo_whatsapp"), isNull(recursosControle.excluidoEm)));
  return grupos.filter((g) => {
    const cfg = g.config as { funcao?: string; clinicaId?: string };
    if (!g.whatsappGrupoId) return false;
    return (cfg.funcao === "alerta_humano" && (!cfg.clinicaId || cfg.clinicaId === clinicaId)) || grupoQuer(g, clinicaId, "humano_assumiu");
  });
}

/** Grupos que ficam sabendo quando a IA volta pela Central: os de alerta e os de "pediu uma pessoa". */
async function gruposDaVolta(db: Db, clinicaId: string) {
  const alerta = await gruposDeAlerta(db, clinicaId);
  const todos = await db.select().from(recursosControle).where(and(eq(recursosControle.tipo, "grupo_whatsapp"), isNull(recursosControle.excluidoEm)));
  const pedido = todos.filter((g) => g.whatsappGrupoId && grupoQuer(g, clinicaId, "pediu_humano") && !alerta.some((a) => a.id === g.id));
  return [...alerta, ...pedido];
}

/** Por qual instância o grupo fala: a escolhida no grupo, ou a instância do Controle ligada a ele. */
async function instanciaDoGrupo(db: Db, g: Recurso): Promise<string | null> {
  const cfg = g.config as { instancia?: string };
  if (cfg.instancia) return cfg.instancia;
  if (!g.recursoInstanciaId) return null;
  const [i] = await db.select({ i: recursosControle.instancia }).from(recursosControle).where(eq(recursosControle.id, g.recursoInstanciaId));
  return i?.i ?? null;
}

/**
 * Chamado quando chega uma mensagem que a empresa mandou pelo celular (não pela IA). Pausa a IA
 * na conversa (ou estica a pausa) e avisa o grupo de alertas na primeira vez. A pausa é na hora; com
 * `resumir`, o aviso sai logo depois, sem segurar o recebimento das mensagens.
 */
/**
 * RESPOSTA AUTOMÁTICA DO CELULAR (21/12/2026, bug da Rock's): a "mensagem de ausência" do WhatsApp
 * Business ("Não estamos abertos ainda…") sai do próprio número do cliente e parecia alguém da equipe
 * respondendo: a IA pausava e o contato ficava sem resposta. Mensagem do celular que sai até
 * 10 s depois da última mensagem do contato é robô (ninguém lê e digita tão rápido): NÃO pausa a IA,
 * fica marcada em Conversas e não entra no histórico que a IA lê.
 */
export const AUTOR_AUTOMATICA = "Resposta automática do WhatsApp";
export const JANELA_AUTOMATICA_MS = 10_000;

export async function ehRespostaAutomatica(db: Db, conversaId: string, em: Date): Promise<boolean> {
  const [u] = await db
    .select({ em: mensagens.criadaEm })
    .from(mensagens)
    .where(and(eq(mensagens.conversaId, conversaId), eq(mensagens.origem, "paciente")))
    .orderBy(desc(mensagens.criadaEm))
    .limit(1);
  if (!u) return false;
  const dif = em.getTime() - u.em.getTime();
  // o horário do WhatsApp vem em segundos: 2 s de folga para trás
  return dif >= -2000 && dif <= JANELA_AUTOMATICA_MS;
}

export async function humanoAssumiu(
  db: Db,
  p: { conversaId: string; clinicaId: string; contatoId: string; agora?: Date },
  enviar?: Enviar,
  resumir?: Resumir,
): Promise<{ codigo: string; avisou: number }> {
  const agora = p.agora ?? new Date();
  const [cv] = await db.select().from(conversas).where(eq(conversas.id, p.conversaId));
  if (!cv) return { codigo: "", avisou: 0 };
  const jaPausada = !!cv.iaPausadaAte && cv.iaPausadaAte > agora;
  const codigo = jaPausada && cv.iaPausaCodigo ? cv.iaPausaCodigo : String(randomInt(1000, 10_000));
  const minutos = await minutosDePausa(db, p.clinicaId);
  await db
    .update(conversas)
    .set({ iaPausadaAte: new Date(agora.getTime() + minutos * 60_000), iaPausaCodigo: codigo })
    .where(eq(conversas.id, p.conversaId));
  avisarTelaMudou();
  if (jaPausada || !enviar) return { codigo, avisou: 0 };

  // IA desligada (29/12/2026): é a empresa que atende, ninguém "assumiu" nada
  if (!(await iaLigadaDesde(db, p.clinicaId))) return { codigo, avisou: 0 };

  // só avisa se a IA já tinha falado com este contato
  const [falou] = await db
    .select({ id: respostasIa.id })
    .from(respostasIa)
    .where(and(eq(respostasIa.conversaId, p.conversaId), eq(respostasIa.status, "respondida")))
    .limit(1);
  if (!falou) return { codigo, avisou: 0 };

  const [info] = await db
    .select({ cliente: clinicas.nome, nome: contatos.nome, tel: contatos.telefone })
    .from(contatos)
    .innerJoin(clinicas, eq(clinicas.id, contatos.clinicaId))
    .where(eq(contatos.id, p.contatoId));
  const [ultima] = await db
    .select({ texto: mensagens.texto })
    .from(mensagens)
    .where(and(eq(mensagens.conversaId, p.conversaId), eq(mensagens.origem, "paciente")))
    .orderBy(desc(mensagens.criadaEm))
    .limit(1);
  const avisar = () => avisarGrupos(db, p, { codigo, minutos }, info, ultima?.texto ?? null, enviar, resumir);
  if (!resumir) return { codigo, avisou: await avisar() };
  void avisar().catch((e) => console.error("[alerta humano]", e instanceof Error ? e.message : e));
  return { codigo, avisou: 0 };
}

async function avisarGrupos(
  db: Db,
  p: { conversaId: string; clinicaId: string; contatoId: string },
  { codigo, minutos }: { codigo: string; minutos: number },
  info: { cliente: string; nome: string | null; tel: string } | undefined,
  ultima: string | null,
  enviar: Enviar,
  resumir?: Resumir,
): Promise<number> {
  const grupos = await gruposDeAlerta(db, p.clinicaId);
  if (!grupos.length) return 0; // ninguém para avisar: não gasta IA
  const resumo = resumir ? linhasDoResumo(await resumir(p).catch(() => ({ sinais: [], ia: null }))) : [];
  const tel = info?.tel.includes("@") ? info.tel : formatarTelefone(info?.tel ?? "");
  const montar = (mostrarMensagem: boolean) => [
    `🙋 *Atendimento humano* — ${info?.cliente ?? "cliente"}`,
    `Contato: *${info?.nome ?? tel}*${info?.nome ? ` (${tel})` : ""}`,
    ultima && mostrarMensagem ? `Última mensagem: "${ultima.slice(0, 300)}"` : null,
    ...resumo,
    "",
    `A IA parou nesta conversa. Ela volta sozinha depois de ${tempoDePausa(minutos)} sem ninguém da equipe responder (dentro do horário da IA).`,
    `👉 Para a IA voltar agora, responda aqui: *IA ${codigo}*`,
  ]
    .filter((l) => l !== null)
    .join("\n");

  let avisou = 0;
  for (const g of grupos) {
    const inst = await instanciaDoGrupo(db, g);
    if (!inst) continue;
    try {
      await enviar(inst, g.whatsappGrupoId!, montar(funcao(g) !== "avisos" || configAvisos(g).mostrarMensagem));
      avisou++;
    } catch (e) {
      console.error("[alerta humano]", g.nome, e instanceof Error ? e.message : e);
    }
  }
  return avisou;
}

/** A IA volta a atender a conversa (botão em Conversas ou código no grupo). Pela Central, com `enviar`, o grupo fica sabendo. */
export async function voltarIa(db: Db, conversaId: string, adminId: string | null, como: "painel" | "grupo", enviar?: Enviar) {
  const [cv] = await db
    .update(conversas)
    .set({ iaPausadaAte: null, iaPausaCodigo: null })
    .where(eq(conversas.id, conversaId))
    .returning({ clinicaId: conversas.clinicaId });
  if (!cv) return false;
  await registrarAuditoria(db, { adminId, acao: "ia.voltar", alvo: cv.clinicaId, depois: { conversaId, como }, sucesso: true });
  avisarTelaMudou();
  if (como === "painel" && enviar && cv.clinicaId) {
    const clinicaId = cv.clinicaId;
    void (async () => {
      const [c] = await db
        .select({ nome: contatos.nome, tel: contatos.telefone })
        .from(conversas)
        .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
        .where(eq(conversas.id, conversaId));
      const quem = c?.nome ?? formatarTelefone(c?.tel ?? "");
      for (const g of await gruposDaVolta(db, clinicaId)) {
        const inst = await instanciaDoGrupo(db, g);
        if (inst) await enviar(inst, g.whatsappGrupoId!, `✅ A IA voltou a atender *${quem}* (religada pela Central).`).catch(() => undefined);
      }
    })().catch((e) => console.error("[volta da IA]", e instanceof Error ? e.message : e));
  }
  return true;
}

/**
 * Mensagem num grupo do Controle: se for o grupo de alertas e o texto for "IA 4821", a IA volta
 * naquela conversa e o grupo recebe a confirmação. Devolve true se tratou.
 */
export async function codigoNoGrupo(db: Db, recursoId: string, texto: string, enviar?: Enviar, agora = new Date()): Promise<boolean> {
  const m = texto.trim().match(/^ia\s*(\d{4})$/i);
  if (!m) return false;
  const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, recursoId));
  const cfg = (g?.config ?? {}) as { clinicaId?: string };
  if (!g || !(funcao(g) === "alerta_humano" || (cfg.clinicaId && (grupoQuer(g, cfg.clinicaId, "humano_assumiu") || grupoQuer(g, cfg.clinicaId, "pediu_humano"))))) return false;
  const [cv] = await db
    .select({ id: conversas.id, nome: contatos.nome, tel: contatos.telefone })
    .from(conversas)
    .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
    .where(
      and(
        eq(conversas.iaPausaCodigo, m[1]),
        gt(conversas.iaPausadaAte, agora),
        cfg.clinicaId ? eq(conversas.clinicaId, cfg.clinicaId) : undefined,
      ),
    )
    .limit(1);
  const inst = await instanciaDoGrupo(db, g);
  if (!cv) {
    if (enviar && inst) await enviar(inst, g.whatsappGrupoId!, `Não achei atendimento pausado com o código ${m[1]} (talvez a IA já tenha voltado).`).catch(() => undefined);
    return true;
  }
  await voltarIa(db, cv.id, null, "grupo");
  if (enviar && inst) {
    await enviar(inst, g.whatsappGrupoId!, `✅ A IA voltou a atender *${cv.nome ?? formatarTelefone(cv.tel)}*.`).catch(() => undefined);
  }
  return true;
}
