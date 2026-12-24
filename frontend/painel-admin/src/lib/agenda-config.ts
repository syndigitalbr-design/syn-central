import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import {
  clinicaAgenda,
  type BloqueioAgenda,
  type CombinadosAgenda,
  type DataEspecial,
  type Horarios,
  type ProfissionalAgenda,
  type ServicoAgenda,
} from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";

/**
 * BASE DA AGENDA (03/12/2026). Tudo o que a IA precisa para agendar certo, num lugar só: serviços
 * com duração, quem atende, regras de horário, dias fechados, o que pedir à pessoa e os combinados.
 * A aba Agenda do cliente edita; a IA recebe um resumo pronto (blocoRegrasAgenda); a "ficha" é o
 * texto para mandar ao cliente preencher pelo WhatsApp.
 */
export type ConfigAgenda = {
  servicos: ServicoAgenda[];
  profissionais: ProfissionalAgenda[];
  antecedenciaMin: number;
  diasAFrente: number;
  intervaloMin: number;
  bloqueios: BloqueioAgenda[];
  pedir: string[];
  combinados: CombinadosAgenda;
  /** Lembrete no WhatsApp antes do horário (horas; 0 = sem lembrete) e o texto ("" = padrão). */
  lembreteHoras: number;
  lembreteTexto: string;
  /** E-mails da equipe que recebem o convite de todo horário marcado pela IA. */
  convidados: string[];
  /** Endereço ou link que vai no evento. */
  local: string;
  /** Só leitura (24/12/2026): datas especiais, salvas à parte (src/lib/datas-especiais.ts). */
  datasEspeciais?: DataEspecial[];
};

export const AGENDA_PADRAO: ConfigAgenda = {
  servicos: [],
  profissionais: [],
  antecedenciaMin: 60,
  diasAFrente: 7,
  intervaloMin: 0,
  bloqueios: [],
  pedir: [],
  combinados: {},
  lembreteHoras: 24,
  lembreteTexto: "",
  convidados: [],
  local: "",
};

/** O que a IA pode pedir à pessoa antes de confirmar o horário. */
export const PEDIR_AO_AGENDAR = [
  { id: "nome", rotulo: "Nome completo" },
  { id: "nascimento", rotulo: "Data de nascimento" },
  { id: "cpf", rotulo: "CPF" },
  { id: "email", rotulo: "E-mail" },
  { id: "convenio", rotulo: "Convênio ou particular" },
  { id: "primeira", rotulo: "Se é a primeira vez" },
  { id: "motivo", rotulo: "Motivo da consulta / o que sente" },
  { id: "profissional", rotulo: "Profissional de preferência" },
  { id: "indicacao", rotulo: "Como conheceu a clínica" },
] as const;

/** Os combinados, na ordem da tela, com a pergunta que ajuda a preencher. */
export const COMBINADOS: {
  id: keyof CombinadosAgenda;
  rotulo: string;
  ajuda: string;
}[] = [
  {
    id: "confirmacao",
    rotulo: "Confirmação",
    ajuda:
      "Como o horário é confirmado? Ex.: “a clínica confirma no dia anterior pelo WhatsApp”.",
  },
  {
    id: "cancelamento",
    rotulo: "Cancelar ou remarcar",
    ajuda: "Com quanta antecedência pode cancelar/remarcar? Tem taxa?",
  },
  {
    id: "atraso",
    rotulo: "Atrasos",
    ajuda: "Quanto tempo de tolerância? O que acontece se passar?",
  },
  {
    id: "preparo",
    rotulo: "Preparo e o que levar",
    ajuda:
      "Jejum, documentos, exames, roupa… o que a pessoa precisa saber antes.",
  },
  {
    id: "pagamento",
    rotulo: "Pagamento e convênios",
    ajuda: "Formas de pagamento, se aceita convênio (quais), sinal antecipado…",
  },
  {
    id: "chegada",
    rotulo: "Endereço e como chegar",
    ajuda:
      "Endereço completo, ponto de referência, estacionamento, acessibilidade.",
  },
  {
    id: "outros",
    rotulo: "Outros combinados",
    ajuda:
      "Acompanhante, idade mínima, crianças, pets… o que mais a IA precisa saber.",
  },
];

