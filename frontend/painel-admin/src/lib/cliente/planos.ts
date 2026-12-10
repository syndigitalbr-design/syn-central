/**
 * O QUE CADA PLANO LIBERA NO PAINEL DO CLIENTE (28/11/2026, pedido do Breno).
 *
 * Segue o que o site de vendas promete (src/lib/site/conteudo.ts):
 *  - SYN START  → painel BÁSICO: Início, Conversas, WhatsApp, Configurações e o relatório básico.
 *  - SYN PRO    → painel INTERMEDIÁRIO: + relatório intermediário (comparação, velocidade, horários e planilha)
 *                  e os Painéis de BI (gráficos de evolução, mapa de horários, quem resolveu).
 *  - SYN ELITE  → painel COMPLETO: + relatório detalhado (resultados, recomendações, mapa), CRM e follow-up.
 *  - SYN PERSONALIZADO → tudo liberado (montado junto com a SYN).
 *
 * O que o plano não libera continua VISÍVEL (com cadeado). Ao abrir, o cliente vê o que ganha e o
 * botão para mudar de plano.
 *
 * O plano fica no campo `clinicas.plano` (texto que o admin escolhe em Clínicas → Acesso).
 * Sem plano escolhido (clientes antigos), tudo fica liberado: ninguém perde acesso de surpresa.
 */

export type NivelPlano = "start" | "pro" | "elite";
export type RecursoPainel = "relatorioCompleto" | "relatorioElite" | "bi" | "crm" | "followup";

/** As opções que o admin escolhe (o texto é o que aparece no cartão "Plano Atual"). */
export const PLANOS_PAINEL = ["SYN TESTE GRÁTIS", "SYN START", "SYN PRO", "SYN ELITE", "SYN PERSONALIZADO"] as const;
/** Os planos pagos (sem o teste grátis): os que entram em contrato. */
export const PLANOS_PAGOS = PLANOS_PAINEL.filter((p) => !/teste/i.test(p));

const ORDEM: NivelPlano[] = ["start", "pro", "elite"];

export const NOME_PLANO: Record<NivelPlano, string> = { start: "SYN START", pro: "SYN PRO", elite: "SYN ELITE" };
export const NOME_PAINEL: Record<NivelPlano, string> = {
  start: "Painel básico",
  pro: "Painel intermediário",
  elite: "Painel completo",
};

/** O plano mais simples que libera cada recurso. */
export const PLANO_MINIMO: Record<RecursoPainel, NivelPlano> = {
  relatorioCompleto: "pro",
  relatorioElite: "elite",
  bi: "pro",
  crm: "elite",
  followup: "elite",
};

/** Texto do plano (como está no banco) → nível. Vazio ou desconhecido = completo (não tira acesso). */
export function nivelDoPlano(plano: string | null | undefined): NivelPlano {
  const p = (plano ?? "").toLowerCase();
  if (/elite|personalizado/.test(p)) return "elite";
  if (/\bpro\b|professional/.test(p)) return "pro";
  if (/start/.test(p)) return "start";
  return "elite";
}

export function temAcesso(plano: string | null | undefined, recurso: RecursoPainel): boolean {
  return ORDEM.indexOf(nivelDoPlano(plano)) >= ORDEM.indexOf(PLANO_MINIMO[recurso]);
}

/** Erro padrão quando alguém tenta usar (pelo servidor) o que o plano não libera. */
export function exigirAcesso(plano: string | null | undefined, recurso: RecursoPainel) {
  if (!temAcesso(plano, recurso)) throw new Error(`Disponível a partir do plano ${NOME_PLANO[PLANO_MINIMO[recurso]]}.`);
}

/** Textos do convite para mudar de plano, por recurso (o número de tentativas segue FOLLOWUP_MAX). */
export const CONVITE: Record<RecursoPainel, { titulo: string; texto: string; ganhos: string[] }> = {
  relatorioCompleto: {
    titulo: "Relatório com comparação e velocidade",
    texto: "Veja se o atendimento melhorou, o quanto a IA é mais rápida que a equipe e em que horas os clientes mais procuram você.",
    ganhos: ["Comparação com o período anterior", "Velocidade de resposta: IA x sua equipe", "Dias e horários com mais mensagens", "Planilha para baixar"],
  },
  relatorioElite: {
    titulo: "Relatório detalhado com recomendações",
    texto: "Os resultados em dinheiro, quem está esperando resposta agora e o que fazer para vender mais.",
    ganhos: ["Do primeiro contato à venda, em reais", "Recomendações feitas com os seus números", "Mapa completo de dias e horas", "Quem está esperando resposta agora"],
  },
  bi: {
    titulo: "Painéis de inteligência de negócios (BI)",
    texto: "Gráficos que mostram como o seu atendimento evolui dia a dia, os horários de mais movimento e quanto a IA resolve sozinha.",
    ganhos: ["Evolução das mensagens dia a dia: IA x sua equipe", "Comparação com o período anterior", "Mapa dos dias e horários de mais movimento", "Quanto a IA resolve sem precisar da equipe"],
  },
  crm: {
    titulo: "CRM: o funil dos seus clientes",
    texto: "Acompanhe cada cliente do primeiro “oi” até a venda, sem planilha e sem perder ninguém no caminho.",
    ganhos: [
      "Funil com arrastar: novo, em conversa, agendado, cliente",
      "Valor de cada negociação e total em aberto",
      "Data do próximo contato e anotações",
      "Taxa de conversão da sua empresa",
    ],
  },
  followup: {
    titulo: "Follow-up automático",
    texto: "A IA retoma sozinha as conversas que pararam e traz de volta clientes que iam se perder.",
    ganhos: ["Mensagem automática para quem parou de responder", "Você escolhe depois de quantas horas", "Até 5 tentativas por conversa"],
  },
};
