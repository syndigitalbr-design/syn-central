import { and, count, eq, gte, lt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, clinicaWhatsapp, contatos, conversas, mensagens } from "@/db/schema";
import { dataParaDia, diaParaData, somarDias } from "@/lib/agenda-datas";
import { listarContatos } from "@/lib/conversas";
import { metricasClinica } from "@/lib/metricas";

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

/** Mensagens recebidas e respondidas pela IA por dia, no mês (AAAA-MM). */
export async function relatorioMes(db: Db, clinicaId: string, mes: string) {
  const ini = diaParaData(`${mes}-01`);
  if (!ini) throw new Error("Mês inválido.");
  const [a, m] = mes.split("-").map(Number);
  const fimDia = new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10);
  const fim = diaParaData(fimDia)!;
  const [metricas, porDia, [novos]] = await Promise.all([
    metricasClinica(db, clinicaId, ini, fim),
    db
      .select({
        dia: sql<string>`to_char(${mensagens.criadaEm} at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')`,
        recebidas: sql<number>`count(*) filter (where ${mensagens.origem} = 'paciente')`.mapWith(Number),
        ia: sql<number>`count(*) filter (where ${mensagens.origem} = 'ia')`.mapWith(Number),
      })
      .from(mensagens)
      .where(and(eq(mensagens.clinicaId, clinicaId), gte(mensagens.criadaEm, ini), lt(mensagens.criadaEm, fim)))
      .groupBy(sql`1`),
    db.select({ n: count() }).from(contatos).where(and(eq(contatos.clinicaId, clinicaId), gte(contatos.criadoEm, ini), lt(contatos.criadoEm, fim))),
  ]);
  const dias: { dia: string; recebidas: number; ia: number }[] = [];
  for (let d = `${mes}-01`; d < fimDia; d = somarDias(d, 1)) {
    const x = porDia.find((p) => p.dia === d);
    dias.push({ dia: d, recebidas: x?.recebidas ?? 0, ia: x?.ia ?? 0 });
  }
  return { metricas, dias, contatosNovos: Number(novos?.n ?? 0) };
}
