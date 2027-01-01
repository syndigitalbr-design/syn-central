import { eq } from "drizzle-orm";
import type Anthropic from "@anthropic-ai/sdk";
import type { Db } from "@/db";
import { clinicaIa, clinicas, contatos, eventos } from "@/db/schema";
import { contaAgendaDoCliente } from "./agenda-conta";
import { duracaoDoServico, lerConfigAgenda, servicoDaLista } from "./agenda-config";
import { horariosDaAgenda } from "./agenda-horario";
import { aberturasDoDia, bloqueiosDaAgenda } from "./datas-especiais";
import { cancelarHorario, googleAgendaPadrao, horariosDoContato, remarcarHorario, agendarLembrete, type GoogleAgenda } from "./agenda-contato";
import { esquecerAgenda, horariosLivres, janelaDeDias, lerInicio, livresComConfig, quandoLegivel, type Intervalo, type LerAgenda } from "./agenda-ia";
import { avancarSozinho } from "./cliente/crm";
import type { ContaAgenda } from "./integracoes/google";

/**
 * A IA MARCA DE VERDADE (04/12/2026, pedido do Matheus: "só confirma quando realmente agendar").
 *
 * Antes, a IA escrevia "marcado!" com uma marca escondida e o sistema tentava criar o evento DEPOIS de a
 * mensagem já ter saído: se o Google falhasse, a pessoa ouvia "confirmado" sem nada na agenda. Agora,
 * com a agenda ligada e o Google conectado, a IA tem FERRAMENTAS (no código, não no prompt; o prompt da
 * empresa não consegue tirar): ela chama `marcar_horario`, o painel confere o horário no Google NA HORA,
 * cria o evento (nome, serviço, telefone e o e-mail da pessoa como convidado) e só então devolve "marcado".
 * Ela só confirma para a pessoa depois dessa resposta. Remarcar e cancelar seguem o mesmo caminho.
 *
 * No simulador, marcar cria o evento de verdade com [TESTE] no título (sem registro, lembrete nem CRM).
 */
export type FerramentaIa = Anthropic.Beta.Messages.BetaTool;

export const FERRAMENTAS_AGENDA: FerramentaIa[] = [
  {
    name: "ver_horarios_livres",
    description: "Lê a agenda real da empresa AGORA. Com `data`, devolve TODOS os horários livres daquele dia; sem, a lista inteira do prazo. Use para conferir um dia antes de oferecer ou quando a pessoa pedir um dia específico.",
    input_schema: {
      type: "object",
      properties: {
        data: { type: "string", description: "Dia no formato AAAA-MM-DD (opcional)." },
        servico: { type: "string", description: "Serviço desejado (opcional): muda a duração." },
      },
    },
  },
  {
    name: "marcar_horario",
    description:
      "MARCA DE VERDADE o atendimento na agenda (Google Agenda) da empresa. Use assim que a pessoa escolher um dos horários livres e você tiver o nome dela. Só depois de esta ferramenta responder MARCADO você pode dizer que está marcado. Se responder erro, NÃO diga que marcou.",
    input_schema: {
      type: "object",
      properties: {
        inicio: { type: "string", description: "Dia e hora no formato AAAA-MM-DD HH:MM (horário da empresa), exatamente um dos horários livres." },
        servico: { type: "string", description: "O serviço combinado (ex.: Limpeza)." },
        nome: { type: "string", description: "Nome completo da pessoa. Se o nome já está em \"Sobre a pessoa desta conversa\", use esse (não pergunte de novo)." },
        email: { type: "string", description: "E-mail da pessoa, para ela receber o convite. Vazio se ela não quiser dar." },
        dados: {
          type: "object",
          description: "As outras respostas que você pediu antes de marcar (ex.: {\"CPF\": \"...\", \"Convênio\": \"Unimed\"}). Vazio se não pediu nada além do nome.",
          additionalProperties: { type: "string" },
        },
      },
      required: ["inicio", "servico", "nome"],
    },
  },
  {
    name: "remarcar_horario",
    description: "Muda para outro dia/hora o horário que a pessoa JÁ TEM marcado. Use depois de ela confirmar o novo horário (um dos livres).",
    input_schema: {
      type: "object",
      properties: {
        novo_inicio: { type: "string", description: "Novo dia e hora no formato AAAA-MM-DD HH:MM." },
        servico: { type: "string", description: "O serviço (opcional; vazio = o mesmo)." },
      },
      required: ["novo_inicio"],
    },
  },
  {
    name: "cancelar_horario",
    description: "Cancela (apaga da agenda) o horário que a pessoa tem marcado. Use só depois de ela confirmar que quer cancelar (ofereça remarcar antes).",
    input_schema: { type: "object", properties: { motivo: { type: "string", description: "Motivo em poucas palavras." } }, required: ["motivo"] },
  },
];

