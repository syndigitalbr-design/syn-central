import { and, eq, gte, inArray, lte, not, like } from "drizzle-orm";
import type { Db } from "@/db";
import { crmTarefas, googleContas, preferencias } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { idDaConta, presencasNaSala, temAlgumaChamada, type PresencaMeet } from "./integracoes/google";

/**
 * HORAS DE REUNIÃO CONTADAS PELO GOOGLE MEET (23/12/2026, pedido do Matheus: "quando for detectado que
 * entramos na reunião, começa a contabilizar… e encerra a hora que saímos").
 *  - O painel pergunta ao Google, com a conta de quem criou a sala, quem entrou e saiu e a que horas.
 *  - Conta o tempo em que ALGUÉM DA EQUIPE esteve na sala (dois sócios juntos não contam em dobro; se
 *    todos saíram e voltaram, o tempo fora não conta). Se ninguém da equipe for reconhecido (entrou sem
 *    login, por exemplo), vale o tempo de quem esteve na sala.
 *  - Ao sair: o começo e o fim da reunião viram os reais, e ela fica como feita.
 *  - Duração mudada à mão manda: a contagem não mexe mais naquela reunião.
 * O horário vem do Google, então é exato mesmo se o painel perguntar depois (ou tiver ficado fora do ar).
 * Situação de cada reunião em `preferencias` ("reuniao-meet:<tarefa>"): não muda tabela.
 */
const MIN = 60_000;
const HORA = 60 * MIN;
const ANTES = 30 * MIN; // entrou um pouco antes do horário marcado: já vale
const DEPOIS = 12 * HORA;
const PREFIXO = "reuniao-meet:";

export type ContagemMeet = {
  /** O horário combinado (o começo da tarefa passa a ser o real). */
  marcado: string;
  entrou: string | null;
  saiu: string | null;
  minutos: number;
  andamento: boolean;
  /** Passou da hora e ninguém entrou na sala: conta zero. */
  ninguem: boolean;
  /** Duração mudada à mão: não contar mais. */
  manual: boolean;
  lidoEm: string;
};

export const codigoMeet = (link: string | null) => /^https?:\/\/meet\.google\.com\/([a-z]{3,4}-[a-z]{4}-[a-z]{3,4})(?:[/?#]|$)/i.exec(link ?? "")?.[1].toLowerCase() ?? null;

/** Junta as entradas e saídas numa conta só (sem contar em dobro). null = ninguém entrou. */
export function contarPresencas(presencas: PresencaMeet[], equipe: { ids: Set<string>; nomes: Set<string> }, de: Date, ate: Date, agora: Date) {
  const nossas = presencas.filter((p) => (p.usuario && equipe.ids.has(p.usuario)) || (p.logado && equipe.nomes.has(p.nome.trim().toLowerCase())));
  const limite = Math.min(ate.getTime(), agora.getTime());
  const partes = (nossas.length ? nossas : presencas)
    .flatMap((p) => p.sessoes)
    .map((s) => ({ i: s.inicio.getTime(), f: Math.min(s.fim?.getTime() ?? limite, limite), aberta: !s.fim && agora < ate }))
    .filter((s) => s.i >= de.getTime() && s.i <= limite && s.f >= s.i)
    .sort((a, b) => a.i - b.i);
  if (!partes.length) return null;
  let ms = 0;
  let ate_ = partes[0].i;
  for (const p of partes) {
    if (p.f > ate_) {
      ms += p.f - Math.max(p.i, ate_);
      ate_ = p.f;
    }
  }
  return { entrou: new Date(partes[0].i), saiu: new Date(ate_), minutos: Math.max(1, Math.round(ms / MIN)), andamento: partes.some((p) => p.aberta) };
}

export async function lerContagens(db: Db, ids: string[]) {
  const mapa = new Map<string, ContagemMeet>();
  if (!ids.length) return mapa;
  const linhas = await db.select().from(preferencias).where(inArray(preferencias.chave, ids.map((i) => PREFIXO + i)));
  for (const l of linhas) mapa.set(l.chave.slice(PREFIXO.length), l.valor as ContagemMeet);
  return mapa;
}

async function gravar(db: Db, id: string, valor: ContagemMeet) {
  await db
    .insert(preferencias)
    .values({ chave: PREFIXO + id, valor })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date() } });
}

/** A duração foi escolhida à mão: a contagem automática não mexe mais nessa reunião. */
export async function marcarDuracaoManual(db: Db, t: { id: string; inicio: Date; localOuLink: string | null }) {
  if (!codigoMeet(t.localOuLink)) return;
  const antes = (await lerContagens(db, [t.id])).get(t.id);
  await gravar(db, t.id, {
    ...(antes ?? { marcado: t.inicio.toISOString(), entrou: null, saiu: null, minutos: 0 }),
    andamento: false,
    ninguem: false,
    manual: true,
    lidoEm: new Date().toISOString(),
  });
}

/** Começo e fim que valem para as telas e os totais (na hora em que a reunião está rolando também). */
export function comContagem<T extends { inicio: Date; fim: Date | null }>(t: T, c: ContagemMeet | undefined, agora = new Date()): T {
  if (!c || c.manual) return t;
  if (c.ninguem) return { ...t, fim: t.inicio };
  if (!c.andamento || !c.entrou) return t;
  // entre uma leitura e outra o relógio continua; se o Google parou de responder, para na última leitura
  const desde = agora.getTime() - new Date(c.lidoEm).getTime();
  const inicio = new Date(c.entrou);
  return { ...t, inicio, fim: new Date(inicio.getTime() + c.minutos * MIN + (desde > 0 && desde < 10 * MIN ? desde : 0)) };
}