const NOMES_DIA: Record<keyof Horarios, string> = {
  seg: "segunda",
  ter: "terça",
  qua: "quarta",
  qui: "quinta",
  sex: "sexta",
  sab: "sábado",
  dom: "domingo",
};
const ORDEM_DIAS: (keyof Horarios)[] = [
  "seg",
  "ter",
  "qua",
  "qui",
  "sex",
  "sab",
  "dom",
];

const texto = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
const inteiro = (v: unknown, min: number, max: number, padrao: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
};
const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Confere e limpa o que veio da tela (nada de lixo no banco, listas com tamanho máximo). */
export function limparConfig(
  d: Partial<Record<keyof ConfigAgenda, unknown>>,
): ConfigAgenda {
  const lista = (v: unknown) =>
    (Array.isArray(v) ? v : []) as Record<string, unknown>[];
  const servicos = lista(d.servicos)
    .map((s) => ({
      nome: texto(s.nome, 80),
      duracaoMin: inteiro(s.duracaoMin, 5, 600, 60),
      preco: texto(s.preco, 60),
      observacao: texto(s.observacao, 300),
    }))
    .filter((s) => s.nome)
    .slice(0, 60);
  const profissionais = lista(d.profissionais)
    .map((p) => ({
      nome: texto(p.nome, 80),
      funcao: texto(p.funcao, 80),
      quando: texto(p.quando, 160),
      observacao: texto(p.observacao, 300),
    }))
    .filter((p) => p.nome)
    .slice(0, 40);
  const bloqueios = lista(d.bloqueios)
    .map((b) => {
      const de = texto(b.de, 10);
      const ate = texto(b.ate, 10) || de;
      return { de, ate: ate < de ? de : ate, motivo: texto(b.motivo, 80) };
    })
    .filter((b) => DATA.test(b.de) && DATA.test(b.ate))
    .sort((a, b) => a.de.localeCompare(b.de))
    .slice(0, 100);
  const validos = new Set<string>(PEDIR_AO_AGENDAR.map((p) => p.id));
  const pedir = [
    ...new Set((Array.isArray(d.pedir) ? d.pedir : []).map(String)),
  ].filter((p) => validos.has(p));
  const c = (
    d.combinados && typeof d.combinados === "object" ? d.combinados : {}
  ) as Record<string, unknown>;
  const combinados: CombinadosAgenda = {};
  for (const { id } of COMBINADOS) {
    const t = texto(c[id], 1000);
    if (t) combinados[id] = t;
  }
  return {
    servicos,
    profissionais,
    antecedenciaMin: inteiro(d.antecedenciaMin, 0, 7 * 24 * 60, 60),
    diasAFrente: inteiro(d.diasAFrente, 1, 60, 7),
    intervaloMin: inteiro(d.intervaloMin, 0, 240, 0),
    bloqueios,
    pedir,
    combinados,
    lembreteHoras: inteiro(d.lembreteHoras, 0, 72, 24),
    lembreteTexto: texto(d.lembreteTexto, 600),
    convidados: [
      ...new Set(
        (Array.isArray(d.convidados) ? d.convidados : String(d.convidados ?? "").split(/[\s,;]+/))
          .map((e) => texto(e, 120).toLowerCase())
          .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)),
      ),
    ].slice(0, 10),
    local: texto(d.local, 300),
  };
}

export async function lerConfigAgenda(
  db: Db,
  clinicaId: string,
): Promise<ConfigAgenda> {
  const [r] = await db
    .select()
    .from(clinicaAgenda)
    .where(eq(clinicaAgenda.clinicaId, clinicaId));
  if (!r) return { ...AGENDA_PADRAO };
  return {
    servicos: r.servicos,
    profissionais: r.profissionais,
    antecedenciaMin: r.antecedenciaMin,
    diasAFrente: r.diasAFrente,
    intervaloMin: r.intervaloMin,
    bloqueios: r.bloqueios,
    pedir: r.pedir,
    combinados: r.combinados,
    lembreteHoras: r.lembreteHoras,
    lembreteTexto: r.lembreteTexto,
    convidados: r.convidados,
    local: r.local,
    datasEspeciais: r.datasEspeciais,
  };
}