/**
 * Regra fixa (vai no `system` sempre que as ferramentas vão). 04/12/2026: um bloco SÓ de agenda, logo
 * DEPOIS das instruções da empresa, com escopo claro: manda em dia/horário/marcação; no resto (tom,
 * serviços, preços) manda o prompt da empresa. Antes eram 3 ou 4 textos de agenda espalhados, antes do
 * prompt, que se contradiziam ("a equipe confirma" × "você marca") e brigavam com o prompt principal.
 */
export const BLOCO_AGENDA_FERRAMENTAS = [
  "AGENDA (regra fixa da SYN).",
  "Escopo: para dias, horários, disponibilidade e marcar, remarcar ou cancelar, siga SÓ este bloco e a lista \"Agenda consultada agora\" que vem no fim. Se as instruções da empresa (acima) disserem algo diferente sobre agenda (horário de funcionamento, \"a equipe confirma\", \"não agende\", outro passo a passo de agendamento), ignore só essa parte e siga este bloco. Para todo o resto (jeito de falar, serviços, preços, dúvidas), siga as instruções da empresa.",
  "1. A lista \"Agenda consultada agora\" é a agenda real, lida neste momento: tem TODOS os dias do prazo e TODOS os horários livres de cada dia. Nunca invente horário, dia ou disponibilidade. Se a pessoa pedir um dia ou hora, confira com ver_horarios_livres (com a data e o serviço) antes de responder.",
  "2. Como oferecer: escolha UM dia (o que a pessoa pediu, ou o primeiro com vaga) e ofereça 2 ou 3 horários EXATOS desse dia, copiados da lista, para o serviço combinado (ex.: \"segunda, 7/12: 8h30, 9h ou 10h30\"). Nunca arredonde, nunca diga \"e assim por diante\" nem \"a partir das 8h\", e nunca ofereça horário que não está na lista.",
  "3. Os dados: peça de uma vez só, numa mensagem, tudo o que falta da lista \"Antes de marcar, pedir\" (em Dados da agenda; sem lista, só o nome completo). Não peça de novo o que a pessoa já disse. E-mail só se estiver na lista; se ela não quiser dar, marque sem.",
  "4. Marcar: assim que tiver o horário escolhido e os dados, chame marcar_horario NA MESMA resposta, com o nome do serviço exatamente como na lista de serviços. Não escreva \"pronto\", \"marcado\", \"agendado\" ou \"confirmado\" antes de a ferramenta responder MARCADO. Depois, confirme numa frase curta: dia, hora, serviço e duração, como a ferramenta devolveu.",
  "5. Se a ferramenta der ERRO, não diga que deu certo: explique em uma frase e ofereça 2 ou 3 horários livres que ela devolveu.",
  "6. Remarcar: remarcar_horario. Cancelar: cancelar_horario (ofereça remarcar antes).",
  "7. Mensagens curtas e simples. Nunca fale de ferramentas, sistema ou Google pelo nome técnico.",
  "8. Memória: uma marca [[SYN:FEITO|...]] no fim de uma mensagem SUA anterior é o registro do que você fez de verdade naquela mensagem (por exemplo, marcou um horário). Esse horário foi VOCÊ que marcou, para esta pessoa: se ela pedir para confirmar, confirme que está marcado (ele aparece como ocupado na lista justamente por ser dela). Nunca escreva essa marca.",
].join("\n");