/** Quem é da equipe no Google: as contas conectadas dos sócios e a da SYN (nunca as dos clientes). */
async function equipeNoGoogle(db: Db) {
  const contas = await db
    .select({ dono: googleContas.dono, nome: googleContas.nome })
    .from(googleContas)
    .where(not(like(googleContas.dono, "clinica:%")));
  const ids = await Promise.all(contas.map((c) => idDaConta(db, c.dono).catch(() => null)));
  return {
    ids: new Set(ids.filter((i): i is string => !!i)),
    nomes: new Set(contas.flatMap((c) => (c.nome?.trim() ? [c.nome.trim().toLowerCase()] : []))),
  };
}

/** Uma passada: lê no Google as reuniões de agora e das últimas horas. Devolve quantas mudaram. */
export async function contarReunioesMeet(db: Db, agora = new Date(), avisar?: () => void) {
  const tarefas = (
    await db
      .select()
      .from(crmTarefas)
      .where(and(eq(crmTarefas.tipo, "reuniao"), gte(crmTarefas.inicio, new Date(agora.getTime() - 25 * HORA)), lte(crmTarefas.inicio, new Date(agora.getTime() + ANTES))))
  ).filter((t) => t.usuarioId && codigoMeet(t.localOuLink));
  if (!tarefas.length) return { mudaram: 0 };
  const contagens = await lerContagens(db, tarefas.map((t) => t.id));
  let equipe: Awaited<ReturnType<typeof equipeNoGoogle>> | null = null;
  let mudaram = 0;

  for (const t of tarefas) {
    const antes = contagens.get(t.id);
    if (antes?.manual) continue;
    // depois de contada (ou de passar da hora) confere de 10 em 10 min: alguém pode voltar para a sala
    const fimPrevisto = (t.fim ?? t.inicio).getTime();
    const calma = antes && !antes.andamento && agora.getTime() > Math.max(fimPrevisto, antes.saiu ? new Date(antes.saiu).getTime() : 0) + HORA;
    if (calma && agora.getTime() - new Date(antes.lidoEm).getTime() < 10 * MIN) continue;
    try {
      // o começo da tarefa vira o real; se ele não é mais o que gravamos, alguém remarcou: vale o novo
      const marcado = antes && (t.inicio.toISOString() === antes.entrou || t.inicio.toISOString() === antes.marcado) ? new Date(antes.marcado) : t.inicio;
      const de = new Date(marcado.getTime() - ANTES);
      const ate = new Date(marcado.getTime() + DEPOIS);
      const presencas = await presencasNaSala(db, t.usuarioId!, codigoMeet(t.localOuLink)!, de);
      equipe ??= await equipeNoGoogle(db);
      const c = contarPresencas(presencas, equipe, de, ate, agora);
      let ninguem = false;
      if (!c && agora.getTime() > fimPrevisto + HORA)
        // só diz "ninguém entrou" se o Google mostra as chamadas dessa conta (na dúvida, fica a duração prevista)
        ninguem = antes?.ninguem || (await temAlgumaChamada(db, t.usuarioId!));
      const nova: ContagemMeet = {
        marcado: marcado.toISOString(),
        entrou: c?.entrou.toISOString() ?? null,
        saiu: c && !c.andamento ? c.saiu.toISOString() : null,
        minutos: c?.minutos ?? 0,
        andamento: c?.andamento ?? false,
        ninguem,
        manual: false,
        lidoEm: agora.toISOString(),
      };
      // enquanto o Google respondia, alguém pode ter mudado a duração à mão ou cancelado a reunião
      const [ainda] = await db.select({ inicio: crmTarefas.inicio, fim: crmTarefas.fim }).from(crmTarefas).where(eq(crmTarefas.id, t.id));
      if (!ainda || ainda.inicio.getTime() !== t.inicio.getTime() || ainda.fim?.getTime() !== t.fim?.getTime()) continue;
      if ((await lerContagens(db, [t.id])).get(t.id)?.manual) continue;

      const mudou = !antes ? !!c || ninguem : antes.entrou !== nova.entrou || antes.saiu !== nova.saiu || antes.andamento !== nova.andamento || antes.ninguem !== nova.ninguem;
      if (mudou && c && !c.andamento) {
        await db
          .update(crmTarefas)
          .set({ inicio: c.entrou, fim: new Date(c.entrou.getTime() + c.minutos * MIN), semHorario: false, concluida: true, concluidaEm: c.saiu })
          .where(eq(crmTarefas.id, t.id));
        await registrarAuditoria(db, { adminId: null, acao: "crm.reuniao.contada", alvo: t.titulo, depois: { entrou: nova.entrou, saiu: nova.saiu, minutos: c.minutos }, sucesso: true });
      }
      await gravar(db, t.id, nova);
      if (mudou) {
        mudaram++;
        avisar?.();
      }
    } catch (e) {
      // o Google de um sócio com problema não atrapalha as outras reuniões
      console.error("[horas do Meet]", e instanceof Error ? e.message : e);
    }
  }
  return { mudaram };
}