export async function salvarConfigAgenda(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  bruto: Partial<Record<keyof ConfigAgenda, unknown>>,
) {
  const c = limparConfig(bruto);
  const agora = new Date();
  await db
    .insert(clinicaAgenda)
    .values({ clinicaId, ...c, atualizadoEm: agora })
    .onConflictDoUpdate({
      target: clinicaAgenda.clinicaId,
      set: { ...c, atualizadoEm: agora },
    });
  const { esquecerAgenda } = await import("./agenda-ia");
  esquecerAgenda(clinicaId);
  await registrarAuditoria(db, {
    adminId,
    acao: "ia.agenda.base",
    alvo: clinicaId,
    depois: c,
    sucesso: true,
  });
  avisarTelaMudou();
  return c;
}

/** "AAAA-MM-DD" → "DD/MM/AAAA". */
export const dataBr = (d: string) => d.split("-").reverse().join("/");

/** O dia (AAAA-MM-DD, Brasília) está fechado? */
export function diaFechado(dia: string, bloqueios: BloqueioAgenda[]) {
  return bloqueios.some((b) => dia >= b.de && dia <= b.ate);
}

/** Duração do serviço combinado (pelo nome, sem ligar para acento/maiúscula); senão, a padrão. */
export function duracaoDoServico(
  servico: string,
  servicos: ServicoAgenda[],
  padrao: number,
) {
  return servicoDaLista(servico, servicos)?.duracaoMin ?? padrao;
}

/** O serviço da lista com esse nome (igual, ou um contém o outro; sem acento e maiúscula). */
export function servicoDaLista(servico: string, servicos: ServicoAgenda[]) {
  const norm = (t: string) =>
    t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const alvo = norm(servico);
  if (!alvo) return null;
  return (
    servicos.find((s) => norm(s.nome) === alvo) ??
    servicos.find(
      (s) => alvo.includes(norm(s.nome)) || norm(s.nome).includes(alvo),
    ) ??
    null
  );
}

/** Horário de atendimento em texto ("segunda: 08:00–12:00, 13:00–18:00"). */
export function horariosEmTexto(h: Partial<Horarios>) {
  return ORDEM_DIAS.map(
    (d) =>
      `${NOMES_DIA[d]}: ${(h[d] ?? []).length ? (h[d] ?? []).map(([a, b]) => `${a}–${b}`).join(", ") : "fechado"}`,
  );
}

/** O que a IA recebe sobre a agenda deste cliente ("" = nada preenchido). */
export function blocoRegrasAgenda(c: ConfigAgenda, hoje: string, real = false): string {
  const linhas: string[] = [];
  if (c.servicos.length) {
    linhas.push(
      "Serviços que se agendam (nome, duração na agenda, preço e observação):",
    );
    for (const s of c.servicos)
      linhas.push(
        `- ${s.nome}: ${s.duracaoMin} min${s.preco ? ` · ${s.preco}` : ""}${s.observacao ? ` · ${s.observacao}` : ""}`,
      );
    linhas.push(
      real ? "Ao marcar, use o nome do serviço exatamente como está nesta lista." : "Na marca de agendamento, escreva o nome do serviço exatamente como está nesta lista.",
    );
  }
  if (c.profissionais.length) {
    linhas.push("Quem atende:");
    for (const p of c.profissionais)
      linhas.push(
        `- ${p.nome}${p.funcao ? ` (${p.funcao})` : ""}${p.quando ? `: ${p.quando}` : ""}${p.observacao ? ` · ${p.observacao}` : ""}`,
      );
  }
  const futuros = c.bloqueios.filter((b) => b.ate >= hoje);
  if (futuros.length) {
    linhas.push(
      "Dias SEM atendimento (não ofereça nem aceite horários nesses dias):",
    );
    for (const b of futuros)
      linhas.push(
        `- ${b.de === b.ate ? dataBr(b.de) : `de ${dataBr(b.de)} a ${dataBr(b.ate)}`}${b.motivo ? ` (${b.motivo})` : ""}`,
      );
  }
  const pedir = PEDIR_AO_AGENDAR.filter((p) => c.pedir.includes(p.id)).map(
    (p) => p.rotulo.toLowerCase(),
  );
  if (pedir.length)
    linhas.push(
      real
        ? `Antes de marcar, pedir (tudo de uma vez, numa mensagem só, sem parecer formulário): ${pedir.join(", ")}.`
        : `Antes de confirmar um horário, peça (de forma natural, sem parecer formulário): ${pedir.join(", ")}.`,
    );
  const comb = COMBINADOS.filter((k) => c.combinados[k.id]);
  if (comb.length) {
    linhas.push(
      "Combinados da agenda (explique quando fizer sentido, sem inventar nada além disto):",
    );
    for (const k of comb) linhas.push(`- ${k.rotulo}: ${c.combinados[k.id]}`);
  }
  if (!linhas.length) return "";
  return [real ? "Dados da agenda deste cliente:" : "Regras de agendamento deste cliente:", ...linhas].join("\n");
}

