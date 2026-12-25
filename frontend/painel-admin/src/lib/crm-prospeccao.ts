import { and, desc, eq, gt, gte, inArray, isNull, ne, notInArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { crmContatos, crmInteracoes, crmTarefas, ETAPAS_CRM } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { COM_ACENTO, SEM_ACENTO } from "./conversas";
import type { Etapa } from "./crm";
import { CANAIS_PROSPECCAO, type CanalProspeccao, registrarRapido, RESPOSTA, SEM_RETORNO } from "./crm-funil";
import { registrarInteracao } from "./crm-interacoes";
import { type AbaProspeccao, type ContagemProspeccao, DIAS_PARA_COBRAR, type Dono, type LeadProspeccao, type ParaDesfazer, POR_PAGINA } from "./crm-prospeccao-base";
import { dataParaDia, diaParaData, somarDias } from "./agenda-datas";

export * from "./crm-prospeccao-base";

/**
 * PROSPECÇÃO NUMA TELA SÓ (24/12/2026, pedido do Matheus: "super confuso, lento"). O banco separa os
 * leads em Para chamar, Esperando resposta, Responderam e Encerrados e devolve só a página pedida;
 * antes a tela lia todos os leads e todos os contatos a cada clique.
 * Reunião marcada, proposta, negociação e fechado saem daqui: continuam no Pipeline.
 */
export type FiltroProspeccao = { dono: Dono; euId: string; canal?: string; busca?: string };

// o nome da tabela vai escrito porque o Drizzle tira o prefixo dentro de subconsultas
const contatosDoLead = sql`from crm_interacoes i where i.contato_id = "crm_contatos"."id" and i.tipo <> 'nota'`;
const ultimoEm = sql<Date | string | null>`(select max(i.data) ${contatosDoLead})`;
const ultimoCanal = sql<CanalProspeccao | null>`(select i.tipo ${contatosDoLead} order by i.data desc limit 1)`;
const tentativas = sql<number>`(select count(*) ${contatosDoLead})`.mapWith(Number);
const lista = (v: readonly string[]) => sql.join(v.map((x) => sql`${x}`), sql`, `);
const jaRespondeu = sql`exists (select 1 ${contatosDoLead} and i.resultado in (${lista(RESPOSTA)}))`;

const NO_COMECO: Etapa[] = ["lead_frio", "primeiro_contato", "nao_respondeu"];
const DA_ABA: Record<AbaProspeccao, SQL> = {
  chamar: sql`(${crmContatos.etapa} = 'lead_frio' and not exists (select 1 ${contatosDoLead}))`,
  esperando: sql`(${crmContatos.etapa} in (${lista(NO_COMECO)}) and not (${crmContatos.etapa} = 'lead_frio' and not exists (select 1 ${contatosDoLead})) and not ${jaRespondeu})`,
  responderam: sql`(${crmContatos.etapa} in ('respondeu', 'conversando') or (${crmContatos.etapa} in (${lista(NO_COMECO)}) and ${jaRespondeu}))`,
  encerrados: sql`(${crmContatos.etapa} = 'perdido')`,
};

function filtros(f: FiltroProspeccao): (SQL | undefined)[] {
  const b = (f.busca ?? "").trim().slice(0, 80);
  const palavras = b.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/\s+/).filter(Boolean);
  const texto = sql`lower(translate(concat_ws(' ', ${crmContatos.empresa}, ${crmContatos.responsavel}, ${crmContatos.nicho}, ${crmContatos.cidade}, ${crmContatos.bairro}, ${crmContatos.instagram}), ${COM_ACENTO}, ${SEM_ACENTO}))`;
  const digitos = /\p{L}/u.test(b) ? "" : b.replace(/\D/g, "");
  const porTexto = and(...palavras.map((p) => sql`strpos(${texto}, ${p}) > 0`));
  return [
    f.dono === "meus" ? eq(crmContatos.responsavelId, f.euId) : f.dono === "sem_dono" ? isNull(crmContatos.responsavelId) : undefined,
    !b
      ? undefined
      : digitos.length >= 3
        ? sql`(${porTexto} or strpos(regexp_replace(concat_ws(' ', ${crmContatos.whatsapp}, ${crmContatos.telefone}), '[^0-9 ]', '', 'g'), ${digitos}) > 0)`
        : porTexto,
  ];
}

/** Em "Para chamar" o canal quer dizer "tem WhatsApp/Instagram"; nas outras, por onde foi o último contato. */
function filtroCanal(aba: AbaProspeccao, canal?: string): SQL | undefined {
  if (!canal || !(CANAIS_PROSPECCAO as readonly string[]).includes(canal)) return undefined;
  if (aba !== "chamar") return sql`${ultimoCanal} = ${canal}`;
  if (canal === "whatsapp") return sql`coalesce(nullif(${crmContatos.whatsapp}, ''), nullif(${crmContatos.telefone}, '')) is not null`;
  if (canal === "dm_instagram") return sql`nullif(${crmContatos.instagram}, '') is not null`;
  return undefined;
}

