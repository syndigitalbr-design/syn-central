import { and, count, eq, gte, lt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, clinicaWhatsapp, contatos, conversas, mensagens } from "@/db/schema";
import { dataParaDia, diaParaData, somarDias } from "@/lib/agenda-datas";
import { listarContatos } from "@/lib/conversas";
import { metricasClinica } from "@/lib/metricas";
import { comecoVisivel, desdeConexao } from "./conexao";

/**
 * DADOS DO PAINEL DO CLIENTE. Tudo recebe o `clinicaId` da SESSÃO do cliente (nunca da tela),
 * então cada login só enxerga a própria clínica. O controle (mudar etapas, IA, regras) fica no
 * admin; aqui é para acompanhar. O que muda no admin aparece aqui na próxima atualização.
 */

/** Situação da clínica: WhatsApp, modo da IA, nome. */
export async function situacaoCliente(db: Db, clinicaId: string) {
  const [l] = await db
    .select({ nome: clinicas.nome, whatsapp: clinicaWhatsapp.status, numero: clinicaWhatsapp.numero, nomePerfil: clinicaWhatsapp.nomePerfil, foto: clinicaWhatsapp.foto, modo: clinicaIa.modoResposta })
    .from(clinicas)
    .leftJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .leftJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id))
    .where(eq(clinicas.id, clinicaId));
  return l ?? null;
}

/** Números de hoje e do mês, e quem está esperando alguém da empresa. */
export async function resumoCliente(db: Db, clinicaId: string, agora = new Date()) {
  const hoje = dataParaDia(agora);
  const inicioHoje = diaParaData(hoje)!;
  const inicioMes = diaParaData(`${hoje.slice(0, 8)}01`)!;
  const [hojeM, mesM, [esperando]] = await Promise.all([
    metricasClinica(db, clinicaId, inicioHoje, new Date(inicioHoje.getTime() + 86_400_000)),
    metricasClinica(db, clinicaId, inicioMes, agora),
    db
      .select({ n: count() })
      .from(conversas)
      .where(and(eq(conversas.clinicaId, clinicaId), eq(conversas.status, "aberta"), eq(conversas.transferida, true))),
  ]);
  return { hoje: hojeM, mes: mesM, esperandoHumano: Number(esperando?.n ?? 0) };
}

/** Lista de contatos da clínica (a mesma do admin, só desta clínica). */
export const contatosCliente = (db: Db, clinicaId: string, limite = 200) => listarContatos(db, { tipo: "clinica", id: clinicaId }, limite);

export type PeriodoCliente = { nome: string; de: string; ate: string; rotulo: string };

/** Períodos do Dashboard: hoje, 7 dias, 30 dias, este mês ou de/até (dias de Brasília, `ate` incluído). */
export function periodoCliente(nome: string, hoje: string, de?: string, ate?: string): PeriodoCliente {
  const ok = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !!diaParaData(d);
  if (nome === "personalizado" && ok(de) && ok(ate)) {
    const [a, b] = de! <= ate! ? [de!, ate!] : [ate!, de!];
    // no máximo 1 ano
    const ini = a < somarDias(b, -365) ? somarDias(b, -365) : a;
    return { nome, de: ini, ate: b, rotulo: `${ini.slice(8)}/${ini.slice(5, 7)} a ${b.slice(8)}/${b.slice(5, 7)}` };
  }
  if (nome === "hoje") return { nome, de: hoje, ate: hoje, rotulo: "Hoje" };
  if (nome === "7dias") return { nome, de: somarDias(hoje, -6), ate: hoje, rotulo: "Últimos 7 dias" };
  if (nome === "mes") return { nome, de: `${hoje.slice(0, 8)}01`, ate: hoje, rotulo: "Este mês" };
  return { nome: "30dias", de: somarDias(hoje, -29), ate: hoje, rotulo: "Últimos 30 dias" };
}

/** Números e mensagens por dia no período (recebidas, respondidas pela IA e pela equipe). */
export async function dashboardCliente(db: Db, clinicaId: string, p: PeriodoCliente) {
  // só o WhatsApp atual (04/12/2026)
  const ini = comecoVisivel(diaParaData(p.de)!, await desdeConexao(db, clinicaId));
  const fimDia = somarDias(p.ate, 1);
  const fim = diaParaData(fimDia)!;
  const [metricas, porDia, [novos]] = await Promise.all([
    metricasClinica(db, clinicaId, ini, fim),
    db
      .select({
        dia: sql<string>`to_char(${mensagens.criadaEm} at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')`,
        recebidas: sql<number>`count(*) filter (where ${mensagens.origem} = 'paciente')`.mapWith(Number),
        ia: sql<number>`count(*) filter (where ${mensagens.origem} = 'ia')`.mapWith(Number),
        equipe: sql<number>`count(*) filter (where ${mensagens.origem} = 'humano')`.mapWith(Number),
      })
      .from(mensagens)
      .where(and(eq(mensagens.clinicaId, clinicaId), gte(mensagens.criadaEm, ini), lt(mensagens.criadaEm, fim)))
      .groupBy(sql`1`),
    db.select({ n: count() }).from(contatos).where(and(eq(contatos.clinicaId, clinicaId), gte(contatos.criadoEm, ini), lt(contatos.criadoEm, fim))),
  ]);
  const dias: { dia: string; recebidas: number; ia: number; equipe: number }[] = [];
  for (let d = p.de; d < fimDia; d = somarDias(d, 1)) {
    const x = porDia.find((q) => q.dia === d);
    dias.push({ dia: d, recebidas: x?.recebidas ?? 0, ia: x?.ia ?? 0, equipe: x?.equipe ?? 0 });
  }
  return { metricas, dias, contatosNovos: Number(novos?.n ?? 0) };
}