/** Quanto da base da agenda está preenchido (para a tela mostrar o que falta). */
export function progressoAgenda(
  c: ConfigAgenda,
  extra: { iaPodeAgendar: boolean; temGoogle: boolean; temHorario: boolean },
) {
  // essencial (03/12/2026): sem estes 4, a IA não agenda sozinha; os outros deixam o atendimento melhor
  const itens = [
    { id: "ligada", nome: "A IA pode agendar", feito: extra.iaPodeAgendar, essencial: true, falta: "Ligue “A IA marca horários sozinha”." },
    { id: "google", nome: "Google Agenda do cliente", feito: extra.temGoogle, essencial: true, falta: "O cliente conecta o Google dele no painel dele, em Agenda." },
    { id: "horario", nome: "Horário de atendimento", feito: extra.temHorario, essencial: true, falta: "Preencha os dias e horas em que atende." },
    { id: "servicos", nome: "Serviços e duração", feito: c.servicos.length > 0, essencial: true, falta: "Cadastre o que a IA pode marcar e quanto tempo cada um dura." },
    { id: "profissionais", nome: "Quem atende", feito: c.profissionais.length > 0, essencial: false, falta: "" },
    { id: "pedir", nome: "O que pedir ao agendar", feito: c.pedir.length > 0, essencial: false, falta: "" },
    { id: "combinados", nome: "Combinados (cancelar, atraso, pagamento…)", feito: Object.keys(c.combinados).length >= 3, essencial: false, falta: "" },
  ];
  return {
    itens,
    feitos: itens.filter((i) => i.feito).length,
    total: itens.length,
    faltaEssencial: itens.filter((i) => i.essencial && !i.feito),
  };
}

/** Ficha para mandar ao cliente pelo WhatsApp: ele responde e a gente preenche a aba Agenda. */
export function fichaParaCliente(nomeCliente: string) {
  return [
    `Olá! Para a IA da ${nomeCliente} agendar certinho, precisamos de algumas informações. Pode responder aqui mesmo, do seu jeito:`,
    "",
    "*1. Horário de atendimento*",
    "Quais dias e horários vocês atendem? Tem pausa para almoço?",
    "",
    "*2. Serviços*",
    "Quais serviços a IA pode agendar? Para cada um: quanto tempo dura e o preço (ou “sob avaliação”).",
    "",
    "*3. Quem atende*",
    "Nome de cada profissional, o que faz e em quais dias/horários atende.",
    "",
    "*4. Regras de horário*",
    "Com quanta antecedência no mínimo dá para marcar? Até quantos dias para a frente? Precisa de folga entre um atendimento e outro?",
    "",
    "*5. Dias fechados*",
    "Algum feriado, férias ou dia sem atendimento nas próximas semanas?",
    "",
    "*6. O que pedir ao paciente*",
    "O que a IA deve perguntar antes de confirmar? (nome completo, data de nascimento, CPF, convênio, se é a primeira vez…)",
    "",
    "*7. Combinados*",
    "• Como vocês confirmam o horário?",
    "• Cancelar ou remarcar: com quanta antecedência? Tem taxa?",
    "• Atrasos: quanto tempo de tolerância?",
    "• Preparo: a pessoa precisa levar algo ou fazer algo antes?",
    "• Pagamento: formas aceitas e convênios.",
    "• Endereço, ponto de referência e estacionamento.",
    "• Querem que a IA mande um lembrete antes do horário? Quanto tempo antes (ex.: 1 dia, 2 horas)?",
    "",
    "Obrigado! 😊",
  ].join("\n");
}

/** Hoje em Brasília, "AAAA-MM-DD". */
export const hojeBrasilia = (agora = new Date()) =>
  new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);


// a frase simples fica num arquivo sem banco, para a tela (navegador) também usar
export { resumoQuandoMarca } from "./agenda-resumo";
