import { eq, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { crmContatos, crmInteracoes, TIPOS_INTERACAO } from "@/db/schema";
import { moverEtapa } from "./crm";
import { registrarInteracao } from "./crm-interacoes";
import { registrarNaSessao } from "./crm-mineracao";

/**
 * FUNIL DE PROSPECÇÃO (03/12/2026, pedido do Matheus): ver o que aconteceu com CADA lead, separado
 * por nicho e por canal (WhatsApp, ligação, Instagram, e-mail, LinkedIn, visita).
 * A "situação" sai da etapa do lead e do último contato registrado:
 *   novo → mensagem enviada (esperando) → não respondeu (2 dias sem resposta) → respondeu →
 *   interessado → reunião → negociando → fechou · ou sem interesse / número errado / perdido.
 */
import {
  CANAIS_PROSPECCAO,
  type CanalProspeccao,
  DIAS_PARA_NAO_RESPONDEU,
  RESPOSTA,
  type Resultado,
  SITUACOES,
  type Situacao,
} from "./crm-funil-base";
export * from "./crm-funil-base";

type Lead = typeof crmContatos.$inferSelect;
type Inter = {
  contatoId: string;
  tipo: (typeof TIPOS_INTERACAO)[number];
  resultado: Resultado | null;
  data: Date;
};

/** A situação do lead hoje. `ultimos` = os contatos dele (sem anotações), do mais antigo ao mais novo. */
export function situacaoDoLead(
  l: Pick<Lead, "etapa" | "motivoPerda">,
  ultimos: Pick<Inter, "resultado" | "data">[],
  agora: Date,
): Situacao {
  const ultimo = ultimos.at(-1);
  if (l.etapa === "fechado") return "fechado";
  if (l.etapa === "perdido") {
    const m = (l.motivoPerda ?? "").toLowerCase();
    if (
      /n[úu]mero|e-?mail errado|inv[áa]lido/.test(m) ||
      ultimo?.resultado === "numero_invalido"
    )
      return "numero_errado";
    if (/interesse/.test(m) || ultimo?.resultado === "nao_interessado")
      return "sem_interesse";
    return "perdido";
  }
  if (l.etapa === "reuniao") return "reuniao";
  if (l.etapa === "proposta" || l.etapa === "negociacao") return "negociando";
  if (
    ultimos.some(
      (i) => i.resultado === "interessado" || i.resultado === "agendou",
    )
  )
    return "interessado";
  if (
    l.etapa === "respondeu" ||
    l.etapa === "conversando" ||
    ultimos.some((i) => i.resultado && RESPOSTA.includes(i.resultado))
  )
    return "respondeu";
  if (!ultimo) return "novo";
  if (ultimo.resultado === "numero_invalido") return "numero_errado";
  return agora.getTime() - ultimo.data.getTime() >=
    DIAS_PARA_NAO_RESPONDEU * 86_400_000
    ? "nao_respondeu"
    : "enviado";
}

export type FiltroFunil = {
  nicho?: string;
  cidade?: string;
  grupo?: string;
  situacao?: string;
  canal?: string;
  responsavel?: string;
  busca?: string;
};

export type LeadDoFunil = Lead & {
  situacao: Situacao;
  tentativas: number;
  canais: CanalProspeccao[];
  ultimo: { tipo: string; resultado: Resultado | null; data: Date } | null;
};

export type LinhaResumo = {
  chave: string;
  leads: number;
  contatados: number;
  responderam: number;
  interessados: number;
  reunioes: number;
  fechados: number;
  semInteresse: number;
  tentativas: number;
};

const vazio = (chave: string): LinhaResumo => ({
  chave,
  leads: 0,
  contatados: 0,
  responderam: 0,
  interessados: 0,
  reunioes: 0,
  fechados: 0,
  semInteresse: 0,
  tentativas: 0,
});
const normal = (s: string | null | undefined) => (s ?? "").trim();

/** Tudo da prospecção: leads com situação, contagens, resumo por nicho e por canal. */
export async function funilDeProspeccao(
  db: Db,
  f: FiltroFunil = {},
  agora = new Date(),
) {
  const [todos, inters] = await Promise.all([
    db.select().from(crmContatos),
    db
      .select({
        contatoId: crmInteracoes.contatoId,
        tipo: crmInteracoes.tipo,
        resultado: crmInteracoes.resultado,
        data: crmInteracoes.data,
      })
      .from(crmInteracoes)
      .where(ne(crmInteracoes.tipo, "nota")),
  ]);
  const porLead = new Map<string, Inter[]>();
  for (const i of inters.sort((a, b) => a.data.getTime() - b.data.getTime())) {
    const l = porLead.get(i.contatoId) ?? [];
    l.push(i as Inter);
    porLead.set(i.contatoId, l);
  }

  const comSituacao: LeadDoFunil[] = todos.map((l) => {
    const is = porLead.get(l.id) ?? [];
    const canais = [
      ...new Set(
        is
          .map((i) => i.tipo)
          .filter((t): t is CanalProspeccao =>
            (CANAIS_PROSPECCAO as readonly string[]).includes(t),
          ),
      ),
    ];
    const u = is.at(-1);
    return {
      ...l,
      situacao: situacaoDoLead(l, is, agora),
      tentativas: is.length,
      canais,
      ultimo: u ? { tipo: u.tipo, resultado: u.resultado, data: u.data } : null,
    };
  });

  // filtros que valem para tudo (os chips de situação e de nicho mostram os números já filtrados pelo resto)
  const busca = normal(f.busca).toLowerCase();
  const base = comSituacao.filter(
    (l) =>
      (!f.cidade ||
        normal(l.cidade).toLowerCase() === f.cidade.toLowerCase()) &&
      (!f.grupo || normal(l.origem) === f.grupo) &&
      (!f.responsavel || l.responsavelId === f.responsavel) &&
      (!f.canal || l.canais.includes(f.canal as CanalProspeccao)) &&
      (!busca ||
        [
          l.empresa,
          l.whatsapp,
          l.telefone,
          l.instagram,
          l.bairro,
          l.porque,
        ].some((v) => normal(v).toLowerCase().includes(busca))),
  );
  const doNicho = f.nicho
    ? base.filter(
        (l) => normal(l.nicho).toLowerCase() === f.nicho!.toLowerCase(),
      )
    : base;
  const lista = f.situacao
    ? doNicho.filter((l) => l.situacao === f.situacao)
    : doNicho;

  const contagem = Object.fromEntries(SITUACOES.map((s) => [s, 0])) as Record<
    Situacao,
    number
  >;
  for (const l of doNicho) contagem[l.situacao]++;

  // por nicho (sobre `base`: todos os nichos, para comparar)
  const nichos = new Map<string, LinhaResumo>();
  for (const l of base) {
    const k = normal(l.nicho) || "Sem nicho";
    const r = nichos.get(k) ?? vazio(k);
    r.leads++;
    if (l.tentativas) r.contatados++;
    if (
      [
        "respondeu",
        "interessado",
        "reuniao",
        "negociando",
        "fechado",
        "sem_interesse",
      ].includes(l.situacao) &&
      l.tentativas
    )
      r.responderam++;
    if (
      ["interessado", "reuniao", "negociando", "fechado"].includes(l.situacao)
    )
      r.interessados++;
    if (["reuniao", "negociando", "fechado"].includes(l.situacao)) r.reunioes++;
    if (l.situacao === "fechado") r.fechados++;
    if (l.situacao === "sem_interesse") r.semInteresse++;
    r.tentativas += l.tentativas;
    nichos.set(k, r);
  }

  // por canal (sobre os leads do nicho escolhido): cada lead conta uma vez em cada canal que foi usado
  const ids = new Set(doNicho.map((l) => l.id));
  const canais = new Map<
    CanalProspeccao,
    LinhaResumo & {
      leadsSet: Set<string>;
      resp: Set<string>;
      inter: Set<string>;
      reun: Set<string>;
      sem: Set<string>;
    }
  >();
  for (const [id, is] of porLead) {
    if (!ids.has(id)) continue;
    for (const i of is) {
      if (!(CANAIS_PROSPECCAO as readonly string[]).includes(i.tipo)) continue;
      const c = i.tipo as CanalProspeccao;
      const r = canais.get(c) ?? {
        ...vazio(c),
        leadsSet: new Set(),
        resp: new Set(),
        inter: new Set(),
        reun: new Set(),
        sem: new Set(),
      };
      r.tentativas++;
      r.leadsSet.add(id);
      if (i.resultado && RESPOSTA.includes(i.resultado)) r.resp.add(id);
      if (i.resultado === "interessado" || i.resultado === "agendou")
        r.inter.add(id);
      if (i.resultado === "agendou") r.reun.add(id);
      if (i.resultado === "nao_interessado") r.sem.add(id);
      canais.set(c, r);
    }
  }
  const fechadosIds = new Set(
    doNicho.filter((l) => l.situacao === "fechado").map((l) => l.id),
  );
  const porCanal: LinhaResumo[] = CANAIS_PROSPECCAO.filter((c) =>
    canais.has(c),
  ).map((c) => {
    const r = canais.get(c)!;
    return {
      chave: c,
      leads: r.leadsSet.size,
      contatados: r.leadsSet.size,
      responderam: r.resp.size,
      interessados: r.inter.size,
      reunioes: r.reun.size,
      fechados: [...r.leadsSet].filter((id) => fechadosIds.has(id)).length,
      semInteresse: r.sem.size,
      tentativas: r.tentativas,
    };
  });

  // a ordem da lista: quem precisa de ação primeiro
  const ordem: Situacao[] = [
    "respondeu",
    "interessado",
    "nao_respondeu",
    "novo",
    "enviado",
    "reuniao",
    "negociando",
    "fechado",
    "sem_interesse",
    "numero_errado",
    "perdido",
  ];
  lista.sort(
    (a, b) =>
      ordem.indexOf(a.situacao) - ordem.indexOf(b.situacao) ||
      (a.ultimo?.data.getTime() ?? a.criadoEm.getTime()) -
        (b.ultimo?.data.getTime() ?? b.criadoEm.getTime()),
  );

  const valores = (k: (l: LeadDoFunil) => string | null) =>
    [...new Set(comSituacao.map((l) => normal(k(l))).filter(Boolean))].sort(
      (a, b) => a.localeCompare(b, "pt-BR"),
    );
  return {
    lista,
    contagem,
    total: doNicho.length,
    porNicho: [...nichos.values()].sort((a, b) => b.leads - a.leads),
    porCanal,
    opcoes: {
      cidades: valores((l) => l.cidade),
      grupos: valores((l) => l.origem),
      nichos: valores((l) => l.nicho),
    },
  };
}

/**
 * Botão rápido do funil: grava o contato pelo canal escolhido. Igual à sessão de prospecção, mais:
 * "número errado" tira o lead da lista (Perdido, motivo "Número errado").
 */
export async function registrarRapido(
  db: Db,
  adminId: string | null,
  contatoId: string,
  d: { canal: string; resultado: string; quando?: string },
  agora = new Date(),
) {
  if (!(CANAIS_PROSPECCAO as readonly string[]).includes(d.canal))
    throw new Error("Escolha o canal.");
  if (d.resultado === "numero_invalido") {
    const motivo = d.canal === "email" ? "E-mail errado" : "Número errado";
    await db
      .update(crmContatos)
      .set({
        motivoPerda: motivo,
        proximoFollowupEm: null,
        proximoContato: null,
        atualizadoEm: agora,
      })
      .where(eq(crmContatos.id, contatoId));
    await moverEtapa(db, adminId, contatoId, "perdido");
    await registrarInteracao(
      db,
      adminId,
      contatoId,
      { tipo: d.canal as CanalProspeccao, resultado: "numero_invalido" },
      agora,
    );
    return { etapa: "perdido" as const };
  }
  return registrarNaSessao(
    db,
    adminId,
    contatoId,
    { tipo: d.canal, resultado: d.resultado, quando: d.quando },
    agora,
  );
}
