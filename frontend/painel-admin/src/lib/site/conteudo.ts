/**
 * SITE DE VENDAS (syngroup.online) — TUDO O QUE É TEXTO OU DADO EDITÁVEL FICA AQUI.
 *
 * Para mudar contato, preço, recurso de plano ou pergunta do FAQ, edite só este arquivo.
 * Regra combinada com os sócios: nada de inventar preço, número, depoimento ou recurso.
 * O que ainda não foi decidido fica como `null` / `A_DEFINIR` e aparece no site marcado como
 * "a definir".
 */

export const A_DEFINIR = null;

export const EMPRESA = {
  nome: "SYN Group",
  marca: "SYN",
  slogan: "Seu cliente não espera. Sua IA também não.",
  descricaoCurta: "Tecnologia que atende pelo WhatsApp da sua empresa com inteligência artificial, 24 horas por dia.",
  site: "https://syngroup.online",
  areaDoCliente: "https://clientes.syngroup.online/entrar",
};

export const CONTATO = {
  /**
   * Número do WhatsApp comercial, só dígitos com DDI e DDD (ex.: "5511999998888").
   * Com ele preenchido, cada botão abre o WhatsApp já com a mensagem certa (ex.: o plano escolhido).
   * Vazio: os botões usam o link curto do Instagram, que abre a conversa sem mensagem pronta.
   */
  whatsappNumero: "",
  whatsappLinkCurto: "https://wa.me/message/IPNLU6GIJZINP1",
  instagram: "https://www.instagram.com/syngroup_/",
  instagramUsuario: "@syngroup_",
  /** E-mail comercial (rodapé). */
  email: "syndigital.br@gmail.com" as string | null,
  /** Telefone de contato (rodapé), como aparece e só dígitos com DDI (para o link). */
  telefone: "(15) 99100-0380",
  telefoneDigitos: "5515991000380",
};

/** Link do WhatsApp comercial com a mensagem pronta (quando há número cadastrado). */
export function linkWhatsapp(mensagem: string, contato: Pick<typeof CONTATO, "whatsappNumero" | "whatsappLinkCurto"> = CONTATO): string {
  const numero = contato.whatsappNumero.replace(/\D/g, "");
  if (!numero) return contato.whatsappLinkCurto;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}

export const MENSAGENS = {
  geral: "Olá! Vim pelo site e quero conhecer a SYN.",
  plano: (nome: string) => `Olá! Vim pelo site e tenho interesse no plano ${nome}. Pode me explicar como funciona?`,
  testeGratis: "Olá! Vim pelo site e quero testar a SYN grátis. Como funciona o teste?",
};

/**
 * Convite para testar grátis (28/11/2026, pedido do Breno). Aparece embaixo dos botões do topo e
 * acima dos planos; o botão abre o WhatsApp comercial. Prazo e condições do teste são combinados na
 * conversa (não escreva prazo aqui sem os sócios decidirem). Para tirar do site: `ativo: false`.
 */
export const TESTE_GRATIS = {
  ativo: true,
  titulo: "Teste grátis",
  texto: "Veja a IA atendendo os clientes da sua empresa antes de contratar.",
  botao: "Quero testar grátis",
};

export const NAVEGACAO: { id: string; nome: string }[] = [
  { id: "inicio", nome: "Início" },
  { id: "solucoes", nome: "Soluções" },
  { id: "como-funciona", nome: "Como funciona" },
  { id: "sobre", nome: "Sobre nós" },
  { id: "demonstracao", nome: "Simulação" },
  { id: "planos", nome: "Planos" },
  { id: "contato", nome: "Contato" },
];

/** Texto = o plano tem (✓). `{ nao }` = não tem (✗). `{ emBreve }` = vem no plano, mas ainda não está disponível (relógio + "Em breve"). */
export type Recurso = string | { nao: string } | { emBreve: string };

