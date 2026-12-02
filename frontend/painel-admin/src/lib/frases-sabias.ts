/**
 * FRASES DE FILÓSOFOS E GÊNIOS NO INÍCIO (03/12/2026, pedido do Matheus): 100 frases motivacionais
 * profundas, com o autor. Aparecem embaixo da frase de prospecção, em ordem embaralhada, trocando a
 * cada 30 minutos (só repetem depois de passar pelas 100, uns 2 dias).
 */
export type FraseSabia = { texto: string; autor: string };

export const FRASES_SABIAS: FraseSabia[] = [
  {
    texto:
      "Não é porque as coisas são difíceis que não ousamos; é porque não ousamos que elas são difíceis.",
    autor: "Sêneca",
  },
  {
    texto:
      "A sorte é o que acontece quando a preparação encontra a oportunidade.",
    autor: "Sêneca",
  },
  { texto: "Enquanto adiamos, a vida passa.", autor: "Sêneca" },
  {
    texto: "Sofremos mais na imaginação do que na realidade.",
    autor: "Sêneca",
  },
  {
    texto: "Nenhum vento sopra a favor de quem não sabe para onde vai.",
    autor: "Sêneca",
  },
  {
    texto:
      "O impedimento à ação faz avançar a ação. O que está no caminho se torna o caminho.",
    autor: "Marco Aurélio",
  },
  {
    texto:
      "Você tem poder sobre sua mente, não sobre os acontecimentos. Perceba isso e encontrará força.",
    autor: "Marco Aurélio",
  },
  {
    texto:
      "Não perca mais tempo discutindo como deve ser um homem bom. Seja um.",
    autor: "Marco Aurélio",
  },
  {
    texto:
      "A felicidade da sua vida depende da qualidade dos seus pensamentos.",
    autor: "Marco Aurélio",
  },
  {
    texto: "Faça cada coisa como se fosse a última da sua vida.",
    autor: "Marco Aurélio",
  },
  {
    texto:
      "Primeiro diga a si mesmo o que você quer ser; depois faça o que tem de fazer.",
    autor: "Epicteto",
  },
  {
    texto:
      "Não são as coisas que nos perturbam, mas a opinião que temos sobre elas.",
    autor: "Epicteto",
  },
  { texto: "Nenhuma grande coisa é criada de repente.", autor: "Epicteto" },
  {
    texto:
      "Somos o que repetidamente fazemos. A excelência, então, não é um ato, mas um hábito.",
    autor: "Will Durant, sobre Aristóteles",
  },
  { texto: "O começo é a metade de tudo.", autor: "Aristóteles" },
  {
    texto:
      "A coragem é a primeira das qualidades humanas, porque garante todas as outras.",
    autor: "Aristóteles",
  },
  { texto: "Conhece-te a ti mesmo.", autor: "Sócrates" },
  {
    texto: "Uma vida sem reflexão não vale a pena ser vivida.",
    autor: "Sócrates",
  },
  {
    texto: "Tente mover o mundo: o primeiro passo será mover a si mesmo.",
    autor: "Platão",
  },
  {
    texto: "A primeira e melhor vitória é conquistar a si mesmo.",
    autor: "Platão",
  },
  { texto: "Ninguém se banha duas vezes no mesmo rio.", autor: "Heráclito" },
  {
    texto: "Quem tem um porquê para viver suporta quase qualquer como.",
    autor: "Friedrich Nietzsche",
  },
  { texto: "O que não me mata me fortalece.", autor: "Friedrich Nietzsche" },
  {
    texto:
      "É preciso ter o caos dentro de si para dar à luz uma estrela dançante.",
    autor: "Friedrich Nietzsche",
  },
  { texto: "Torna-te quem tu és.", autor: "Friedrich Nietzsche" },
  {
    texto:
      "A vida só pode ser compreendida olhando para trás, mas só pode ser vivida olhando para a frente.",
    autor: "Søren Kierkegaard",
  },
  {
    texto:
      "Ousar é perder o equilíbrio momentaneamente. Não ousar é perder a si mesmo.",
    autor: "Søren Kierkegaard",
  },
  {
    texto: "O homem não é nada além daquilo que ele faz de si mesmo.",
    autor: "Jean-Paul Sartre",
  },
  {
    texto:
      "No meio do inverno, descobri que havia dentro de mim um verão invencível.",
    autor: "Albert Camus",
  },
  {
    texto: "Não espere pelo juízo final. Ele acontece todos os dias.",
    autor: "Albert Camus",
  },
  { texto: "Penso, logo existo.", autor: "René Descartes" },
  {
    texto:
      "Divida cada dificuldade em quantas partes for possível para resolvê-la melhor.",
    autor: "René Descartes",
  },
  {
    texto: "Todas as coisas excelentes são tão difíceis quanto raras.",
    autor: "Baruch Spinoza",
  },
  { texto: "Conhecimento é poder.", autor: "Francis Bacon" },
  {
    texto: "O homem sábio cria mais oportunidades do que encontra.",
    autor: "Francis Bacon",
  },
  {
    texto: "Uma jornada de mil quilômetros começa com um único passo.",
    autor: "Lao-Tsé",
  },
  {
    texto:
      "Quem conhece os outros é inteligente. Quem conhece a si mesmo é iluminado.",
    autor: "Lao-Tsé",
  },
  {
    texto: "Não importa quão devagar você vá, desde que não pare.",
    autor: "Confúcio",
  },
  {
    texto:
      "Nossa maior glória não está em nunca cair, mas em levantar cada vez que caímos.",
    autor: "Confúcio",
  },
  {
    texto:
      "Escolha um trabalho que você ame e não terá de trabalhar um único dia na sua vida.",
    autor: "Confúcio",
  },
  { texto: "Toda batalha é vencida antes de ser travada.", autor: "Sun Tzu" },
  { texto: "No meio do caos, há também oportunidade.", autor: "Sun Tzu" },
  { texto: "A mente é tudo. Você se torna aquilo que pensa.", autor: "Buda" },
  {
    texto: "Melhor do que mil palavras vazias é uma palavra que traz paz.",
    autor: "Buda",
  },
  {
    texto: "A imaginação é mais importante que o conhecimento.",
    autor: "Albert Einstein",
  },
  {
    texto:
      "A vida é como andar de bicicleta: para manter o equilíbrio, é preciso seguir em frente.",
    autor: "Albert Einstein",
  },
  {
    texto:
      "Insanidade é fazer sempre a mesma coisa e esperar resultados diferentes.",
    autor: "Atribuída a Albert Einstein",
  },
  {
    texto:
      "Não é que eu seja tão inteligente; é que fico mais tempo com os problemas.",
    autor: "Atribuída a Albert Einstein",
  },
  {
    texto: "Se vi mais longe, foi por estar sobre ombros de gigantes.",
    autor: "Isaac Newton",
  },
  {
    texto: "Eu não falhei. Apenas descobri 10 mil jeitos que não funcionam.",
    autor: "Thomas Edison",
  },
  {
    texto: "Gênio é 1% inspiração e 99% transpiração.",
    autor: "Thomas Edison",
  },
  {
    texto:
      "Nossa maior fraqueza está em desistir. O caminho mais certo para vencer é tentar mais uma vez.",
    autor: "Thomas Edison",
  },
  {
    texto: "Nada na vida deve ser temido, apenas compreendido.",
    autor: "Marie Curie",
  },
  {
    texto: "A simplicidade é o último grau de sofisticação.",
    autor: "Leonardo da Vinci",
  },
  {
    texto:
      "Saber não basta; é preciso aplicar. Querer não basta; é preciso fazer.",
    autor: "Johann Wolfgang von Goethe",
  },
  {
    texto:
      "O que quer que você possa fazer ou sonhe que pode, comece. A ousadia tem gênio, poder e magia.",
    autor: "Atribuída a Goethe",
  },
  {
    texto:
      "O sucesso não é definitivo, o fracasso não é fatal: é a coragem de continuar que conta.",
    autor: "Atribuída a Winston Churchill",
  },
  {
    texto: "Se você está atravessando o inferno, continue andando.",
    autor: "Atribuída a Winston Churchill",
  },
  {
    texto:
      "O pessimista vê dificuldade em cada oportunidade; o otimista vê oportunidade em cada dificuldade.",
    autor: "Atribuída a Winston Churchill",
  },
  {
    texto: "Tudo parece impossível até que seja feito.",
    autor: "Nelson Mandela",
  },
  {
    texto: "Eu nunca perco. Ou eu ganho, ou eu aprendo.",
    autor: "Atribuída a Nelson Mandela",
  },
  {
    texto: "Seja a mudança que você quer ver no mundo.",
    autor: "Atribuída a Mahatma Gandhi",
  },
  {
    texto:
      "A força não vem da capacidade física, vem de uma vontade indomável.",
    autor: "Mahatma Gandhi",
  },
  {
    texto:
      "Suba o primeiro degrau com fé. Você não precisa ver a escada inteira.",
    autor: "Martin Luther King Jr.",
  },
  {
    texto:
      "A medida de um homem não é onde ele está nos momentos de conforto, mas nos de desafio.",
    autor: "Martin Luther King Jr.",
  },
  { texto: "Você erra 100% dos chutes que não dá.", autor: "Wayne Gretzky" },
  {
    texto:
      "Errei mais de 9 mil arremessos na carreira. Falhei de novo e de novo. É por isso que eu venço.",
    autor: "Michael Jordan",
  },
  {
    texto:
      "Impossível é só uma palavra usada por quem acha mais fácil viver no mundo que recebeu.",
    autor: "Muhammad Ali",
  },
  {
    texto:
      "Odiei cada minuto de treino, mas pensei: não desista. Sofra agora e viva o resto da vida como campeão.",
    autor: "Muhammad Ali",
  },
  {
    texto: "Quanto mais eu treino, mais sorte eu tenho.",
    autor: "Atribuída a Gary Player",
  },
  {
    texto:
      "No que diz respeito ao empenho, ao compromisso, ao esforço, à dedicação, não existe meio-termo.",
    autor: "Ayrton Senna",
  },
  {
    texto:
      "Se você quer ser bem-sucedido, precisa ter dedicação total, buscar seu último limite e dar o melhor de si.",
    autor: "Ayrton Senna",
  },
  {
    texto: "Quanto mais difícil a vitória, maior a felicidade em vencer.",
    autor: "Pelé",
  },
  {
    texto:
      "Tudo o que um sonho precisa para ser realizado é alguém que acredite que ele possa ser realizado.",
    autor: "Roberto Shinyashiki",
  },
  {
    texto: "Tudo vale a pena se a alma não é pequena.",
    autor: "Fernando Pessoa",
  },
  {
    texto:
      "O valor das coisas não está no tempo que elas duram, mas na intensidade com que acontecem.",
    autor: "Fernando Pessoa",
  },
  {
    texto: "O correr da vida embrulha tudo. O que ela quer da gente é coragem.",
    autor: "Guimarães Rosa",
  },
  {
    texto: "Tenho em mim todos os sonhos do mundo.",
    autor: "Fernando Pessoa (Álvaro de Campos)",
  },
  {
    texto: "Liberdade é pouco. O que eu desejo ainda não tem nome.",
    autor: "Clarice Lispector",
  },
  {
    texto:
      "O único lugar onde o sucesso vem antes do trabalho é no dicionário.",
    autor: "Atribuída a Vince Lombardi",
  },
  {
    texto:
      "Não é o mais forte que sobrevive, nem o mais inteligente, mas o que melhor se adapta às mudanças.",
    autor: "Atribuída a Charles Darwin",
  },
  {
    texto: "A melhor maneira de prever o futuro é criá-lo.",
    autor: "Atribuída a Peter Drucker",
  },
  {
    texto: "O que pode ser medido pode ser melhorado.",
    autor: "Atribuída a Peter Drucker",
  },
  {
    texto:
      "Seu tempo é limitado; não o desperdice vivendo a vida de outra pessoa.",
    autor: "Steve Jobs",
  },
  { texto: "Continue com fome. Continue tolo.", autor: "Steve Jobs" },
  {
    texto:
      "As pessoas que são loucas o suficiente para achar que podem mudar o mundo são as que mudam.",
    autor: "Apple (Steve Jobs)",
  },
  {
    texto:
      "Quando algo é importante o suficiente, você faz, mesmo que as chances não estejam a seu favor.",
    autor: "Elon Musk",
  },
  {
    texto:
      "Se você não está envergonhado da primeira versão do seu produto, lançou tarde demais.",
    autor: "Reid Hoffman",
  },
  {
    texto:
      "Regra número 1: nunca perca dinheiro. Regra número 2: nunca esqueça a regra número 1.",
    autor: "Warren Buffett",
  },
  {
    texto:
      "Leva 20 anos para construir uma reputação e 5 minutos para arruiná-la.",
    autor: "Warren Buffett",
  },
  {
    texto:
      "Quer você acredite que consegue ou que não consegue, você está certo.",
    autor: "Henry Ford",
  },
  {
    texto:
      "Quando tudo parecer estar contra você, lembre-se: o avião decola contra o vento.",
    autor: "Atribuída a Henry Ford",
  },
  {
    texto: "A disciplina é a ponte entre metas e realizações.",
    autor: "Jim Rohn",
  },
  {
    texto: "Ou você comanda o seu dia, ou o dia comanda você.",
    autor: "Jim Rohn",
  },
  {
    texto:
      "Daqui a vinte anos você estará mais arrependido das coisas que não fez do que das que fez.",
    autor: "Atribuída a Mark Twain",
  },
  {
    texto: "O segredo de progredir é começar.",
    autor: "Atribuída a Mark Twain",
  },
  {
    texto:
      "Coragem não é a ausência do medo, mas o julgamento de que algo é mais importante que o medo.",
    autor: "Ambrose Redmoon",
  },
  {
    texto: "Faça o que você pode, com o que você tem, onde você estiver.",
    autor: "Theodore Roosevelt",
  },
  {
    texto:
      "O crédito pertence a quem está na arena, com o rosto sujo de poeira, suor e sangue.",
    autor: "Theodore Roosevelt",
  },
  { texto: "Não conte os dias; faça os dias contarem.", autor: "Muhammad Ali" },
];