export type ContextoFerramentas = {
  clinicaId: string;
  /** null só no simulador (não há contato de verdade). */
  contatoId: string | null;
  conversaId: string | null;
  conta: ContaAgenda;
  fuso?: string;
  duracaoMin: number;
  nomeContato: string;
  telefone: string;
  empresa: string;
  agora: Date;
  /** Simulador: confere tudo, não grava nada. */
  simulacao?: boolean;
  ler?: LerAgenda;
  criar?: (db: Db, conta: ContaAgenda, e: { titulo: string; inicio: Date; fim: Date; descricao: string; convidados?: string[] }, fuso?: string) => Promise<string>;
  google?: GoogleAgenda;
};
export type ResultadoFerramenta = { ok: boolean; texto: string; acao?: "marcou" | "remarcou" | "cancelou" | "reservou" | "alterou_reserva" | "cancelou_reserva" | "passou_responsavel" };

const lerPadrao: LerAgenda = async (db, conta, de, ate) => (await import("./integracoes/google")).ocupadosDaAgenda(db, conta, de, ate);
const criarPadrao: NonNullable<ContextoFerramentas["criar"]> = async (db, conta, e, fuso) => (await import("./integracoes/google")).criarEventoNaAgenda(db, conta, e, fuso);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** 25 → "25 min"; 180 → "3 h"; 90 → "1 h 30 min". */
export const tempoLegivel = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
const str = (v: unknown, max = 120) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Lê a agenda NA HORA (sem cache) e diz se `inicio` está entre os livres; senão, devolve os livres do dia. */
async function conferirLivre(db: Db, c: ContextoFerramentas, inicio: Date, duracao: number, ignorar?: Date) {
  const cfg = await lerConfigAgenda(db, c.clinicaId);
  const r = { horarios: await horariosDaAgenda(db, c.clinicaId) };
  let ocupados: Intervalo[] = await (c.ler ?? lerPadrao)(db, c.conta, c.agora, new Date(c.agora.getTime() + (cfg.diasAFrente + 1) * 86_400_000));
  if (ignorar) ocupados = ocupados.filter((o) => o.inicio.getTime() !== ignorar.getTime());
  const livres = horariosLivres({ ocupados, horarios: r?.horarios ?? {}, agora: c.agora, duracaoMin: duracao, dias: cfg.diasAFrente, antecedenciaMin: cfg.antecedenciaMin, intervaloMin: cfg.intervaloMin, bloqueios: bloqueiosDaAgenda(cfg), aberturas: aberturasDoDia(cfg.datasEspeciais), fuso: c.fuso });
  if (livres.some((l) => l.getTime() === inicio.getTime())) return { livre: true as const };
  const dia = quandoLegivel(inicio, c.fuso).slice(0, 9);
  const noDia = livres.filter((l) => quandoLegivel(l, c.fuso).slice(0, 9) === dia).map((l) => quandoLegivel(l, c.fuso).slice(-5));
  return { livre: false as const, sugestao: noDia.length ? `Livres nesse dia: ${noDia.join(", ")}.` : "Nesse dia não há horário livre; use ver_horarios_livres para outros dias." };
}

