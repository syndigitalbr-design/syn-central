import { Hourglass, PhoneMissed, Repeat2, type LucideIcon } from "lucide-react";
import type { CenarioDemo } from "./conteudo";

/**
 * PÁGINAS POR NICHO DO SITE (04/12/2026, pedido do Matheus): syngroup.online/<slug>. Cada página tem o
 * mesmo layout da principal; muda só o que está aqui. Para criar um nicho novo, é só adicionar um
 * objeto nesta lista (o endereço, o sitemap e o título da aba saem sozinhos).
 */
export type Nicho = {
  /** Endereço: syngroup.online/<slug> (só letras minúsculas e hífen). */
  slug: string;
  /** Título da aba do navegador e do Google. */
  tituloPagina: string;
  /** Descrição que aparece no Google. */
  descricao: string;
  // o título do topo ("Seu cliente não espera. / Sua IA também não.") e "INTELIGÊNCIA ARTIFICIAL PARA
  // EMPRESAS" são os mesmos em todas as páginas (pedido do Matheus, 04/12/2026): não mudam por nicho
  /** O texto embaixo do título. */
  subtitulo: string;
  /** As 3 dores ("Seu atendimento está acompanhando…"). */
  dores: { icone: LucideIcon; titulo: string; texto: string }[];
  /** A conversa que roda no celular do topo. */
  conversaHero: {
    id: string;
    nome: string;
    foto?: { emoji: string; de: string; ate: string };
    relogio: string;
    mensagens: { de: "cliente" | "ia"; texto: string; hora: string }[];
  };
  /** O exemplo que já abre na simulação ("Experimente uma conversa"). */
  demo: CenarioDemo;
  /** Qual aba da simulação fica marcada (restaurantes, clinicas, lojas); vazio = nenhuma. */
  categoriaDemo?: string;
};