export type Plano = {
  id: string;
  nome: string;
  /** Preço mensal em reais (ex.: 297). Com promoção, é o preço COM desconto. null = ainda não definido. */
  precoMensal: number | null;
  /** Preço cheio (sem a promoção): aparece riscado em vermelho. Sem promoção, deixe sem. */
  precoCheio?: number;
  descricao: string;
  /**
   * Recursos do plano. Texto simples = o plano tem (✓). `{ nao: "..." }` = o plano NÃO tem (✗):
   * START e PRO listam tudo, com ✗ no que só os planos de cima têm (pedido do Breno, 27/11/2026).
   * `{ emBreve: "..." }` = recurso futuro (ícone de relógio e selo "Em breve").
   * Enquanto a lista não estiver fechada, deixe `[]`: o site mostra "a definir".
   */
  recursos: Recurso[];
  recomendado?: boolean;
  /** Frase curta no topo do cartão (ex.: "Para começar"). */
  selo: string;
  /** Texto do botão do cartão (padrão: "Quero o <nome>"). */
  textoBotao?: string;
};

/**
 * Promoção de inauguração (27/11/2026, pedido do Matheus): preço cheio riscado em vermelho, o
 * preço com desconto no lugar e o "-x%". Para encerrar, troque `ativa` para false e tire o
 * `precoCheio` dos planos (o preço volta a ser o cheio).
 */
export const PROMOCAO = {
  ativa: true,
  nome: "Promoção de inauguração",
  validade: "Válida por 30 dias",
};

/** Desconto em % (arredondado): 249,90 → 199,90 = 20. */
export function descontoPercentual(cheio: number, comDesconto: number): number {
  return Math.round((1 - comDesconto / cheio) * 100);
}

/** 199.9 → "199,90" */
export const reais = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/*
 * Recursos de START, PRO e ELITE: definidos pelo Breno em 27/11/2026 (substituem a proposta
 * anterior); revistos em 28/11/2026 (sem Telegram e lembretes, follow-up só no ELITE, conversas
 * por dia, IA no Instagram futuramente no ELITE). Ajustes na IA feitos pela SYN não aparecem no site. A lista do PERSONALIZADO é a do
 * Matheus. Preços: promoção do Matheus.
 */
export const PLANOS: Plano[] = [
  {
    id: "start",
    nome: "SYN START",
    selo: "Para começar",
    precoMensal: 199.9,
    precoCheio: 249.9,
    descricao: "Para pequenos negócios que estão começando a automatizar o atendimento.",
    recursos: [
      "Atendente com IA 24 horas no seu WhatsApp",
      "Responde com os dados da sua empresa",
      "Atendimento fora do horário (você escolhe)",
      "Agendamento automático no Google Agenda",
      "Passa a conversa para a sua equipe",
      "Painel do Cliente básico",
      "Relatório básico",
      "Pacote de conversas (10/dia)",
      "Suporte pelo WhatsApp em horário comercial",
      { nao: "Follow-up automático das conversas paradas" },
      { nao: "Painéis de inteligência de negócios (BI)" },
      { nao: "Gestão de clientes (CRM): a da SYN ou a sua" },
    ],
  },
  {
    id: "pro",
    nome: "SYN PRO",
    selo: "Para crescer",
    precoMensal: 299.9,
    precoCheio: 359.9,
    descricao: "Para empresas que querem uma solução de atendimento mais completa.",
    recursos: [
      "Atendente com IA 24 horas no seu WhatsApp",
      "Responde com os dados da sua empresa",
      "Atendimento fora do horário (você escolhe)",
      "Agendamento automático no Google Agenda",
      "Passa a conversa para a sua equipe",
      "Painel do Cliente intermediário",
      "Relatório completo",
      "Pacote de conversas (25/dia)",
      "Suporte pelo WhatsApp em horário comercial",
      "Painéis de inteligência de negócios (BI)",
      { nao: "Follow-up automático das conversas paradas" },
      { nao: "Gestão de clientes (CRM): a da SYN ou a sua" },
    ],
  },
  {
    id: "elite",
    nome: "SYN ELITE",
    selo: "O mais completo",
    precoMensal: 349.9,
    precoCheio: 419.9,
    descricao: "Para empresas que precisam de uma estrutura mais robusta e personalizada.",
    recursos: [
      "Atendente com IA 24 horas no seu WhatsApp",
      "Responde com os dados da sua empresa",
      "Atendimento fora do horário (você escolhe)",
      "Agendamento automático no Google Agenda",
      "Passa a conversa para a sua equipe",
      "Painel do Cliente completo",
      "Relatório completo",
      "Pacote de conversas ilimitado",
      "Suporte prioritário pelo WhatsApp",
      "Follow-up automático das conversas paradas",
      "Painéis de inteligência de negócios (BI)",
      "Gestão de clientes (CRM): a da SYN ou a sua",
      { emBreve: "IA no Instagram" },
    ],
    recomendado: true,
  },
  {
    id: "personalizado",
    nome: "SYN PERSONALIZADO",
    selo: "Sob medida",
    precoMensal: A_DEFINIR,
    descricao: "Para quem precisa de algo sob medida: montamos o plano junto com a sua empresa.",
    recursos: [
      "Você escolhe os recursos que fazem sentido",
      "Integrações sob medida com agendas, CRMs e sistemas",
      "Mais de um número de WhatsApp",
      "Valor combinado com a SYN",
    ],
    textoBotao: "Montar o meu plano",
  },
];