/** Quantos leads em cada aba (com a busca e o dono escolhidos). */
export async function contarProspeccao(db: Db, f: FiltroProspeccao): Promise<ContagemProspeccao> {
  const n = (a: AbaProspeccao) => sql<number>`count(*) filter (where ${DA_ABA[a]})`.mapWith(Number);
  const [r] = await db
    .select({ chamar: n("chamar"), esperando: n("esperando"), responderam: n("responderam"), encerrados: n("encerrados") })
    .from(crmContatos)
    .where(and(...filtros(f)));
  return r;
}

export async function listarProspeccao(db: Db, aba: AbaProspeccao, f: FiltroProspeccao, pular = 0, limite = POR_PAGINA): Promise<{ leads: LeadProspeccao[]; temMais: boolean }> {
  const ordem = {
    chamar: sql`${crmContatos.criadoEm} desc`,
    // quem espera há mais tempo primeiro: é quem já dá para cobrar
    esperando: sql`${ultimoEm} asc nulls first`,
    responderam: sql`${ultimoEm} desc nulls last`,
    encerrados: sql`${crmContatos.atualizadoEm} desc`,
  }[aba];
  const linhas = await db
    .select({
      id: crmContatos.id,
      empresa: crmContatos.empresa,
      responsavel: crmContatos.responsavel,
      nicho: crmContatos.nicho,
      cidade: crmContatos.cidade,
      bairro: crmContatos.bairro,
      porque: crmContatos.porque,
      whatsapp: crmContatos.whatsapp,
      telefone: crmContatos.telefone,
      instagram: crmContatos.instagram,
      email: crmContatos.email,
      site: crmContatos.site,
      motivoPerda: crmContatos.motivoPerda,
      donoId: crmContatos.responsavelId,
      tentativas,
      ultimoEm,
      ultimoCanal,
    })
    .from(crmContatos)
    .where(and(DA_ABA[aba], filtroCanal(aba, f.canal), ...filtros(f)))
    .orderBy(ordem, crmContatos.id)
    .limit(limite + 1)
    .offset(pular);
  return {
    leads: linhas.slice(0, limite).map((l) => ({ ...l, ultimoEm: l.ultimoEm ? new Date(l.ultimoEm).toISOString() : null })),
    temMais: linhas.length > limite,
  };
}

/** "Hoje você mandou 12: 8 pelo WhatsApp, 4 pelo Instagram". */
export async function mandadasHoje(db: Db, adminId: string, agora = new Date()) {
  const linhas = await db
    .select({ canal: crmInteracoes.tipo, n: sql<number>`count(*)`.mapWith(Number) })
    .from(crmInteracoes)
    .where(
      and(
        eq(crmInteracoes.usuarioId, adminId),
        inArray(crmInteracoes.tipo, [...CANAIS_PROSPECCAO]),
        inArray(crmInteracoes.resultado, SEM_RETORNO),
        gte(crmInteracoes.data, diaParaData(dataParaDia(agora))!),
      ),
    )
    .groupBy(crmInteracoes.tipo)
    .orderBy(desc(sql`count(*)`));
  return linhas as { canal: CanalProspeccao; n: number }[];
}

const RESULTADOS = ["mandei", "respondeu", "agendou", "nao_interessado", "numero_invalido"] as const;
export type ResultadoProspeccao = (typeof RESULTADOS)[number];

/**
 * Um clique da tela. "mandei" grava o canal escolhido e marca a cobrança para daqui a 2 dias.
 * Lead sem dono passa a ser de quem clicou; as cobranças antigas dele saem da aba Hoje.
 */