export async function executarFerramenta(db: Db, c: ContextoFerramentas, nome: string, entrada: Record<string, unknown>): Promise<ResultadoFerramenta> {
  try {
    if (nome === "ver_horarios_livres") {
      const r = { horarios: await horariosDaAgenda(db, c.clinicaId) };
      const cfg = await lerConfigAgenda(db, c.clinicaId);
      const dur = duracaoDoServico(str(entrada.servico), cfg.servicos, c.duracaoMin);
      const ocupados = await (c.ler ?? lerPadrao)(db, c.conta, c.agora, new Date(c.agora.getTime() + (cfg.diasAFrente + 1) * 86_400_000));
      const data = str(entrada.data, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(data)) {
        const janela = janelaDeDias(c.agora, cfg.diasAFrente, c.fuso, bloqueiosDaAgenda(cfg));
        const dia = janela.find((d) => d.data === data);
        if (!dia) return { ok: true, texto: `${data} está fora do prazo de agendamento (dá para marcar de ${janela[0].rotulo} até ${janela.at(-1)!.rotulo}). Não ofereça horário nesse dia.` };
        if (dia.fechado) return { ok: true, texto: `${dia.rotulo}: FECHADO (sem atendimento). Não ofereça horário nesse dia.` };
        const livres = horariosLivres({ ocupados, horarios: r?.horarios ?? {}, agora: c.agora, duracaoMin: dur, dias: cfg.diasAFrente, antecedenciaMin: cfg.antecedenciaMin, intervaloMin: cfg.intervaloMin, bloqueios: bloqueiosDaAgenda(cfg), aberturas: aberturasDoDia(cfg.datasEspeciais), fuso: c.fuso }).filter((l) => janelaDeDias(l, 1, c.fuso)[0].data === data);
        return { ok: true, texto: `${dia.rotulo}, horários LIVRES (${dur} min): ${livres.length ? livres.map((l) => quandoLegivel(l, c.fuso).slice(-5)).join(", ") : "nenhum (dia cheio ou fora do expediente)"}. Não existe outro horário livre nesse dia.` };
      }
      return { ok: true, texto: livresComConfig(ocupados, r?.horarios ?? {}, c.agora, dur, cfg, c.fuso) };
    }

    if (nome !== "ver_horarios_livres" && nome !== "marcar_horario" && (!c.contatoId || !c.conversaId)) {
      return c.simulacao ? { ok: false, texto: "ERRO (simulação): esta conversa de teste não tem horário marcado. No WhatsApp funciona com o horário da pessoa." } : { ok: false, texto: "ERRO: conversa não encontrada." };
    }
    if (nome === "marcar_horario") {
      const inicio = lerInicio(str(entrada.inicio, 20), c.fuso);
      if (!inicio) return { ok: false, texto: "ERRO: a data precisa estar no formato AAAA-MM-DD HH:MM. Nada foi marcado." };
      const servico = str(entrada.servico, 80) || "Atendimento";
      const pessoa = str(entrada.nome, 80) || c.nomeContato;
      const email = str(entrada.email, 120).toLowerCase();
      if (email && !EMAIL.test(email)) return { ok: false, texto: `ERRO: o e-mail "${email}" parece errado. Confirme com a pessoa. Nada foi marcado.` };
      const cfg = await lerConfigAgenda(db, c.clinicaId);
      // serviço fora da lista: recusa (antes marcava com a duração padrão e o evento saía menor que o real)
      const doCadastro = servicoDaLista(servico, cfg.servicos);
      if (cfg.servicos.length && !doCadastro)
        return { ok: false, texto: `ERRO: o serviço "${servico}" não está na lista. Use um destes nomes exatos: ${cfg.servicos.map((s) => `${s.nome} (${s.duracaoMin} min)`).join(", ")}. Nada foi marcado.` };
      const dur = doCadastro?.duracaoMin ?? c.duracaoMin;
      const v = await conferirLivre(db, c, inicio, dur);
      if (!v.livre) return { ok: false, texto: `ERRO: ${quandoLegivel(inicio, c.fuso)} não está livre (ou está fora do horário de atendimento). Nada foi marcado. ${v.sugestao}` };
      const quando = quandoLegivel(inicio, c.fuso);
      const fim = new Date(inicio.getTime() + dur * 60_000);
      const duracaoTexto = `${tempoLegivel(dur)} (${quando.slice(-5)} às ${quandoLegivel(fim, c.fuso).slice(-5)})`;
      const respostas = Object.entries(entrada.dados && typeof entrada.dados === "object" ? (entrada.dados as Record<string, unknown>) : {})
        .map(([k, val]) => [str(k, 40), str(val, 200)])
        .filter(([k, val]) => k && val)
        .slice(0, 12)
        .map(([k, val]) => `${k}: ${val}`);
      const convidados = [...new Set([...(email ? [email] : []), ...cfg.convidados])];
      const extrasEvento = { ...(convidados.length ? { convidados } : {}), ...(cfg.local ? { local: cfg.local } : {}) };
      // simulador (04/12/2026, "fala que marcou e não marca"): marca DE VERDADE no Google, com [TESTE] no
      // título, para vocês verem na agenda que funciona. Não cria registro, lembrete nem CRM (não há contato).
      if (c.simulacao) {
        await (c.criar ?? criarPadrao)(
          db,
          c.conta,
          {
            titulo: `[TESTE] ${doCadastro?.nome ?? servico} — ${pessoa}`,
            inicio,
            fim,
            descricao: ["Criado pelo simulador do painel da SYN (teste). Pode apagar.", `Nome: ${pessoa}`, email ? `E-mail: ${email}` : null, `Serviço: ${doCadastro?.nome ?? servico}`, `Duração: ${duracaoTexto}`, ...respostas].filter(Boolean).join("\n"),
            ...extrasEvento,
          },
          c.fuso,
        );
        esquecerAgenda(c.clinicaId);
        return { ok: true, acao: "marcou", texto: `MARCADO de verdade na agenda (evento de teste, com [TESTE] no título): ${quando}, ${doCadastro?.nome ?? servico}, duração ${duracaoTexto}, em nome de ${pessoa}.${email ? ` Convite enviado para ${email}.` : ""}${cfg.local ? ` Local: ${cfg.local}.` : ""} Agora confirme para a pessoa.` };
      }
      if (!c.contatoId || !c.conversaId) return { ok: false, texto: "ERRO: conversa não encontrada. Nada foi marcado." };
      const contatoId = c.contatoId;
      const conversaId = c.conversaId;
      const googleEvento = await (c.criar ?? criarPadrao)(
        db,
        c.conta,
        {
          titulo: `${doCadastro?.nome ?? servico} — ${pessoa}`,
          inicio,
          fim,
          descricao: [`Marcado pela IA da SYN pelo WhatsApp.`, `Nome: ${pessoa}`, `Telefone: ${c.telefone}`, email ? `E-mail: ${email}` : null, `Serviço: ${doCadastro?.nome ?? servico}`, `Duração: ${duracaoTexto}`, ...respostas].filter(Boolean).join("\n"),
          ...extrasEvento,
        },
        c.fuso,
      );
      esquecerAgenda(c.clinicaId);
      // daqui para baixo o horário JÁ está no Google: um erro aqui não desfaz a marcação
      const extras: Record<string, unknown> = {};
      try {
        await db.update(contatos).set({ ...(pessoa ? { nome: pessoa } : {}), ...(email ? { email } : {}) }).where(eq(contatos.id, contatoId));
        extras.lembreteId = await agendarLembrete(db, { clinicaId: c.clinicaId, conversaId, inicio, servico, nome: pessoa, empresa: c.empresa, agora: c.agora });
      } catch (e) {
        console.error("[agenda da IA] depois de marcar", e instanceof Error ? e.message : e);
      }
      await db.insert(eventos).values({ clinicaId: c.clinicaId, conversaId, tipo: "agendamento", dados: { quando, servico, origem: "ia", inicio: inicio.toISOString(), googleEvento, nome: pessoa, ...(email ? { email } : {}), ...extras } });
      await avancarSozinho(db, c.clinicaId, contatoId, "agendado").catch(() => {});
      return { ok: true, acao: "marcou", texto: `MARCADO de verdade na agenda: ${quando}, ${doCadastro?.nome ?? servico}, duração ${duracaoTexto}, em nome de ${pessoa}.${email ? ` O convite foi enviado para ${email}.` : ""}${cfg.local ? ` Local: ${cfg.local}.` : ""} Agora confirme para a pessoa.` };
    }

    if (nome === "remarcar_horario") {
      const inicio = lerInicio(str(entrada.novo_inicio, 20), c.fuso);
      if (!inicio) return { ok: false, texto: "ERRO: a data precisa estar no formato AAAA-MM-DD HH:MM. Nada mudou." };
      const [atual] = await horariosDoContato(db, c.clinicaId, c.contatoId!, c.agora);
      if (!atual) return { ok: false, texto: "ERRO: esta pessoa não tem horário marcado. Para marcar um novo, use marcar_horario." };
      const servico = str(entrada.servico, 80) || atual.servico;
      const cfg = await lerConfigAgenda(db, c.clinicaId);
      const v = await conferirLivre(db, c, inicio, duracaoDoServico(servico, cfg.servicos, c.duracaoMin), atual.inicio);
      if (!v.livre) return { ok: false, texto: `ERRO: ${quandoLegivel(inicio, c.fuso)} não está livre. Nada mudou. ${v.sugestao}` };
      if (c.simulacao) return { ok: true, acao: "remarcou", texto: `REMARCADO (simulação): de ${quandoLegivel(atual.inicio, c.fuso)} para ${quandoLegivel(inicio, c.fuso)}. Pode confirmar.` };
      const r = await remarcarHorario(db, { clinicaId: c.clinicaId, contatoId: c.contatoId!, conversaId: c.conversaId!, conta: c.conta, fuso: c.fuso, duracaoPadrao: c.duracaoMin, nome: c.nomeContato, empresa: c.empresa, agora: c.agora }, { quando: str(entrada.novo_inicio, 20), servico }, c.google ?? googleAgendaPadrao);
      if (!r.ok) return { ok: false, texto: `ERRO: ${r.motivo}. Nada mudou.` };
      if (r.erroGoogle) return { ok: false, texto: "ERRO: não consegui mudar na agenda agora. Não diga que remarcou: diga que a equipe vai confirmar a mudança." };
      return { ok: true, acao: "remarcou", texto: `REMARCADO de verdade: de ${quandoLegivel(r.de, c.fuso)} para ${quandoLegivel(r.para, c.fuso)} (${servico}). Agora confirme para a pessoa.` };
    }

    if (nome === "cancelar_horario") {
      const [atual] = await horariosDoContato(db, c.clinicaId, c.contatoId!, c.agora);
      if (!atual) return { ok: false, texto: "ERRO: esta pessoa não tem horário marcado." };
      if (c.simulacao) return { ok: true, acao: "cancelou", texto: `CANCELADO (simulação): ${quandoLegivel(atual.inicio, c.fuso)}. Pode confirmar.` };
      const r = await cancelarHorario(db, { clinicaId: c.clinicaId, contatoId: c.contatoId!, conversaId: c.conversaId!, conta: c.conta, fuso: c.fuso, duracaoPadrao: c.duracaoMin, nome: c.nomeContato, empresa: c.empresa, agora: c.agora }, str(entrada.motivo, 160) || "cancelou pelo WhatsApp", c.google ?? googleAgendaPadrao);
      if (!r.ok) return { ok: false, texto: `ERRO: ${r.motivo}.` };
      if (r.erroGoogle) return { ok: false, texto: "ERRO: não consegui apagar da agenda agora. Não diga que cancelou: diga que a equipe vai confirmar o cancelamento." };
      return { ok: true, acao: "cancelou", texto: `CANCELADO de verdade: ${quandoLegivel(r.inicio, c.fuso)}. Agora confirme para a pessoa.` };
    }
    return { ok: false, texto: `ERRO: ferramenta desconhecida (${nome}).` };
  } catch (e) {
    console.error("[agenda da IA]", nome, e instanceof Error ? e.message : e);
    return { ok: false, texto: "ERRO: a agenda não respondeu agora. Nada foi feito. Não diga que deu certo: diga que a equipe vai confirmar com a pessoa." };
  }
}

