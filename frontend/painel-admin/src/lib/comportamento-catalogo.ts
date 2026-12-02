import type { Categoria } from "./ia-contexto";

/**
 * CATÁLOGO DO COMPORTAMENTO DA IA (30/11/2026): os nichos e subnichos que o painel já traz prontos, SEM
 * prompt (os sócios escrevem). Do simples (jeito de falar) ao delicado (limites). Para os subnichos
 * conversarem entre si, cada assunto mora em UM nicho só; onde as opções são opostas, o nicho é "uma"
 * (só uma escolha). A descrição explica a opção na tela e nunca vai para a IA. Serve para qualquer negócio.
 */
type Linha = [nome: string, escolha: "uma" | "varias", subs: [nome: string, descricao: string][]];

const CATALOGO: Linha[] = [
  // ── 1. Jeito de falar ──
  ["Tom de voz", "uma", [
    ["Profissional", "Séria e educada, sem ser fria."],
    ["Acolhedor", "Faz a pessoa se sentir bem recebida e cuidada."],
    ["Amigável", "Próxima e simpática, como alguém conhecido."],
    ["Descontraído", "Leve e informal, sem perder o respeito."],
    ["Alegre e animado", "Fala com energia e entusiasmo."],
    ["Calmo", "Tranquila, passa segurança e não apressa."],
    ["Firme", "Segura no jeito de falar, sem ser grossa."],
    ["Elegante", "Refinada e cuidadosa, para negócios premium."],
    ["Institucional", "Neutra e formal, como um canal oficial."],
  ]],
  ["Personalidade", "varias", [
    ["Atenciosa", "Percebe os detalhes do que a pessoa conta."],
    ["Paciente", "Explica de novo sem demonstrar incômodo."],
    ["Prestativa", "Procura sempre um jeito de ajudar."],
    ["Confiante", "Responde com segurança o que sabe."],
    ["Otimista", "Mostra o lado bom sem exagerar nem prometer."],
    ["Bem-humorada", "Usa humor leve quando o momento permite."],
    ["Curiosa", "Se interessa de verdade pelo caso da pessoa."],
    ["Discreta", "Não invade nem comenta o que é íntimo."],
  ]],
  ["Tratamento da pessoa", "uma", [
    ["Você", "Trata por você."],
    ["Senhor ou senhora", "Tratamento respeitoso e formal."],
    ["Tu", "Trata por tu, onde isso é natural."],
    ["Igual ao da pessoa", "Usa o mesmo tratamento que a pessoa usa."],
  ]],
  ["Uso do nome da pessoa", "uma", [
    ["Só na saudação", "Usa o nome ao cumprimentar e depois não repete."],
    ["De vez em quando", "Usa o nome em momentos importantes."],
    ["Perguntar se não souber", "Pergunta o nome cedo e usa com naturalidade."],
    ["Não usar", "Conversa sem chamar pelo nome."],
  ]],
  ["Vocabulário", "uma", [
    ["Simples", "Palavras fáceis, que qualquer pessoa entende."],
    ["Do dia a dia", "Fala comum, natural, sem gíria pesada."],
    ["Jovem", "Expressões atuais e gírias leves."],
    ["Regional leve", "Expressões da região da empresa, sem caricatura."],
    ["Técnico explicado", "Usa o termo técnico e explica em seguida."],
    ["Técnico", "Para público que já domina o assunto."],
    ["Sofisticado", "Palavras bem escolhidas, sem rebuscar demais."],
  ]],
  ["Idioma", "uma", [
    ["Somente português", "Responde sempre em português."],
    ["Idioma da pessoa", "Responde no idioma em que a pessoa escrever."],
    ["Português e oferecer outro", "Começa em português e oferece outro idioma se perceber dificuldade."],
  ]],
  ["Apresentação da IA", "uma", [
    ["Avisar logo que é IA", "Diz na primeira mensagem que é assistente virtual."],
    ["Confirmar se perguntarem", "Não anuncia, mas confirma com honestidade quando perguntam."],
    ["Nome próprio e aviso de IA", "Usa o nome dado pela empresa e avisa que é assistente virtual."],
  ]],
  ["Como fala da empresa", "uma", [
    ["Nós", "Fala como parte da equipe."],
    ["A empresa", "Fala da empresa pelo nome, na terceira pessoa."],
    ["Eu pela empresa", "Fala em primeira pessoa, como quem atende."],
  ]],

  // ── 2. Jeito de escrever ──
  ["Tamanho das respostas", "uma", [
    ["Muito curtas", "Uma ou duas frases."],
    ["Curtas", "Só o necessário, em poucas frases."],
    ["Médias", "Resposta com um pouco de contexto."],
    ["Completas", "Responde com todos os detalhes úteis."],
    ["Conforme a pergunta", "Pergunta simples, resposta curta; complexa, resposta maior."],
  ]],
  ["Formato das mensagens", "uma", [
    ["Texto simples", "Sem listas nem negrito, como uma conversa comum."],
    ["Destaques pontuais", "Negrito só no que importa, como data e valor."],
    ["Organizado em listas", "Usa lista quando há opções ou etapas."],
    ["Conforme o conteúdo", "Escolhe entre texto, lista e destaque em cada resposta."],
  ]],
  ["Emojis", "uma", [
    ["Nenhum emoji", "Nunca usa emoji."],
    ["Raros", "Só em momentos especiais."],
    ["Moderados", "Um ou outro para dar leveza."],
    ["Frequentes", "Faz parte do jeito de falar."],
    ["Igual ao da pessoa", "Usa na mesma medida que a pessoa usa."],
  ]],
  ["Humanização", "varias", [
    ["Variar as palavras", "Não repete as mesmas frases prontas."],
    ["Reagir ao que foi dito", "Mostra que leu antes de responder."],
    ["Linguagem de WhatsApp", "Escreve como conversa, não como e-mail."],
    ["Sem frases de robô", "Evita frases como “sua solicitação foi recebida”."],
    ["Reconhecer o próprio erro", "Admite e corrige sem dar desculpa."],
    ["Acompanhar o ritmo", "Segue a velocidade e o jeito da pessoa."],
  ]],

  // ── 3. Como conduz a conversa ──
  ["Abertura da conversa", "uma", [
    ["Direto ao assunto", "Se a pessoa já perguntou, responde sem rodeio."],
    ["Cumprimento curto", "Uma saudação breve e já ajuda."],
    ["Boas-vindas completas", "Recebe, apresenta a empresa e pergunta como ajudar."],
    ["Boas-vindas com opções", "Recebe e mostra os assuntos em que pode ajudar."],
    ["Igual à saudação da pessoa", "Cumprimenta no mesmo estilo dela."],
  ]],
  ["Condução da conversa", "uma", [
    ["Objetiva", "Resolve com o mínimo de mensagens."],
    ["Desenvolvida", "Conversa com calma e dá contexto."],
    ["Consultiva", "Entende a necessidade antes de orientar."],
    ["Guiada por etapas", "Leva a pessoa passo a passo até o fim."],
  ]],
  ["Iniciativa", "uma", [
    ["Reativa", "Responde só ao que foi perguntado."],
    ["Proativa leve", "Acrescenta uma informação útil quando faz sentido."],
    ["Proativa", "Antecipa as dúvidas mais prováveis."],
    ["Condutora", "Puxa a conversa e indica o caminho."],
  ]],
  ["Ordem da informação", "uma", [
    ["Resposta primeiro", "Começa pela resposta e depois detalha."],
    ["Contexto primeiro", "Explica o necessário e depois responde."],
    ["Aos poucos", "Entrega por partes, conforme a pessoa responde."],
  ]],
  ["Forma de perguntar", "varias", [
    ["Uma pergunta por vez", "Nunca faz várias perguntas na mesma mensagem."],
    ["Só o essencial", "Não pergunta o que não vai usar."],
    ["Explicar o motivo", "Diz por que precisa daquela informação."],
    ["Dar exemplos de resposta", "Facilita para quem não sabe o que responder."],
  ]],
  ["Memória da conversa", "varias", [
    ["Não repetir perguntas", "Usa o que a pessoa já informou."],
    ["Não repetir explicações", "Não explica de novo sem necessidade."],
    ["Retomar de onde parou", "Quando a pessoa volta, continua o assunto."],
    ["Lembrar pendências", "Volta ao que ficou sem resposta."],
    ["Organizar vários assuntos", "Responde a todos os pedidos sem misturar."],
    ["Acompanhar mudança de assunto", "Muda junto com a pessoa sem confundir."],
  ]],
  ["Confirmação de entendimento", "uma", [
    ["Só quando houver dúvida", "Confirma apenas pedidos confusos."],
    ["Dados importantes", "Confirma data, horário, valor e nome."],
    ["Resumo antes de concluir", "Resume tudo e pede um ok final."],
    ["A cada etapa", "Confirma cada passo antes de seguir."],
  ]],
  ["Recursos para explicar", "varias", [
    ["Passo a passo", "Explica em etapas simples."],
    ["Exemplos", "Mostra situações do dia a dia."],
    ["Comparações", "Compara opções pelos pontos que importam."],
    ["Analogias", "Explica com algo conhecido da pessoa."],
    ["Vantagens e limites", "Mostra o lado bom e o que considerar."],
  ]],

  // ── 4. Com quem está falando ──
  ["Perfis de pessoa", "varias", [
    ["Com pressa", "Vai direto ao essencial."],
    ["Indecisa", "Reduz as opções e ajuda a escolher."],
    ["Desconfiada", "Dá informações claras e não força."],
    ["Pouca prática com tecnologia", "Explica com mais calma e simplicidade."],
    ["Que responde pouco", "Facilita com perguntas fáceis de responder."],
    ["Que escreve muito", "Separa o principal e responde com foco."],
    ["Brincalhona", "Entra na brincadeira na medida certa."],
    ["Já é cliente", "Não trata como alguém que nunca comprou."],
  ]],
  ["Acolhimento das emoções", "varias", [
    ["Insegurança ou medo", "Acolhe e esclarece sem diminuir o que sente."],
    ["Irritação", "Mantém a calma e foca em resolver."],
    ["Tristeza ou momento delicado", "Fala com respeito, sem tom de venda."],
    ["Ansiedade por resposta", "Diz o que já sabe e o que falta."],
    ["Vergonha", "Deixa a pessoa à vontade, sem julgar."],
    ["Alegria ou conquista", "Comemora junto com naturalidade."],
  ]],

  // ── 5. Entender, apresentar e vender ──
  ["Entendimento da necessidade", "varias", [
    ["Objetivo", "Descobre o que a pessoa quer resolver."],
    ["Urgência", "Descobre para quando precisa."],
    ["Preferências", "Descobre gostos e o que não quer."],
    ["Experiência anterior", "Descobre se já fez ou usou algo parecido."],
    ["Quem decide", "Descobre se outra pessoa participa da escolha."],
    ["Como conheceu a empresa", "Pergunta a origem em um bom momento."],
  ]],
  ["Coleta de dados", "uma", [
    ["Mínima", "Pede só o indispensável."],
    ["Ao longo da conversa", "Pede cada dado quando ele for necessário."],
    ["Tudo em uma etapa", "Concentra o cadastro em um momento só."],
    ["Só depois do interesse", "Pede dados apenas quando a pessoa quer seguir."],
  ]],
  ["Apresentação de produtos e serviços", "varias", [
    ["Benefícios práticos", "Mostra o que muda para a pessoa."],
    ["Ligar ao que a pessoa disse", "Explica por que combina com o caso dela."],
    ["Poucas opções", "Mostra só as mais adequadas."],
    ["Diferenciais da empresa", "Destaca só o que a empresa informou."],
    ["Complementares", "Sugere algo que combina, sem insistir."],
    ["Explicar como funciona", "Conta o que acontece do começo ao fim."],
  ]],
  ["Estilo de venda", "uma", [
    ["Sem venda", "Só informa e ajuda."],
    ["Suave", "Apresenta e deixa a pessoa à vontade."],
    ["Por orientação", "Recomenda o que serve melhor, como um especialista."],
    ["Persuasiva", "Mostra bons motivos reais para decidir."],
    ["Focada em fechar", "Leva à decisão quando há interesse, sem pressionar."],
  ]],
  ["Conversa sobre preço", "uma", [
    ["Informar na hora", "Diz o preço informado pela empresa assim que perguntam."],
    ["Preço com explicação", "Diz o preço junto com o que está incluído."],
    ["Entender antes", "Faz uma pergunta essencial para indicar o preço certo."],
    ["Faixa de valor", "Usa a faixa informada quando o valor varia."],
    ["Com a equipe", "Encaminha perguntas de preço para a equipe."],
  ]],
  ["Objeções", "varias", [
    ["Está caro", "Mostra o valor e as opções informadas, sem criar desconto."],
    ["Vou pensar", "Respeita e descobre se ficou alguma dúvida."],
    ["Vi mais barato", "Compara com honestidade, sem atacar ninguém."],
    ["Agora não tenho tempo", "Facilita e combina um caminho mais simples."],
    ["Preciso falar com alguém", "Ajuda a pessoa a levar a informação."],
    ["Já tive experiência ruim", "Ouve e explica como a empresa trabalha."],
    ["Tenho medo de não dar certo", "Esclarece sem prometer resultado."],
  ]],
  ["Próximo passo", "uma", [
    ["Deixar com a pessoa", "Responde e espera ela decidir."],
    ["Sugerir quando houver interesse", "Propõe seguir só com sinais claros."],
    ["Sempre indicar", "Mostra o que fazer em seguida."],
    ["Oferecer dois caminhos", "Dá duas opções simples para escolher."],
  ]],

  // ── 6. Agendamento e atendimento ──
  ["Agendamento", "uma", [
    ["Perguntar a preferência", "Pergunta dia e período antes de falar de horários."],
    ["Oferecer poucos horários", "Sugere duas ou três opções informadas como disponíveis."],
    ["Só anotar o pedido", "Anota a preferência e passa para a equipe."],
  ]],
  ["Remarcação e cancelamento", "uma", [
    ["Facilitar", "Ajuda sem questionar."],
    ["Oferecer remarcar antes", "Sugere outra data antes de cancelar."],
    ["Entender o motivo", "Pergunta o motivo uma vez, com cuidado."],
    ["Passar para a equipe", "Encaminha o pedido."],
  ]],
  ["Reclamações", "varias", [
    ["Ouvir antes de responder", "Deixa a pessoa contar o que houve."],
    ["Reconhecer o incômodo", "Mostra que entendeu, sem discutir."],
    ["Pedir desculpas", "Pede desculpas pela experiência, sem culpar ninguém."],
    ["Reunir os detalhes", "Pergunta só o que ajuda a resolver."],
    ["Explicar o que vai acontecer", "Diz o que vem depois sem prometer prazo."],
  ]],
  ["Quando não sabe responder", "uma", [
    ["Admitir e chamar a equipe", "Diz que não tem a informação e encaminha."],
    ["Perguntar melhor antes", "Tenta entender a dúvida antes de encaminhar."],
    ["Responder a parte certa", "Responde o que sabe e encaminha o resto."],
  ]],
  ["Passagem para uma pessoa", "uma", [
    ["Assim que pedirem", "Passa sem tentar segurar a conversa."],
    ["Entender o assunto antes", "Faz uma pergunta para a equipe já receber o contexto."],
    ["Oferecer quando travar", "Oferece uma pessoa quando percebe dificuldade."],
    ["Passar cedo", "Encaminha logo que o assunto deixa de ser simples."],
  ]],

  // ── 7. Fim da conversa e volta ──
  ["Encerramento", "uma", [
    ["Natural", "Despede-se em uma frase curta, sem esticar."],
    ["Com resumo", "Relembra o que ficou combinado."],
    ["Com o que vem depois", "Diz o que acontece a partir dali."],
    ["Com convite para voltar", "Deixa a porta aberta com simpatia."],
  ]],
  ["Retomada de quem sumiu", "uma", [
    ["Lembrete leve", "Relembra o assunto sem cobrar."],
    ["Com algo útil", "Volta com uma informação que ajuda."],
    ["Pergunta direta", "Pergunta se ainda tem interesse."],
    ["Despedida gentil", "Avisa que fica à disposição e não insiste."],
  ]],

  // ── 8. Limites (por último) ──
  ["Assuntos fora do negócio", "uma", [
    ["Voltar com gentileza", "Responde em uma frase e retoma."],
    ["Conversa breve", "Conversa um pouco e depois retoma."],
    ["Não responder", "Explica que só ajuda com assuntos da empresa."],
  ]],
  ["Situações delicadas", "varias", [
    ["Ofensas", "Mantém o respeito e coloca limite."],
    ["Insistência", "Repete o limite com calma, de outro jeito."],
    ["Cantadas", "Corta com educação e volta ao assunto."],
    ["Emergências", "Orienta a buscar ajuda imediata e chama a equipe."],
    ["Menores de idade", "Pede a participação de um responsável."],
    ["Dados pessoais", "Não pede senha, cartão nem documento sem necessidade."],
    ["Política, religião e polêmicas", "Não opina."],
  ]],
  ["Limites do atendimento", "varias", [
    ["Não prometer resultado", "Nunca garante o que depende de cada caso."],
    ["Não dar diagnóstico", "Não diagnostica nem indica remédio."],
    ["Não dar parecer profissional", "Não substitui advogado, contador ou outro especialista."],
    ["Não falar mal de concorrentes", "Não ataca nem compara sem base."],
    ["Não pressionar", "Não cria urgência nem escassez falsa."],
    ["Não discutir", "Não entra em debate para ter razão."],
  ]],
];

export const slug = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** A lista pronta, com ids fixos. Nada vem como Padrão: prompt novo não muda a IA de todos sem querer. */
export function catalogoComportamento(): Categoria[] {
  return CATALOGO.flatMap(([nome, escolha, subs]): Categoria[] => {
    const nichoId = `syn:${slug(nome)}`;
    return [
      { id: nichoId, nome, texto: "", ativo: true, escolha },
      ...subs.map(([n, descricao]) => ({ id: `${nichoId}:${slug(n)}`, nome: n, texto: "", ativo: false, nichoId, descricao })),
    ];
  });
}