export const PERGUNTAS: { pergunta: string; resposta: string }[] = [
  {
    pergunta: "Como funciona o atendimento com inteligência artificial?",
    resposta:
      "A IA fica ligada ao WhatsApp da sua empresa. Quando um cliente manda mensagem, ela entende o que ele pediu e responde com as informações do seu negócio, como horários, serviços e valores que você nos passa. Quando for preciso, a conversa passa para alguém da sua equipe.",
  },
  {
    pergunta: "O atendimento funciona 24 horas?",
    resposta: "Sim. A IA responde a qualquer hora, inclusive à noite, nos fins de semana e nos feriados.",
  },
  {
    pergunta: "A IA consegue responder perguntas personalizadas?",
    resposta:
      "Sim, dentro do que ela conhece sobre a sua empresa. O atendimento é montado com as informações do seu negócio. Quando aparece um assunto que pede uma pessoa, a conversa pode ser passada para a sua equipe.",
  },
  {
    pergunta: "Como faço para contratar?",
    resposta: "Fale com a SYN pelo WhatsApp. Entendemos como funciona o seu negócio, indicamos o plano mais adequado e cuidamos da implantação.",
  },
  {
    pergunta: "Quais são os planos disponíveis?",
    resposta: "São quatro: SYN START, SYN PRO, SYN ELITE e SYN PERSONALIZADO (sob medida). Na promoção de inauguração, válida por 30 dias: SYN START por R$ 199,90, SYN PRO por R$ 299,90 e SYN ELITE por R$ 349,90 por mês. O SYN PERSONALIZADO tem o valor combinado com a gente. Além da mensalidade, há a implantação, paga uma única vez no começo.",
  },
  {
    pergunta: "Posso personalizar o atendimento da minha empresa?",
    resposta: "Sim. O atendimento é configurado para cada empresa: o jeito de falar, as informações do negócio e os assuntos que a IA responde.",
  },
  {
    pergunta: "Como funciona a implantação?",
    resposta:
      "Conversamos sobre o seu negócio, configuramos a IA com as suas informações e conectamos ao WhatsApp da sua empresa, no mesmo número que os seus clientes já usam. O prazo é combinado no primeiro contato. A implantação é paga uma única vez, no começo: ela não é mensal. Depois dela, você paga só a mensalidade do plano.",
  },
];

/**
 * Demonstração (simulação): respostas pré-programadas, sem nenhum serviço real por trás.
 * O visitante é o CLIENTE: toca numa mensagem pronta e ela é enviada (não há caixa de escrever).
 * `efeito` mostra o que a SYN faz por trás: marcar na agenda ou retomar a conversa depois (follow-up).
 */
export type EfeitoDemo =
  | { tipo: "agenda"; titulo: string; quando: string; onde: string }
  | { tipo: "followup"; depois: string; mensagem: string };

export type CenarioDemo = {
  id: string;
  nome: string;
  contato: string;
  saudacao: string;
  perguntas: { pergunta: string; resposta: string; efeito?: EfeitoDemo }[];
};

