import { and, count, eq, gte, isNotNull, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, clinicaWhatsapp, lancamentos, mensagens, respostasIa } from "@/db/schema";
import type { UsoServidor } from "./integracoes/easypanel";

/**
 * CAPACIDADE DO SERVIDOR (24/11/2026). O Easypanel mede a máquina e cada serviço, mas não cada
 * cliente (todos dividem o mesmo painel, a mesma Evolution e o mesmo banco). Por isso o peso de
 * cada cliente é uma ESTIMATIVA honesta:
 *  - memória: cada WhatsApp conectado é uma sessão aberta na Evolution. Memória por cliente =
 *    (memória da Evolution − a parte fixa dela) ÷ clientes conectados (mínimo de referência 60 MB);
 *  - processador: a parte do trabalho de mensagens = mensagens + respostas da IA do cliente na
 *    última hora ÷ total de todos, aplicada ao processador de painel + Evolution + bancos.
 * Quantos clientes cabem: memória livre (deixando 15% de folga) ÷ memória por cliente.
 */

export const PLANOS_HOSTINGER = [
  { nome: "KVM 1", nucleos: 1, memGb: 4, discoGb: 50 },
  { nome: "KVM 2", nucleos: 2, memGb: 8, discoGb: 100 },
  { nome: "KVM 4", nucleos: 4, memGb: 16, discoGb: 200 },
  { nome: "KVM 8", nucleos: 8, memGb: 32, discoGb: 400 },
] as const;

/** Memória fixa da Evolution sem nenhum WhatsApp conectado (referência). */
const EVOLUTION_BASE_MB = 220;
/** Memória mínima que um WhatsApp conectado ocupa (referência, quando ainda não dá para medir). */
const MB_POR_CLIENTE_MIN = 60;
const FOLGA = 0.15;

export type PesoCliente = {
  id: string;
  nome: string;
  conectado: boolean;
  mensagensHora: number;
  respostasHora: number;
  /** Parte do trabalho de mensagens da última hora (0 a 1). */
  parcela: number;
  memMb: number;
  cpuPct: number;
};

export type Capacidade = {
  medido: boolean;
  plano: (typeof PLANOS_HOSTINGER)[number] | null;
  memTotalMb: number;
  memUsadaMb: number;
  cpuPct: number;
  discoPct: number;
  mbPorCliente: number;
  clientesConectados: number;
  cabemMais: number;
  /** Clientes novos por mês (média dos últimos 90 dias). */
  ritmoMes: number;
  /** Em quantos meses chega no limite no ritmo atual (null = sem ritmo de crescimento). */
  mesesAteLimite: number | null;
  /** Clientes no TOTAL que cada plano aguenta (mesma conta de memória). */
  porPlano: { nome: string; nucleos: number; memGb: number; discoGb: number; cabem: number; atual: boolean }[];
  /** Custo mensal do servidor (despesas "servidor" que repetem todo mês) e por cliente, em centavos. */
  custoServidorMes: number;
  custoPorCliente: number | null;
  clientes: PesoCliente[];
  alertas: string[];
};

const SERVICOS_DE_MENSAGEM = /evolution|syn-central|central-db|redis/i;

