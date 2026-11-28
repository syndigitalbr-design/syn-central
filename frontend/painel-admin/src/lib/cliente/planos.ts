/**
 * O QUE CADA PLANO LIBERA NO PAINEL DO CLIENTE (28/11/2026, pedido do Breno).
 *
 * Segue o que o site de vendas promete (src/lib/site/conteudo.ts):
 *  - SYN START  → painel BÁSICO: Início, Conversas, WhatsApp, Configurações e o relatório básico.
 *  - SYN PRO    → painel INTERMEDIÁRIO: + relatório completo com dashboard (e a planilha).
 *  - SYN ELITE  → painel COMPLETO: + CRM e follow-up automático.
 *  - SYN PERSONALIZADO → tudo liberado (montado junto com a SYN).
 *
 * O que o plano não libera continua VISÍVEL (com cadeado). Ao abrir, o cliente vê o que ganha e o
 * botão para mudar de plano.
 *
 * O plano fica no campo `clinicas.plano` (texto que o admin escolhe em Clínicas → Acesso).
 * Sem plano escolhido (clientes antigos), tudo fica liberado: ninguém perde acesso de surpresa.
 */

export type NivelPlano = "start" | "pro" | "elite";
export type RecursoPainel = "relatorioCompleto" | "crm" | "followup";

/** As opções que o admin escolhe (o texto é o que aparece no cartão "Plano Atual"). */
export const PLANOS_PAINEL = ["SYN START", "SYN PRO", "SYN ELITE", "SYN PERSONALIZADO"] as const;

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
    titulo: "Relatório completo com dashboard",
    texto: "Veja em detalhes como a IA está trabalhando pela sua empresa e descubra os melhores horários do seu atendimento.",
    ganhos: [
      "Velocidade de resposta: IA x sua equipe",
      "Quem respondeu os seus clientes",
      "Horários e dias com mais mensagens",
      "Planilha do relatório para baixar",
    ],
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