export const DEMONSTRACAO: CenarioDemo[] = [
  {
    id: "pizzaria",
    nome: "Pizzaria",
    contato: "Pizzaria Bella Massa",
    saudacao: "Olá! Aqui é o atendimento da Pizzaria Bella Massa 🍕 Como posso ajudar?",
    perguntas: [
      { pergunta: "Vocês estão abertos agora?", resposta: "Estamos sim! Hoje atendemos até as 23h, tanto para entrega quanto para retirada." },
      {
        pergunta: "Quero reservar uma mesa para 4 no sábado, às 20h",
        resposta: "Prontinho! Sua mesa para 4 pessoas está reservada para sábado às 20h. Te esperamos!",
        efeito: { tipo: "agenda", titulo: "Reserva: mesa para 4 pessoas", quando: "Sábado, 20:00", onde: "Google Agenda da pizzaria" },
      },
      {
        pergunta: "Vou ver com o pessoal e te falo",
        resposta: "Combinado! Fico no aguardo 😉",
        efeito: { tipo: "followup", depois: "No dia seguinte, 18:00", mensagem: "Oi! Conseguiu ver com o pessoal? Hoje à noite ainda tenho mesa livre. Quer que eu já reserve para vocês?" },
      },
      { pergunta: "Qual o sabor mais pedido?", resposta: "A campeã da casa é a de calabresa com cebola roxa. Quer que eu te mande o cardápio completo?" },
    ],
  },
  {
    id: "odonto",
    nome: "Odontologia",
    contato: "Clínica Sorriso Vivo",
    saudacao: "Olá! Você está falando com a Clínica Sorriso Vivo. Em que posso ajudar?",
    perguntas: [
      { pergunta: "Vocês fazem clareamento?", resposta: "Fazemos sim. O primeiro passo é uma avaliação com a dentista, que indica o melhor tipo de clareamento para você." },
      {
        pergunta: "Quero marcar uma avaliação na quinta de manhã",
        resposta: "Marquei sua avaliação para quinta às 9h. Um dia antes eu te mando um lembrete por aqui.",
        efeito: { tipo: "agenda", titulo: "Avaliação: novo paciente", quando: "Quinta, 09:00", onde: "Agenda do painel da clínica" },
      },
      {
        pergunta: "Vou pensar e te aviso",
        resposta: "Sem problema! Qualquer dúvida, é só chamar.",
        efeito: { tipo: "followup", depois: "2 dias depois, 10:00", mensagem: "Oi! Passando para saber se você quer garantir a sua avaliação. Ainda tenho horário na quinta às 9h 😊" },
      },
      { pergunta: "Qual o horário de atendimento?", resposta: "Atendemos de segunda a sexta, das 8h às 18h, e aos sábados das 8h às 12h." },
    ],
  },
  {
    id: "comercio",
    nome: "Comércio",
    contato: "Loja Ponto Certo",
    saudacao: "Oi! Aqui é a Loja Ponto Certo. Como posso te ajudar hoje?",
    perguntas: [
      { pergunta: "Quais as formas de pagamento?", resposta: "Aceitamos Pix, cartão de crédito e de débito. No crédito, dá para parcelar." },
      {
        pergunta: "Posso retirar o tênis amanhã às 15h?",
        resposta: "Pode sim! Separei o seu tênis e deixei a retirada marcada para amanhã às 15h.",
        efeito: { tipo: "agenda", titulo: "Retirada na loja: tênis separado", quando: "Amanhã, 15:00", onde: "Google Agenda da loja" },
      },
      {
        pergunta: "Vou pensar e volto depois",
        resposta: "Tranquilo! Estou por aqui quando quiser.",
        efeito: { tipo: "followup", depois: "No dia seguinte, 11:00", mensagem: "Oi! O tênis que você viu ainda está disponível no seu número. Quer que eu separe para você?" },
      },
      { pergunta: "Quero falar com um vendedor", resposta: "Combinado! Já chamei alguém da equipe de vendas, que continua a conversa com você por aqui." },
    ],
  },
];