export const NICHOS: Nicho[] = [
  {
    slug: "contabilidade",
    tituloPagina: "SYN para escritórios de contabilidade | Atendimento com IA no WhatsApp",
    descricao:
      "A IA do seu escritório responde os clientes no WhatsApp em segundos: prazos, documentos, abertura de empresa e reunião com o contador marcada sozinha.", 
    subtitulo:
      "A IA do seu escritório responde os clientes no WhatsApp em segundos, de dia, de noite e no fim de semana: prazos, documentos, abertura de empresa. E já marca a reunião com o contador sozinha.",
    dores: [
      {
        icone: Hourglass,
        titulo: "Dúvida de prazo no fim do mês",
        texto: "Perto do vencimento das guias, o WhatsApp lota com a mesma pergunta e a equipe para tudo para responder.",
      },
      {
        icone: PhoneMissed,
        titulo: "Quem quer abrir empresa não espera",
        texto: "Quem pergunta sobre abertura de empresa e não recebe resposta logo fecha com outro escritório.",
      },
      {
        icone: Repeat2,
        titulo: "O mesmo documento pedido de novo",
        texto: "Lista de documentos, segunda via de guia, andamento da declaração: o dia vai embora respondendo o mesmo.",
      },
    ],
    conversaHero: {
      id: "contabilidade",
      nome: "Contábil Exato",
      foto: { emoji: "📊", de: "#3b82f6", ate: "#1e3a8a" },
      relogio: "21:09",
      mensagens: [
        { de: "cliente", texto: "Boa noite! Até quando posso mandar as notas do mês?", hora: "21:08" },
        { de: "ia", texto: "Boa noite! Pode mandar até o dia 5. Se quiser, já me envia aqui que eu passo para a equipe fiscal.", hora: "21:08" },
        { de: "cliente", texto: "Combinado. Também quero abrir uma empresa nova", hora: "21:09" },
        { de: "ia", texto: "Ótimo! Tenho reunião com o contador quinta às 10h ou sexta às 14h. Qual fica melhor?", hora: "21:09" },
      ],
    },
    demo: {
      id: "contabilidade",
      tipo: "Escritório de contabilidade",
      contato: "Contábil Exato",
      foto: { emoji: "📊", de: "#3b82f6", ate: "#1e3a8a" },
      saudacao: "Olá! Aqui é o atendimento do Contábil Exato 📊 Como posso ajudar?",
      perguntas: [
        { pergunta: "Até quando vence o DAS deste mês?", resposta: "O DAS do Simples vence todo dia 20. Se quiser, te mando a guia aqui assim que ela sair." },
        {
          pergunta: "Quais documentos preciso para abrir uma empresa?",
          resposta: "Para começar: RG e CPF dos sócios, comprovante de endereço e a atividade que a empresa vai ter. O resto a gente vê na reunião com o contador.",
        },
        {
          pergunta: "Quero marcar uma reunião com o contador",
          resposta: "Feito! Reunião marcada para quinta às 10h, por videochamada. Te mando o link um pouco antes.",
          efeito: { tipo: "agenda", titulo: "Reunião: abertura de empresa", quando: "Quinta, 10:00", onde: "Google Agenda do escritório" },
        },
        {
          pergunta: "Vou separar os documentos e te mando",
          resposta: "Combinado! Fico no aguardo 📎",
          efeito: { tipo: "followup", depois: "Em 2 dias, 09:00", mensagem: "Oi! Conseguiu separar os documentos? Se tiver dúvida sobre a lista, é só me chamar." },
        },
      ],
    },
  },
  {
    slug: "clinicas",
    tituloPagina: "SYN para clínicas | Atendimento com IA no WhatsApp",
    descricao:
      "A IA da sua clínica responde os pacientes no WhatsApp em segundos: convênios, horários, remarcações, e marca a consulta sozinha na agenda.", 
    subtitulo:
      "A IA da sua clínica responde os pacientes no WhatsApp em segundos, de dia, de noite e no fim de semana: convênios, horários, remarcações. E já marca a consulta sozinha.",
    dores: [
      {
        icone: Hourglass,
        titulo: "Paciente esperando resposta",
        texto: "A recepção está atendendo quem chegou, e o WhatsApp acumula pedidos de horário sem resposta.",
      },
      {
        icone: PhoneMissed,
        titulo: "Consulta que vai para outra clínica",
        texto: "Quem quer marcar e não recebe resposta logo marca em outro lugar.",
      },
      {
        icone: Repeat2,
        titulo: "Convênio, horário, remarcação",
        texto: "As mesmas perguntas o dia inteiro: qual convênio atende, tem horário amanhã, dá para remarcar.",
      },
    ],
    conversaHero: {
      id: "clinica",
      nome: "Clínica Vida Plena",
      foto: { emoji: "🩺", de: "#22c55e", ate: "#0f766e" },
      relogio: "22:48",
      mensagens: [
        { de: "cliente", texto: "Oi! Vocês atendem pelo meu convênio?", hora: "22:47" },
        { de: "ia", texto: "Oi! Me diz qual é o seu convênio que eu confirmo agora 😊", hora: "22:47" },
        { de: "cliente", texto: "Unimed. Tem horário amanhã de manhã?", hora: "22:48" },
        { de: "ia", texto: "Atendemos sim! Tenho amanhã às 8h30 ou às 10h. Me passa seu nome completo que eu já deixo marcado.", hora: "22:48" },
      ],
    },
    demo: {
      id: "clinica-vida-plena",
      tipo: "Clínica médica",
      contato: "Clínica Vida Plena",
      foto: { emoji: "🩺", de: "#22c55e", ate: "#0f766e" },
      saudacao: "Olá! Aqui é a Clínica Vida Plena 🩺 Como posso ajudar?",
      perguntas: [
        { pergunta: "Vocês aceitam o meu convênio?", resposta: "Atendemos vários convênios. Me diz qual é o seu que eu confirmo na hora." },
        {
          pergunta: "Quero marcar uma consulta para quinta de manhã",
          resposta: "Prontinho! Sua consulta está marcada para quinta às 9h. Até lá!",
          efeito: { tipo: "agenda", titulo: "Consulta: clínica geral", quando: "Quinta, 09:00", onde: "Google Agenda da clínica" },
        },
        { pergunta: "Preciso remarcar a minha consulta", resposta: "Sem problema! Tenho sexta às 14h ou segunda às 10h. Qual fica melhor para você?" },
        {
          pergunta: "Vou ver minha agenda e te falo",
          resposta: "Combinado! Fico no aguardo 😊",
          efeito: { tipo: "followup", depois: "No dia seguinte, 10:00", mensagem: "Oi! Conseguiu ver a sua agenda? Ainda tenho horário na quinta de manhã. Quer que eu reserve?" },
        },
      ],
    },
    categoriaDemo: "clinicas",
  },
];

export const nichoPorSlug = (slug: string) => NICHOS.find((n) => n.slug === slug) ?? null;