export async function marcarProspeccao(
  db: Db,
  adminId: string,
  contatoId: string,
  d: { canal: string; resultado: string; quando?: string },
  agora = new Date(),
): Promise<ParaDesfazer> {
  if (!(CANAIS_PROSPECCAO as readonly string[]).includes(d.canal)) throw new Error("Escolha por onde você falou.");
  if (!(RESULTADOS as readonly string[]).includes(d.resultado)) throw new Error("Escolha o que aconteceu.");
  if (d.resultado === "agendou" && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.quando ?? "")) throw new Error("Escolha o dia e a hora da reunião.");
  const canal = d.canal as CanalProspeccao;
  const [lead] = await db.select().from(crmContatos).where(eq(crmContatos.id, contatoId));
  if (!lead) throw new Error("Esse lead não existe mais.");
  const [regAntes, tarAntes] = await Promise.all([
    db.select({ id: crmInteracoes.id }).from(crmInteracoes).where(eq(crmInteracoes.contatoId, contatoId)),
    db.select({ id: crmTarefas.id, tipo: crmTarefas.tipo, feita: crmTarefas.concluida, chave: crmTarefas.chave }).from(crmTarefas).where(eq(crmTarefas.contatoId, contatoId)),
  ]);

  if (d.resultado === "mandei") {
    const resultado = canal === "ligacao" ? "nao_atendeu" : canal === "visita" ? "falou_recepcao" : "sem_resposta";
    await registrarInteracao(
      db,
      adminId,
      contatoId,
      { tipo: canal, resultado, proximoPasso: `${somarDias(dataParaDia(agora), DIAS_PARA_COBRAR)}T09:00`, proximoTipo: canal === "ligacao" ? "ligacao" : "followup" },
      agora,
    );
  } else await registrarRapido(db, adminId, contatoId, { canal, resultado: d.resultado, quando: d.quando }, agora);

  if (!lead.responsavelId) await db.update(crmContatos).set({ responsavelId: adminId }).where(eq(crmContatos.id, contatoId));
  // só as cobranças comuns: reunião marcada e tarefa de cadência ficam como estão
  const velhas = tarAntes.filter((t) => !t.feita && !t.chave && (t.tipo === "followup" || t.tipo === "ligacao")).map((t) => t.id);
  if (velhas.length) await db.update(crmTarefas).set({ concluida: true, concluidaEm: agora }).where(inArray(crmTarefas.id, velhas));

  const antigos = new Set([...regAntes, ...tarAntes].map((x) => x.id));
  const [reg, tar] = await Promise.all([
    db.select({ id: crmInteracoes.id }).from(crmInteracoes).where(eq(crmInteracoes.contatoId, contatoId)),
    db.select({ id: crmTarefas.id }).from(crmTarefas).where(eq(crmTarefas.contatoId, contatoId)),
  ]);
  return {
    contatoId,
    em: agora.toISOString(),
    antes: {
      etapa: lead.etapa,
      motivoPerda: lead.motivoPerda,
      responsavelId: lead.responsavelId,
      proximoFollowupEm: lead.proximoFollowupEm?.toISOString() ?? null,
      proximoContato: lead.proximoContato,
      ultimoContatoEm: lead.ultimoContatoEm?.toISOString() ?? null,
    },
    registros: reg.map((x) => x.id).filter((x) => !antigos.has(x)),
    tarefasNovas: tar.map((x) => x.id).filter((x) => !antigos.has(x)),
    tarefasFeitas: velhas,
  };
}

const uuid = z.string().uuid();
const dataIso = z.string().datetime().nullable();
const esquemaDesfazer = z.object({
  contatoId: uuid,
  em: z.string().datetime(),
  antes: z.object({
    etapa: z.enum(ETAPAS_CRM),
    motivoPerda: z.string().max(500).nullable(),
    responsavelId: uuid.nullable(),
    proximoFollowupEm: dataIso,
    proximoContato: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    ultimoContatoEm: dataIso,
  }),
  registros: z.array(uuid).min(1).max(10),
  tarefasNovas: z.array(uuid).max(5),
  tarefasFeitas: z.array(uuid).max(200),
});

/** Clicou errado: tira o registro e devolve o lead como estava. Vale por 10 minutos e só se ninguém mexeu depois. */
export async function desfazerProspeccao(db: Db, adminId: string, dados: ParaDesfazer, agora = new Date()) {
  const d = esquemaDesfazer.parse(dados);
  const em = new Date(d.em);
  if (agora.getTime() - em.getTime() > 10 * 60_000) throw new Error("Passou do tempo de desfazer. Abra a ficha do lead para corrigir.");
  const [depois] = await db
    .select({ id: crmInteracoes.id })
    .from(crmInteracoes)
    .where(and(eq(crmInteracoes.contatoId, d.contatoId), ne(crmInteracoes.tipo, "nota"), gt(crmInteracoes.data, em), notInArray(crmInteracoes.id, d.registros)))
    .limit(1);
  if (depois) throw new Error("Esse lead já teve outro contato depois. Abra a ficha para corrigir.");
  // as tarefas primeiro: apaga também no Google Agenda, se já tiver ido
  const { excluirTarefa } = await import("./crm-agenda");
  const minhas = d.tarefasNovas.length
    ? await db.select({ id: crmTarefas.id }).from(crmTarefas).where(and(inArray(crmTarefas.id, d.tarefasNovas), eq(crmTarefas.contatoId, d.contatoId)))
    : [];
  for (const t of minhas) await excluirTarefa(db, adminId, t.id);
  await db.transaction(async (tx) => {
    const apagados = await tx
      .delete(crmInteracoes)
      .where(and(inArray(crmInteracoes.id, d.registros), eq(crmInteracoes.contatoId, d.contatoId), eq(crmInteracoes.usuarioId, adminId)))
      .returning({ id: crmInteracoes.id });
    if (!apagados.length) throw new Error("Isso já foi desfeito.");
    if (d.tarefasFeitas.length)
      await tx.update(crmTarefas).set({ concluida: false, concluidaEm: null }).where(and(inArray(crmTarefas.id, d.tarefasFeitas), eq(crmTarefas.contatoId, d.contatoId)));
    await tx
      .update(crmContatos)
      .set({
        ...d.antes,
        proximoFollowupEm: d.antes.proximoFollowupEm ? new Date(d.antes.proximoFollowupEm) : null,
        ultimoContatoEm: d.antes.ultimoContatoEm ? new Date(d.antes.ultimoContatoEm) : null,
        atualizadoEm: agora,
      })
      .where(eq(crmContatos.id, d.contatoId));
  });
  await registrarAuditoria(db, { adminId, acao: "crm.prospeccao.desfazer", alvo: d.contatoId, depois: { etapa: d.antes.etapa }, sucesso: true });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}