export async function calcularCapacidade(db: Db, uso: UsoServidor | null, agora = new Date()): Promise<Capacidade> {
  const umaHora = new Date(agora.getTime() - 3600_000);
  const noventaDias = new Date(agora.getTime() - 90 * 86_400_000);
  const [lista, msgs, resps, [novos], fixos] = await Promise.all([
    db
      .select({ id: clinicas.id, nome: clinicas.nome, status: clinicaWhatsapp.status })
      .from(clinicas)
      .leftJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
      .where(isNull(clinicas.excluidaEm))
      .orderBy(clinicas.nome),
    db
      .select({ id: mensagens.clinicaId, n: count() })
      .from(mensagens)
      .where(and(isNotNull(mensagens.clinicaId), gte(mensagens.criadaEm, umaHora)))
      .groupBy(mensagens.clinicaId),
    db
      .select({ id: respostasIa.clinicaId, n: count() })
      .from(respostasIa)
      .where(and(eq(respostasIa.status, "respondida"), gte(respostasIa.criadoEm, umaHora)))
      .groupBy(respostasIa.clinicaId),
    db.select({ n: count() }).from(clinicas).where(gte(clinicas.criadaEm, noventaDias)),
    db
      .select({ descricao: lancamentos.descricao, valor: lancamentos.valorCentavos, data: lancamentos.data })
      .from(lancamentos)
      .where(
        and(
          eq(lancamentos.tipo, "despesa"),
          eq(lancamentos.categoria, "servidor"),
          eq(lancamentos.recorrente, true),
          gte(lancamentos.data, sql`(current_date - interval '62 days')::date`),
        ),
      ),
  ]);

  // custo do servidor: o valor mais recente de cada despesa fixa de "servidor"
  const ultimo = new Map<string, { valor: number; data: string }>();
  for (const f of fixos) {
    const k = f.descricao.trim().toLowerCase();
    const atual = ultimo.get(k);
    if (!atual || f.data > atual.data) ultimo.set(k, { valor: f.valor, data: f.data });
  }
  const custoServidorMes = [...ultimo.values()].reduce((t, x) => t + x.valor, 0);

  const conectados = lista.filter((c) => c.status === "conectado").length;
  const evolution = uso?.servicos.find((s) => /evolution/i.test(s.servico) && !/db|redis/i.test(s.servico));
  const mbPorCliente = Math.max(
    MB_POR_CLIENTE_MIN,
    evolution && conectados ? Math.round((evolution.memMb - EVOLUTION_BASE_MB) / conectados) : MB_POR_CLIENTE_MIN,
  );
  const cpuMensagens = (uso?.servicos ?? []).filter((s) => SERVICOS_DE_MENSAGEM.test(s.servico)).reduce((t, s) => t + s.cpuPct, 0);

  const nMsg = new Map(msgs.map((m) => [m.id, Number(m.n)]));
  const nResp = new Map(resps.map((r) => [r.id, Number(r.n)]));
  const trabalho = (id: string) => (nMsg.get(id) ?? 0) + 2 * (nResp.get(id) ?? 0); // resposta da IA pesa mais
  const totalTrabalho = lista.reduce((t, c) => t + trabalho(c.id), 0);
  const clientes: PesoCliente[] = lista
    .map((c) => {
      const parcela = totalTrabalho ? trabalho(c.id) / totalTrabalho : 0;
      return {
        id: c.id,
        nome: c.nome,
        conectado: c.status === "conectado",
        mensagensHora: nMsg.get(c.id) ?? 0,
        respostasHora: nResp.get(c.id) ?? 0,
        parcela,
        memMb: c.status === "conectado" ? mbPorCliente : 0,
        cpuPct: Math.round(cpuMensagens * parcela * 10) / 10,
      };
    })
    .sort((a, b) => b.parcela - a.parcela || b.memMb - a.memMb || a.nome.localeCompare(b.nome, "pt-BR"));

  const memTotalMb = uso?.maquina.memTotalMb ?? 0;
  const memUsadaMb = uso?.maquina.memUsadaMb ?? 0;
  const livreMb = memTotalMb * (1 - FOLGA) - memUsadaMb;
  const cabemMais = uso ? Math.max(0, Math.floor(livreMb / mbPorCliente)) : 0;
  const ritmoMes = Math.round((Number(novos?.n ?? 0) / 3) * 10) / 10;
  const mesesAteLimite = uso && ritmoMes > 0 ? Math.round((cabemMais / ritmoMes) * 10) / 10 : null;
  const memGbAtual = memTotalMb / 1024;
  const plano = uso ? (PLANOS_HOSTINGER.find((p) => Math.abs(p.memGb - memGbAtual) <= 0.6) ?? null) : null;
  // nos outros planos: a mesma parte fixa (o que está em uso sem contar os clientes) + clientes
  const fixoMb = memUsadaMb - conectados * mbPorCliente;
  // total de clientes que cada plano aguenta (o de agora usa a memória medida, não a nominal)
  const porPlano = PLANOS_HOSTINGER.map((p) => {
    const atual = plano?.nome === p.nome;
    const memMb = atual ? memTotalMb : p.memGb * 1024 * (memTotalMb && plano ? memTotalMb / (plano.memGb * 1024) : 0.95);
    return { ...p, cabem: uso ? Math.max(0, Math.floor((memMb * (1 - FOLGA) - fixoMb) / mbPorCliente)) : 0, atual };
  });

  const alertas: string[] = [];
  if (uso) {
    if (uso.maquina.memPct >= 85) alertas.push("A memória passou de 85%: hora de planejar o upgrade.");
    if (uso.maquina.cpuPct >= 80) alertas.push("O processador está acima de 80% agora.");
    if (uso.maquina.discoPct >= 80) alertas.push("O disco passou de 80%: limpe arquivos ou aumente o plano.");
    if (cabemMais <= 3) alertas.push(`Cabem só mais ${cabemMais} ${cabemMais === 1 ? "cliente" : "clientes"} com segurança.`);
  }

  return {
    medido: !!uso,
    plano,
    memTotalMb,
    memUsadaMb,
    cpuPct: uso?.maquina.cpuPct ?? 0,
    discoPct: uso?.maquina.discoPct ?? 0,
    mbPorCliente,
    clientesConectados: conectados,
    cabemMais,
    ritmoMes,
    mesesAteLimite,
    porPlano,
    custoServidorMes,
    custoPorCliente: conectados ? Math.round(custoServidorMes / conectados) : null,
    clientes,
    alertas,
  };
}
