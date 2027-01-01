/**
 * SINAIS DA IA (29/11/2026). Ao responder, a IA pode deixar uma marca escondida no fim do texto para o
 * painel saber o que aconteceu na conversa: combinou um horário ou o contato pediu uma pessoa. A marca
 * é SEMPRE tirada antes de mandar ao contato (inclusive se vier quebrada). É o que alimenta os avisos
 * do grupo, o CRM e "Horários combinados" nos relatórios. Antes disso nada registrava agendamento.
 *
 * 03/12/2026: também REMARCADO (muda o horário que já estava marcado) e CANCELADO (desmarca).
 */
export type Sinais = {
  agendamento: { quando: string; servico: string } | null;
  remarcado: { quando: string; servico: string } | null;
  cancelado: string | null;
  equipe: string | null;
  /** Nomes dos arquivos da base que a IA quer mandar ao contato (18/12/2026). */
  arquivos: string[];
};

/**
 * ARQUIVOS QUE A IA PODE MANDAR (18/12/2026): itens da base de dados com o arquivo original guardado e
 * "a IA pode mandar" ligado. A IA escreve a marca e o carteiro manda o arquivo logo depois do texto.
 */
export function blocoArquivosIa(nomes: string[]): string {
  if (!nomes.length) return "";
  return [
    "Arquivos que você pode mandar para a pessoa (registro interno, a pessoa nunca vê a marca):",
    ...nomes.map((n) => `- ${n}`),
    "Quando a pessoa pedir um desses arquivos (ex.: \"me manda o cardápio\"), ou as instruções da empresa mandarem enviar, escreva a sua resposta normal (ex.: \"Claro! Segue o cardápio 🍕\") e, na última linha, sozinha, a marca exata com o nome do arquivo como está na lista:",
    "[[SYN:ARQUIVO|nome do arquivo]]",
    `Exemplo: [[SYN:ARQUIVO|${nomes[0]}]]`,
    "Se o que a pessoa pediu está dividido em vários arquivos da lista (ex.: o cardápio em várias fotos), mande todos os que respondem ao pedido, na ordem da lista: uma marca por linha, no fim da mensagem. Se ela quer só uma parte (ex.: só bebidas), mande só os dessa parte.",
    "O arquivo sai logo depois da sua mensagem. Sem a marca, nada é enviado: nunca diga que mandou um arquivo sem escrever a marca, e nunca mande arquivo que não está nessa lista. Não mande o mesmo arquivo de novo na mesma conversa, a não ser que a pessoa peça.",
    "Memória: a marca [[SYN:FEITO|arquivo já enviado: nome]] no fim de uma mensagem SUA anterior mostra que o arquivo JÁ saiu e a pessoa já recebeu. Não diga que ainda vai mandar. Nunca escreva essa marca.",
  ].join("\n");
}

export const BLOCO_SINAL_AGENDA = [
  "Registro interno de horário (a pessoa nunca vê):",
  "Quando, e SOMENTE quando, um dia e horário ficar combinado e confirmado pela pessoa nesta mensagem, escreva a sua resposta normal e, na última linha, sozinha, a marca exata:",
  "[[SYN:AGENDADO|AAAA-MM-DD HH:MM|serviço]]",
  "Exemplo: [[SYN:AGENDADO|2026-12-03 09:00|Limpeza]] (data e hora no horário de Brasília, nesse formato exato)",
  "Sugerir horários não é combinar: sem a confirmação da pessoa, não escreva a marca. Não repita a marca nas mensagens seguintes do mesmo horário e nunca fale dela.",
  "Se a pessoa JÁ TEM um horário marcado (veja a lista de horários dela, quando houver) e confirmar que quer MUDAR para outro dia ou hora livre, use, em vez de AGENDADO:",
  "[[SYN:REMARCADO|AAAA-MM-DD HH:MM|serviço]] (o NOVO dia e hora)",
  "Se ela confirmar que quer CANCELAR o horário marcado (sem marcar outro), use:",
  "[[SYN:CANCELADO|motivo em poucas palavras]]",
  "Só escreva REMARCADO ou CANCELADO depois de a pessoa confirmar. Antes de cancelar, ofereça remarcar.",
].join("\n");

export const BLOCO_SINAL_EQUIPE = [
  "Registro interno de pedido de atendimento humano (a pessoa nunca vê):",
  "Passe para a equipe sempre que: (a) a pessoa pedir para falar com alguém (atenda na hora, mesmo que o pedido venha junto de outra mensagem, como \"blz\" ou \"obrigado\": nunca deixe esse pedido sem resposta); (b) você NÃO SOUBER a resposta, não tiver certeza ou a informação não estiver nas suas instruções; (c) ela pedir algo que você não consegue ou não pode fazer; (d) você já perguntou e continua sem entender o que ela quer.",
  "Nesses casos não invente, não chute, não repita a mesma pergunta e não diga só que não sabe. Escreva a sua resposta (responda o que souber e diga que a equipe vai ver o resto) e, na última linha, sozinha, a marca exata, com a situação explicada em 1 ou 2 frases curtas, para quem não leu a conversa (o que a pessoa quer e o que falta responder ou resolver):",
  "[[SYN:EQUIPE|situação em 1 ou 2 frases]]",
  "Exemplo: [[SYN:EQUIPE|Quer trazer uma banda própria no aniversário de sábado. Não sei se a casa permite.]]",
  "Não passe para a equipe: o que você sabe responder, uma simples dúvida que você resolve perguntando uma vez, conversa fiada, e os casos em que outra regra manda não avisar a equipe (ex.: dia de reserva lotado).",
  "Nessa resposta, avise UMA vez que alguém da equipe vai entrar em contato em breve e que, enquanto isso, você continua à disposição para tirar dúvidas. Você NÃO sai da conversa: continue respondendo normalmente até alguém da equipe falar com a pessoa.",
  "Escreva a marca uma vez só por pedido e nunca fale dela.",
].join("\n");

