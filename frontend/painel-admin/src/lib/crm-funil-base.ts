import type { RESULTADOS_INTERACAO } from "@/db/schema";

/**
 * Nomes, cores e botões do funil de prospecção (03/12/2026). Arquivo sem banco: o navegador também usa.
 * A lógica fica em crm-funil.ts.
 */
export const SITUACOES = [
  "novo",
  "enviado",
  "nao_respondeu",
  "respondeu",
  "interessado",
  "reuniao",
  "negociando",
  "fechado",
  "sem_interesse",
  "numero_errado",
  "perdido",
] as const;
export type Situacao = (typeof SITUACOES)[number];

export const NOMES_SITUACAO: Record<Situacao, string> = {
  novo: "Novo",
  enviado: "Esperando resposta",
  nao_respondeu: "Não respondeu",
  respondeu: "Respondeu",
  interessado: "Interessado",
  reuniao: "Reunião marcada",
  negociando: "Negociando",
  fechado: "Fechou",
  sem_interesse: "Sem interesse",
  numero_errado: "Número errado",
  perdido: "Perdido (outro motivo)",
};
/** Cor de cada situação (classes do painel). */
export const COR_SITUACAO: Record<Situacao, string> = {
  novo: "bg-superficie-2 text-tinta",
  enviado: "bg-[#3b82f6]/15 text-[#1d4ed8]",
  nao_respondeu: "bg-[#f59e0b]/20 text-[#b45309]",
  respondeu: "bg-[#06b6d4]/20 text-[#0e7490]",
  interessado: "bg-[#8b5cf6]/20 text-[#6d28d9]",
  reuniao: "bg-[#ec4899]/20 text-[#be185d]",
  negociando: "bg-[#14b8a6]/20 text-[#0f766e]",
  fechado: "bg-ok/20 text-ok",
  sem_interesse: "bg-falha/15 text-falha",
  numero_errado: "bg-tinta/10 text-tinta-suave",
  perdido: "bg-tinta/10 text-tinta-suave",
};

/** Canais de prospecção (os jeitos de falar com o lead). */
export const CANAIS_PROSPECCAO = [
  "whatsapp",
  "ligacao",
  "dm_instagram",
  "email",
  "msg_linkedin",
  "visita",
] as const;
export type CanalProspeccao = (typeof CANAIS_PROSPECCAO)[number];
export const NOMES_CANAL_PROSPECCAO: Record<CanalProspeccao, string> = {
  whatsapp: "WhatsApp",
  ligacao: "Ligação",
  dm_instagram: "Instagram",
  email: "E-mail",
  msg_linkedin: "LinkedIn",
  visita: "Visita",
};

export type Resultado = (typeof RESULTADOS_INTERACAO)[number];
/** O contato respondeu de algum jeito (conversa começou). */
export const RESPOSTA: Resultado[] = [
  "respondeu",
  "interessado",
  "agendou",
  "atendeu",
  "pediu_retorno",
  "nao_interessado",
];
export const SEM_RETORNO: Resultado[] = [
  "sem_resposta",
  "visualizou",
  "nao_atendeu",
  "caixa_postal",
  "falou_recepcao",
];
export const DIAS_PARA_NAO_RESPONDEU = 2;

/** Botões rápidos de cada canal (o resultado que cada um grava). */
export const BOTOES_POR_CANAL: Record<
  CanalProspeccao,
  { resultado: Resultado; nome: string }[]
> = {
  whatsapp: [
    { resultado: "sem_resposta", nome: "Mandei" },
    { resultado: "visualizou", nome: "Visualizou" },
    { resultado: "respondeu", nome: "Respondeu" },
    { resultado: "interessado", nome: "Interessado" },
    { resultado: "agendou", nome: "Reunião" },
    { resultado: "nao_interessado", nome: "Sem interesse" },
    { resultado: "numero_invalido", nome: "Número errado" },
  ],
  ligacao: [
    { resultado: "nao_atendeu", nome: "Não atendeu" },
    { resultado: "caixa_postal", nome: "Caixa postal" },
    { resultado: "falou_recepcao", nome: "Falei c/ recepção" },
    { resultado: "atendeu", nome: "Atendeu" },
    { resultado: "interessado", nome: "Interessado" },
    { resultado: "agendou", nome: "Reunião" },
    { resultado: "nao_interessado", nome: "Sem interesse" },
    { resultado: "numero_invalido", nome: "Número errado" },
  ],
  dm_instagram: [
    { resultado: "sem_resposta", nome: "Mandei DM" },
    { resultado: "visualizou", nome: "Visualizou" },
    { resultado: "respondeu", nome: "Respondeu" },
    { resultado: "interessado", nome: "Interessado" },
    { resultado: "agendou", nome: "Reunião" },
    { resultado: "nao_interessado", nome: "Sem interesse" },
  ],
  email: [
    { resultado: "sem_resposta", nome: "Mandei" },
    { resultado: "respondeu", nome: "Respondeu" },
    { resultado: "interessado", nome: "Interessado" },
    { resultado: "agendou", nome: "Reunião" },
    { resultado: "nao_interessado", nome: "Sem interesse" },
    { resultado: "numero_invalido", nome: "E-mail errado" },
  ],
  msg_linkedin: [
    { resultado: "sem_resposta", nome: "Mandei" },
    { resultado: "visualizou", nome: "Visualizou" },
    { resultado: "respondeu", nome: "Respondeu" },
    { resultado: "interessado", nome: "Interessado" },
    { resultado: "agendou", nome: "Reunião" },
    { resultado: "nao_interessado", nome: "Sem interesse" },
  ],
  visita: [
    { resultado: "falou_recepcao", nome: "Falei c/ recepção" },
    { resultado: "atendeu", nome: "Falei c/ o dono" },
    { resultado: "interessado", nome: "Interessado" },
    { resultado: "agendou", nome: "Reunião" },
    { resultado: "nao_interessado", nome: "Sem interesse" },
  ],
};