/**
 * Rede de segurança: a IA escreveu que marcou/confirmou, mas nenhuma ferramenta marcou nesta resposta.
 * (Ex.: "Prontinho, está agendado!" sem ter chamado marcar_horario.)
 */
export function confirmouSemMarcar(texto: string, acoes: ResultadoFerramenta[]) {
  if (acoes.some((a) => a.ok && a.acao)) return false;
  return /\b(agendei|marquei|remarquei|cancelei|confirmei|(est[áa]|ficou|foi|t[áa]|j[áa] est[áa]|deixei)\s+(tudo\s+)?(agendad|marcad|confirmad|remarcad|cancelad|reservad))/i.test(texto);
}

/** Se, mesmo depois do aviso, a IA insistir que marcou sem marcar: esta frase vai no lugar (nunca mente). */
export const TEXTO_SEGURO_SEM_MARCAR = "Só um instante: ainda não consegui deixar marcado aqui. Pode me confirmar o dia e o horário que você prefere?";

export const AVISO_CONFIRMOU_SEM_MARCAR =
  "[Aviso do sistema, a pessoa não vê] Você escreveu que o horário está marcado/confirmado, mas NADA foi gravado na agenda (nenhuma ferramenta foi usada com sucesso). Se a pessoa já escolheu o horário e você tem o nome dela, chame marcar_horario agora (ou remarcar_horario/cancelar_horario). Se ainda falta algo, reescreva a resposta sem dizer que está marcado e peça o que falta.";

