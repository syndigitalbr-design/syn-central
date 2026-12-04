/**
 * SITE DE VENDAS (syngroup.online) — TUDO O QUE É TEXTO OU DADO EDITÁVEL FICA AQUI.
 *
 * Para mudar contato, recurso de plano ou pergunta do FAQ, edite só este arquivo.
 * Regra combinada com os sócios: nada de inventar número, depoimento ou recurso.
 * PREÇO NÃO APARECE NO SITE (02/12/2026, pedido do Breno): valores, implantação e promoção são
 * passados só pelo time. Os botões abrem o formulário "Fale com o time" (_partes/formulario-contato),
 * que vira lead na Operação do admin (lib/site/lead.ts).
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
  whatsappNumero: "5515981674395",
  whatsappLinkCurto: "https://wa.me/message/IPNLU6GIJZINP1",
  instagram: "https://www.instagram.com/syngroup_/",
  instagramUsuario: "@syngroup_",
  /** E-mail comercial (rodapé). */
  email: "syndigital.br@gmail.com" as string | null,
  /** Telefone de contato (rodapé), como aparece e só dígitos com DDI (para o link). */
  telefone: "(15) 98167-4395",
  telefoneDigitos: "5515981674395",
};

/** Link do WhatsApp comercial com a mensagem pronta (quando há número cadastrado). */
export function linkWhatsapp(mensagem: string, contato: Pick<typeof CONTATO, "whatsappNumero" | "whatsappLinkCurto"> = CONTATO): string {
  const numero = contato.whatsappNumero.replace(/\D/g, "");
  if (!numero) return contato.whatsappLinkCurto;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}

export const MENSAGENS = {
  geral: "Olá! Vim pelo site e quero conhecer a SYN.",
  testeGratis: "Olá! Vim pelo site e quero testar a SYN grátis. Como funciona o teste?",
};

/**
 * Convite para testar grátis (28/11/2026; 3 dias desde 02/12/2026, pedido do Breno). Aparece no
 * topo, nos planos e no fim do site; o botão abre o formulário "Fale com o time". As condições do
 * teste são combinadas na conversa com o time. Para tirar do site: `ativo: false`.
 */
