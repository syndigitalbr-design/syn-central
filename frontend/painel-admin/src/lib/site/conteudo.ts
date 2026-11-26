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
  /** E-mail comercial: ainda não informado (fica fora do site enquanto for null). */
  email: A_DEFINIR as string | null,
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
};

export const NAVEGACAO: { id: string; nome: string }[] = [
  { id: "inicio", nome: "Início" },
  { id: "solucoes", nome: "Soluções" },
  { id: "como-funciona", nome: "Como funciona" },
  { id: "planos", nome: "Planos" },
  { id: "sobre", nome: "Sobre nós" },
  { id: "contato", nome: "Contato" },
];

export type Plano = {
  id: string;
  nome: string;
  /** Preço mensal em reais (ex.: 297). null = ainda não definido. */
  precoMensal: number | null;
  descricao: string;
  /** Recursos do plano. Enquanto a lista não estiver fechada, deixe `[]`: o site mostra "a definir". */
  recursos: string[];
  recomendado?: boolean;
};

export const PLANOS: Plano[] = [
  {
    id: "start",
    nome: "SYN START",
    precoMensal: A_DEFINIR,
    descricao: "Para pequenos negócios que estão começando a automatizar o atendimento.",
    recursos: [],
  },
  {
    id: "pro",
    nome: "SYN PRO",
    precoMensal: A_DEFINIR,
    descricao: "Para empresas que querem uma solução de atendimento mais completa.",
    recursos: [],
    recomendado: true,
  },
  {
    id: "elite",
    nome: "SYN ELITE",
    precoMensal: A_DEFINIR,
    descricao: "Para empresas que precisam de uma estrutura mais robusta e personalizada.",
    recursos: [],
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
    resposta: "São três: SYN START, SYN PRO e SYN ELITE. Os valores e os detalhes de cada plano estão sendo finalizados. Fale com a gente para saber mais.",
  },
  {
    pergunta: "Posso personalizar o atendimento da minha empresa?",
    resposta: "Sim. O atendimento é configurado para cada empresa: o jeito de falar, as informações do negócio e os assuntos que a IA responde.",
  },
  {
    pergunta: "Como funciona a implantação?",
    resposta:
      "Conversamos sobre o seu negócio, configuramos a IA com as suas informações e conectamos ao WhatsApp da sua empresa, no mesmo número que os seus clientes já usam. O prazo é combinado no primeiro contato.",
  },
];

/** Demonstração (simulação): respostas pré-programadas, sem nenhum serviço real por trás. */
export type CenarioDemo = {
  id: string;
  nome: string;
  contato: string;
  saudacao: string;
  perguntas: { pergunta: string; resposta: string }[];
};

export const DEMONSTRACAO: CenarioDemo[] = [
  {
    id: "pizzaria",
    nome: "Pizzaria",
    contato: "Pizzaria Bella Massa",
    saudacao: "Olá! Aqui é o atendimento da Pizzaria Bella Massa. Como posso ajudar?",
    perguntas: [
      { pergunta: "Vocês estão abertos agora?", resposta: "Estamos sim! Hoje atendemos até as 23h, tanto para entrega quanto para retirada." },
      { pergunta: "Qual o sabor mais pedido?", resposta: "A campeã da casa é a de calabresa com cebola roxa. Quer que eu te mande o cardápio completo?" },
      { pergunta: "Vocês entregam no meu bairro?", resposta: "Me diga o seu bairro que eu confiro na hora a área de entrega e a taxa para você." },
    ],
  },
  {
    id: "odonto",
    nome: "Odontologia",
    contato: "Clínica Sorriso Vivo",
    saudacao: "Olá! Você está falando com a Clínica Sorriso Vivo. Em que posso ajudar?",
    perguntas: [
      { pergunta: "Quero marcar uma avaliação", resposta: "Claro! Temos horários na quinta às 9h e às 14h30. Qual fica melhor para você?" },
      { pergunta: "Vocês fazem clareamento?", resposta: "Fazemos sim. O primeiro passo é uma avaliação com a dentista, que indica o melhor tipo de clareamento para você." },
      { pergunta: "Qual o horário de atendimento?", resposta: "Atendemos de segunda a sexta, das 8h às 18h, e aos sábados das 8h às 12h." },
    ],
  },
  {
    id: "comercio",
    nome: "Comércio",
    contato: "Loja Ponto Certo",
    saudacao: "Oi! Aqui é a Loja Ponto Certo. Como posso te ajudar hoje?",
    perguntas: [
      { pergunta: "Tem esse produto em estoque?", resposta: "Me manda o nome ou uma foto do produto que eu confiro a disponibilidade para você." },
      { pergunta: "Quais as formas de pagamento?", resposta: "Aceitamos Pix, cartão de crédito e de débito. No crédito, dá para parcelar." },
      { pergunta: "Quero falar com um vendedor", resposta: "Combinado! Já chamei alguém da equipe de vendas, que continua a conversa com você por aqui." },
    ],
  },
];