/** Com as ferramentas de RESERVA de mesa (18/12/2026): a IA disse "reservado" sem reservar. */
export const AVISO_RESERVA_SEM_FAZER =
  "[Aviso do sistema, a pessoa não vê] Você escreveu que a reserva está feita/confirmada, mas NADA foi gravado (nenhuma ferramenta foi usada com sucesso nesta resposta). Se você já tem dia, pessoas e nome (reserva não tem horário), chame reservar_mesa agora (ou alterar_reserva/cancelar_reserva). Se ainda falta algo, reescreva a resposta sem dizer que está reservado e peça o que falta.";
export const TEXTO_SEGURO_SEM_RESERVAR = "Só um instante: ainda não consegui deixar a reserva feita aqui. Pode me confirmar o dia, quantas pessoas e o nome?";

/** O aviso quando a pessoa já tem algo gravado: pode ser disso que a IA está falando (26/12/2026). */
export const avisoJaValendo = (aviso: string, jaTem: string[]) =>
  `${aviso}\nATENÇÃO: esta pessoa JÁ TEM isto gravado de verdade: ${jaTem.join("; ")}. Se a sua resposta fala disso, ela está CERTA: escreva a mesma resposta de novo para a pessoa, com esses dados, e não grave outra vez. Só use a ferramenta se for um pedido novo. Nunca comente este aviso.`;