export const TESTE_GRATIS = {
  ativo: true,
  dias: 3,
  titulo: "Teste grátis de 3 dias",
  texto: "Veja a IA atendendo os clientes da sua empresa por 3 dias, sem pagar nada e sem compromisso.",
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

/*
 * Recursos de START, PRO e ELITE: definidos pelo Breno em 27/11/2026 (substituem a proposta
 * anterior); revistos em 28/11/2026 (sem Telegram e lembretes, follow-up só no ELITE, conversas
 * por dia, IA no Instagram futuramente no ELITE). Ajustes na IA feitos pela SYN não aparecem no site. A lista do PERSONALIZADO é a do
 * Matheus. Sem preço no site (02/12/2026): o valor é passado pelo time.
 */
export const PLANOS: Plano[] = [
  {
    id: "start",
    nome: "SYN START",
    selo: "Para começar",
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
    descricao: "Para quem precisa de algo sob medida: montamos o plano junto com a sua empresa.",
    recursos: [
      "Você escolhe os recursos que fazem sentido",
      "Integrações sob medida com agendas, CRMs e sistemas",
      "Mais de um número de WhatsApp",
      "Montado junto com o nosso time",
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
    resposta: "Deixe seus dados no site (botão \"Quero testar grátis\") ou chame a SYN no WhatsApp. O nosso time entende como funciona o seu negócio, indica o formato mais adequado e cuida de toda a configuração.",
  },
  {
    pergunta: "Posso testar antes de contratar?",
    resposta: "Pode. Você testa a SYN grátis por 3 dias, com a IA atendendo os clientes da sua empresa, sem compromisso. É só deixar seus dados que o nosso time te chama para combinar.",
  },
  {
    pergunta: "Quanto custa?",
    resposta: "O valor depende do tamanho e do jeito de atender de cada empresa, por isso é passado pelo nosso time, depois de entender o seu negócio. Deixe seus dados e a gente te chama no WhatsApp, sem compromisso.",
  },
  {
    pergunta: "Quais são os planos disponíveis?",
    resposta: "São quatro: SYN START, SYN PRO, SYN ELITE e SYN PERSONALIZADO (sob medida). O nosso time indica o que combina com a sua empresa.",
  },
  {
    pergunta: "A IA marca horários na minha agenda?",
    resposta: "Sim. Para quem organiza os atendimentos no Google Agenda, a IA confere os horários livres e marca o horário direto na agenda da empresa, pelo WhatsApp, a qualquer hora.",
  },
  {
    pergunta: "Consigo acompanhar o que a IA está fazendo?",
    resposta: "Sim. Você recebe acesso ao Painel do Cliente, onde vê as conversas, sabe se quem está atendendo é a IA ou a sua equipe, assume uma conversa quando quiser e acompanha os relatórios do atendimento.",
  },
  {
    pergunta: "Posso personalizar o atendimento da minha empresa?",
    resposta: "Sim. O atendimento é configurado para cada empresa: o jeito de falar, as informações do negócio e os assuntos que a IA responde.",
  },
  {
    pergunta: "Como funciona a implantação?",
    resposta:
      "Conversamos sobre o seu negócio, configuramos a IA com as suas informações e conectamos ao WhatsApp da sua empresa, no mesmo número que os seus clientes já usam. Você não precisa entender de tecnologia: a SYN cuida de tudo. O prazo é combinado no primeiro contato.",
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
  /** Tipo do negócio de exemplo (ex.: "Hamburgueria"), mostrado embaixo das categorias. */
  tipo: string;
  contato: string;
  /** Foto de perfil: emoji sobre um degradê. Sem isto, usa a ilustração do `id` (pizzaria, odonto, comercio). */
  foto?: { emoji: string; de: string; ate: string };
  saudacao: string;
  perguntas: { pergunta: string; resposta: string; efeito?: EfeitoDemo }[];
};

/**
 * Categorias da simulação (02/12/2026, pedido do Breno): Restaurantes, Clínicas e Lojas. Cada clique
 * numa categoria sorteia um negócio de exemplo dela (pizzaria, hamburgueria, clínica de estética…),
 * para o visitante ver vários tipos de negócio. Todo exemplo tem uma resposta com agenda e uma com
 * follow-up (o teste confere).
 */
export type CategoriaDemo = { id: string; nome: string; exemplos: CenarioDemo[] };

export const DEMONSTRACAO: CategoriaDemo[] = [
  {
    id: "restaurantes",
    nome: "Restaurantes",
    exemplos: [
      {
        id: "pizzaria",
        tipo: "Pizzaria",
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
        id: "hamburgueria",
        tipo: "Hamburgueria",
        contato: "Brasa Burger",
        foto: { emoji: "🍔", de: "#ffb020", ate: "#c2410c" },
        saudacao: "Fala! Aqui é a Brasa Burger 🍔 Bora pedir?",
        perguntas: [
          { pergunta: "Vocês entregam no centro?", resposta: "Entregamos sim! No centro a entrega leva de 30 a 40 minutos." },
          {
            pergunta: "Quero reservar uma mesa para 6 na sexta, às 21h",
            resposta: "Feito! Mesa para 6 reservada para sexta às 21h. Chegando, é só falar o seu nome.",
            efeito: { tipo: "agenda", titulo: "Reserva: mesa para 6 pessoas", quando: "Sexta, 21:00", onde: "Google Agenda da hamburgueria" },
          },
          {
            pergunta: "Vou ver com a galera e já volto",
            resposta: "Beleza! Fico no aguardo 🍟",
            efeito: { tipo: "followup", depois: "No dia seguinte, 17:30", mensagem: "E aí, fechou com a galera? Hoje tem combo em dobro até as 20h. Quer que eu já separe uma mesa?" },
          },
          { pergunta: "Tem opção vegetariana?", resposta: "Tem sim! O Brasa Veggie, com hambúrguer de grão-de-bico, é um dos mais pedidos." },
        ],
      },
      {
        id: "japones",
        tipo: "Restaurante japonês",
        contato: "Kaze Sushi",
        foto: { emoji: "🍣", de: "#ff6b6b", ate: "#9d174d" },
        saudacao: "Olá! Bem-vindo ao Kaze Sushi 🍣 Como posso ajudar?",
        perguntas: [
          { pergunta: "Qual o horário do rodízio?", resposta: "O rodízio é de terça a domingo, das 18h30 às 23h, e no almoço de sábado e domingo." },
          {
            pergunta: "Quero reservar para 2 no sábado, às 20h",
            resposta: "Reservado! Mesa para 2 no sábado às 20h. Até lá!",
            efeito: { tipo: "agenda", titulo: "Reserva: mesa para 2 pessoas", quando: "Sábado, 20:00", onde: "Google Agenda do restaurante" },
          },
          {
            pergunta: "Vou pensar e te aviso",
            resposta: "Claro! Qualquer coisa, é só chamar.",
            efeito: { tipo: "followup", depois: "No dia seguinte, 16:00", mensagem: "Oi! Ainda tenho mesa para hoje à noite. Quer que eu reserve para você? 🍱" },
          },
          { pergunta: "Vocês fazem delivery?", resposta: "Fazemos! O pedido mínimo é de um combo, e a entrega leva cerca de 50 minutos." },
        ],
      },
    ],
  },
  {
    id: "clinicas",
    nome: "Clínicas",
    exemplos: [
      {
        id: "odonto",
        tipo: "Clínica odontológica",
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
        id: "estetica",
        tipo: "Clínica de estética",
        contato: "Clínica Bella Pele",
        foto: { emoji: "💆‍♀️", de: "#f9a8d4", ate: "#be185d" },
        saudacao: "Oi! Aqui é a Clínica Bella Pele ✨ Em que posso te ajudar?",
        perguntas: [
          { pergunta: "Como funciona a limpeza de pele?", resposta: "A limpeza de pele dura cerca de 1 hora: higienização, extração e máscara calmante. Indicamos fazer uma vez por mês." },
          {
            pergunta: "Tem horário na terça à tarde?",
            resposta: "Tenho terça às 15h. Já deixei marcado para você!",
            efeito: { tipo: "agenda", titulo: "Limpeza de pele", quando: "Terça, 15:00", onde: "Google Agenda da clínica" },
          },
          {
            pergunta: "Vou ver minha agenda e te falo",
            resposta: "Sem problema! Estou por aqui.",
            efeito: { tipo: "followup", depois: "2 dias depois, 11:00", mensagem: "Oi! Conseguiu ver a sua agenda? Ainda tenho horário na quinta à tarde 💆‍♀️" },
          },
          { pergunta: "Vocês atendem aos sábados?", resposta: "Atendemos sim, aos sábados das 9h às 14h." },
        ],
      },
      {
        id: "veterinaria",
        tipo: "Clínica veterinária",
        contato: "Clínica Vet Patinhas",
        foto: { emoji: "🐾", de: "#86efac", ate: "#15803d" },
        saudacao: "Olá! Clínica Vet Patinhas 🐾 Como podemos ajudar você e o seu pet?",
        perguntas: [
          { pergunta: "Vocês vacinam gatos?", resposta: "Vacinamos sim! Cães e gatos, com a carteirinha de vacinação atualizada na hora." },
          {
            pergunta: "Quero marcar uma consulta para o meu cachorro amanhã de manhã",
            resposta: "Marquei para amanhã às 10h. Traga a carteirinha dele, tá?",
            efeito: { tipo: "agenda", titulo: "Consulta: cachorro (novo paciente)", quando: "Amanhã, 10:00", onde: "Google Agenda da clínica" },
          },
          {
            pergunta: "Vou ver e depois marco",
            resposta: "Tudo bem! Qualquer dúvida, estamos aqui.",
            efeito: { tipo: "followup", depois: "No dia seguinte, 9:30", mensagem: "Oi! Passando para saber se quer marcar a consulta do seu pet. Hoje ainda tenho horário às 16h 🐶" },
          },
          { pergunta: "Atendem emergência à noite?", resposta: "Nosso plantão vai até as 22h. Depois disso, indicamos o hospital veterinário 24h da cidade." },
        ],
      },
    ],
  },
  {
    id: "lojas",
    nome: "Lojas",
    exemplos: [
      {
        id: "comercio",
        tipo: "Loja de calçados",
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
      {
        id: "boutique",
        tipo: "Loja de roupas",
        contato: "Boutique Flor de Lis",
        foto: { emoji: "👗", de: "#c4b5fd", ate: "#6d28d9" },
        saudacao: "Oi, tudo bem? Aqui é a Boutique Flor de Lis 👗 Posso te ajudar?",
        perguntas: [
          { pergunta: "Esse vestido azul tem no tamanho M?", resposta: "Tem sim! O vestido azul ainda tem M e G. Quer que eu separe um para você?" },
          {
            pergunta: "Posso provar amanhã às 17h?",
            resposta: "Pode! Separei o vestido no M e marquei a sua prova para amanhã às 17h.",
            efeito: { tipo: "agenda", titulo: "Prova na loja: vestido azul (M)", quando: "Amanhã, 17:00", onde: "Google Agenda da loja" },
          },
          {
            pergunta: "Vou pensar um pouquinho",
            resposta: "Claro! Fico à disposição 😊",
            efeito: { tipo: "followup", depois: "No dia seguinte, 14:00", mensagem: "Oi! O vestido azul no M ainda está aqui, mas é o último. Quer que eu guarde para você?" },
          },
          { pergunta: "Vocês trocam se não servir?", resposta: "Trocamos em até 30 dias, com a etiqueta e a nota." },
        ],
      },
      {
        id: "otica",
        tipo: "Ótica",
        contato: "Ótica Visão Clara",
        foto: { emoji: "👓", de: "#7dd3fc", ate: "#0369a1" },
        saudacao: "Olá! Ótica Visão Clara 👓 Em que posso ajudar?",
        perguntas: [
          { pergunta: "Vocês fazem exame de vista?", resposta: "Fazemos! O exame é feito na loja, com hora marcada, e leva uns 20 minutos." },
          {
            pergunta: "Quero marcar o exame no sábado de manhã",
            resposta: "Marcado para sábado às 10h. Se usar óculos, traga os atuais, tá?",
            efeito: { tipo: "agenda", titulo: "Exame de vista", quando: "Sábado, 10:00", onde: "Google Agenda da ótica" },
          },
          {
            pergunta: "Vou ver o melhor dia e te aviso",
            resposta: "Combinado! É só chamar.",
            efeito: { tipo: "followup", depois: "2 dias depois, 10:00", mensagem: "Oi! Conseguiu ver o melhor dia para o exame? Ainda tenho horário no sábado às 11h 👓" },
          },
          { pergunta: "Quanto tempo demora para ficar pronto?", resposta: "Os óculos ficam prontos em cerca de 7 dias úteis depois do exame." },
        ],
      },
    ],
  },
];