/** A conversa já foi passada para a equipe e ninguém respondeu ainda (05/12/2026). */
/**
 * CONVERSA AO VIVO (11/12/2026, pedido do Matheus): no WhatsApp a pessoa escreve enquanto a IA digita.
 * Regra geral (vale para qualquer situação parecida), sempre junto do prompt.
 */
export const BLOCO_CONVERSA_VIVA = [
  "Conversa ao vivo (regra interna, vale sempre):",
  "- Antes de responder, leia TODAS as mensagens da pessoa desde a sua última resposta. No WhatsApp ela escreve enquanto você digita, e pode já ter dito o que quer.",
  "- NUNCA pergunte o que ela já disse (o que precisa, nome, serviço, quantidade, dia, horário…). Use o que ela disse.",
  "- Se uma mensagem sua ficou velha ou pela metade porque ela escreveu no meio, não repita, não se explique e não peça desculpa: siga do ponto em que a conversa está, respondendo ao que ela disse por último.",
  "- Uma marca [mensagem de domingo, 20/12] mostra que aquilo é ANTIGO: o \"hoje\", o \"amanhã\" e os pedidos dali eram daquele dia e já passaram. Não retome, não ofereça e não comente esse assunto, a não ser que a pessoa fale dele agora. Nunca escreva essa marca.",
  "- Um trecho entre [CONVERSA ANTERIOR, só para consulta] e [FIM DA CONVERSA ANTERIOR] é de outro dia e já terminou. Trate a mensagem de agora como uma conversa nova. Use o trecho só se ela falar daquele assunto ou estiver claramente respondendo a algo dali (ex.: \"pode ser\", \"confirmado\"). Fora isso, não comente, não corrija e não se explique sobre nada dali (pedidos, prazos, preços, quem atendeu). Nunca escreva essas marcas.",
  "- As mensagens podem se cruzar: se ela perguntar algo que você ACABOU de dizer, não repita a informação. Confirme em poucas palavras e siga (ex.: \"Isso, hoje não abrimos 😊 Quer reservar para amanhã?\"). Dentro da mesma resposta, uma mensagem nunca repete a outra.",
  "- Se ela mandou várias coisas, responda tudo numa sequência natural, como uma pessoa faria.",
].join("\n");

export const BLOCO_AGUARDANDO_EQUIPE = [
  "Situação desta conversa: você já avisou que alguém da equipe vai entrar em contato, e a equipe já foi avisada.",
  "Continue atendendo normalmente: tire dúvidas, dê informações e ajude no que puder. Não repita o aviso a cada mensagem e não escreva a marca EQUIPE de novo para o MESMO assunto. Se surgir OUTRO assunto que você não sabe responder ou resolver, passe também esse, com a situação dele.",
  "Se a pessoa perguntar pela equipe, diga que já foram avisados e vão falar com ela em breve.",
].join("\n");

/**
 * O mesmo assunto de um pedido já passado à equipe? (metade das palavras em comum) Evita avisar o grupo a
 * cada mensagem, sem esconder uma dúvida nova (26/12/2026).
 */
export function mesmoAssunto(a: string, b: string) {
  const palavras = (t: string) => new Set((t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).filter((p) => !/^(quer|para|pessoa|cliente|sobre|como|esta|sabe|saber|equipe|informacao|falta|confirmar)$/.test(p)));
  const [x, y] = [palavras(a), palavras(b)];
  if (!x.size || !y.size) return true;
  return [...x].filter((p) => y.has(p)).length >= Math.min(x.size, y.size) / 2;
}

const limpo = (v: string | undefined, max: number) =>
  (v ?? "")
    .replace(/[\r\n*_~`]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export function extrairSinais(
  bruto: string,
  manterPartes = false,
): { texto: string } & Sinais {
  let agendamento: Sinais["agendamento"] = null;
  let remarcado: Sinais["remarcado"] = null;
  let cancelado: string | null = null;
  let equipe: string | null = null;
  const arquivos: string[] = [];
  const texto = bruto
    .replace(/\[\[\s*SYN:([^\]]*)\]\]?/gi, (_, dentro: string) => {
      const [tipo, a, b] = dentro.split("|");
      const t = tipo.trim();
      // marca de "quebre aqui" (modo realista, src/lib/ritmo-ia.ts): fica para o sistema dividir
      if (/^parte$/i.test(t))
        return manterPartes ? "\n[[SYN:PARTE]]\n" : "\n\n";
      if (/^agendado$/i.test(t) && limpo(a, 80))
        agendamento = { quando: limpo(a, 80), servico: limpo(b, 80) };
      if (/^remarcado$/i.test(t) && limpo(a, 80))
        remarcado = { quando: limpo(a, 80), servico: limpo(b, 80) };
      if (/^cancelado$/i.test(t))
        cancelado = limpo(a, 160) || "cancelou pelo WhatsApp";
      if (/^equipe$/i.test(t))
        equipe = limpo(a, 300) || "pediu atendimento humano";
      if (/^arquivo$/i.test(t) && limpo(a, 120) && !arquivos.includes(limpo(a, 120)))
        arquivos.push(limpo(a, 120));
      return "";
    })
    // marca cortada no meio (resposta truncada): some também
    .replace(/\[\[\s*SYN:(?!PARTE\]\])[\s\S]*$/i, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { texto, agendamento, remarcado, cancelado, equipe, arquivos };
}