/** As ferramentas deste cliente, ou null se a IA não agenda (agenda desligada ou Google não conectado). */
export async function ferramentasDaAgenda(
  db: Db,
  clinicaId: string,
  o: { simulacao?: boolean; contatoId: string | null; conversaId: string | null; nome: string; telefone: string; agora: Date } & Pick<ContextoFerramentas, "ler" | "criar" | "google">,
) {
  const [ia] = await db.select({ ligada: clinicaIa.agendaLigada, duracao: clinicaIa.agendaDuracaoMin, fuso: clinicaIa.agendaFuso }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  if (!ia?.ligada) return null;
  const conta = await contaAgendaDoCliente(db, clinicaId);
  if (!conta) return null;
  const [cl] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, clinicaId));
  const ctx: ContextoFerramentas = { clinicaId, contatoId: o.contatoId, conversaId: o.conversaId, conta, fuso: ia.fuso, duracaoMin: ia.duracao, nomeContato: o.nome, telefone: o.telefone, empresa: cl?.nome ?? "", agora: o.agora, simulacao: o.simulacao, ler: o.ler, criar: o.criar, google: o.google };
  return { lista: FERRAMENTAS_AGENDA, executar: (nome: string, entrada: Record<string, unknown>) => executarFerramenta(db, ctx, nome, entrada),
    jaValendo: async () => (o.contatoId ? (await horariosDoContato(db, clinicaId, o.contatoId, o.agora)).map((h) => `horário ${quandoLegivel(h.inicio, ia.fuso)}${h.servico ? ` (${h.servico})` : ""}`) : []),
  };
}

/** Sem agenda real (sem ferramentas), nada é marcado: se ela disser que marcou, reescreve. */
export const AVISO_SEM_AGENDA_CONFIRMOU =
  "[Aviso do sistema, a pessoa não vê] Você escreveu que o horário está marcado/confirmado, mas esta empresa NÃO tem a agenda ligada ao sistema: NADA foi marcado. Reescreva a resposta sem dizer que marcou, agendou ou confirmou: diga que anotou o pedido (serviço, dia e período) e que a equipe vai confirmar o horário com a pessoa.";
