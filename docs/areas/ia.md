# IA (cérebro do atendente)

## Objetivo
Fazer a IA atender bem, no tom de cada empresa, sem inventar informação e com custo controlado.

## O que é desta área
- Prompts do atendente (pasta ia/prompts)
- Como cada empresa cadastra suas informações (produtos, horários, regras)
- Memória da conversa e base de conhecimento
- Quando passar o atendimento para um humano
- Escolha do modelo Claude e custo por mensagem
- Testes de qualidade das respostas

## O que NÃO é desta área
- Montar os fluxos no n8n (é do /n8n; aqui se entrega o prompt pronto)

## Estado atual (03/12/2026)
A IA **já atende no WhatsApp**, e quem responde é o **próprio painel** (não o n8n). O código fica
em `frontend/painel-admin/src/lib`.

**Quem responde e quanto custa**
- O Claude é chamado pela API da Anthropic (`ia-atendente.ts`). O modelo é escolhido por cliente na
  aba IA (`ia-modelos.ts`; Haiku é o padrão barato), com limite de gasto por mês em dólar.
- Todo gasto vai para o **livro de gastos** (`gastos_ia`, `gasto-ia.ts`), que nunca é apagado, nem
  quando as conversas são apagadas.

**O que vai junto com o prompt** (`ia-contexto.ts → montarSistema`), nesta ordem:
1. A regra fixa de segurança, que barra manipulação ("antijailbreak"), preço inventado e dados de
   outros clientes.
2. O **comportamento**, por categorias, em Configurações → Comportamento da IA; cada cliente pode
   ter o seu.
3. A trava de agenda: sem agenda liberada, a IA nunca marca horário.
4. As marcas escondidas de horário marcado e de pedido de humano (`sinais-ia.ts`).
5. As **regras da agenda** (base da agenda, `agenda-config.ts`).
6. A **base de dados** do cliente. Se houver arquivos liberados, vai junto a lista de **arquivos que a IA
   pode mandar** (18/12/2026, `blocoArquivosIa` em `sinais-ia.ts`).
7. O prompt publicado.
8. No fim, a data e a hora de agora e os **horários livres reais** do Google Agenda (`agenda-ia.ts`).

**A IA manda arquivos (18/12/2026)**
- Na Base de dados, o arquivo anexado (PDF, JPG, PNG ou WEBP) agora é guardado inteiro em `base_arquivos`
  (tabela à parte, para a base que vai à IA continuar leve). No item aparece a caixa **"A IA pode mandar o arquivo"**.
- Com a caixa marcada, a IA recebe a lista desses arquivos e, quando o contato pede, escreve a marca escondida
  `[[SYN:ARQUIVO|nome]]`. O atendente coloca o arquivo na fila (`envios_ia.arquivo_base_id`) logo depois do texto,
  e o carteiro (`carteiro-ia.ts`) manda pela Evolution em base64. Arquivo não liberado ou apagado não sai.
- A cópia que o WhatsApp devolve ("[documento] Cardápio") é reconhecida como da IA, para não parecer que a equipe assumiu.
- **Trocar o arquivo (28/12/2026, `receberArquivoDaBase`):** o arquivo novo muda juntos o texto que a IA lê e o PDF que ela
  manda. **Cardápio e preços ficam só na Base de dados, nunca copiados no prompt**: o prompt manda "use o cardápio da base".
- **Cardápio mandado pelo cliente (28/12/2026, `cardapio.ts`):** depois do prompt vai o bloco "CARDÁPIO QUE VALE": itens e
  preços são os do cardápio, mesmo que o prompt tenha outro. Rodízio, promoções, entrega e regras seguem o prompt.
  O PDF que já estava na base é adotado quando o painel sobe (`adotarCardapios`), sem esse bloco até chegar um novo.
- Limites: só na Evolution (a API oficial da Meta pede link público; ainda não feito). Arquivos anexados antes de
  18/12/2026 não têm o original guardado: precisa anexar de novo. Testes em `arquivos-ia.test.ts`.

**Agenda real**
- O sistema lê o Google Agenda do cliente e entrega à IA só os horários livres. A conta usada
  (`agenda-conta.ts`): o **Google do próprio cliente**, se ele conectou no painel dele (03/12/2026,
  ver [painel-admin/google-agenda-cliente.md](../painel-admin/google-agenda-cliente.md)); senão, a agenda
  compartilhada com o Google da SYN pelo ID colado no admin. Permissão cancelada = a IA não confirma horário.
- **Fuso horário por cliente** (aba Agenda; padrão Brasília): horários livres, data combinada, lembrete e
  eventos seguem o fuso do cliente.
- Os horários livres respeitam o horário de atendimento, a antecedência mínima, os dias à frente, a
  folga entre atendimentos e os dias fechados.
- **A IA marca de verdade, com ferramentas (04/12/2026)** (`agenda-ferramentas.ts`): com a agenda ligada e o
  Google conectado, a IA recebe no código as ferramentas `ver_horarios_livres`, `marcar_horario` (início,
  serviço, nome, e-mail), `remarcar_horario` e `cancelar_horario`, mais uma regra fixa (`BLOCO_AGENDA_FERRAMENTAS`)
  que fica acima das instruções da empresa: o prompt não consegue tirar. Ao marcar, o painel lê o Google
  NA HORA (sem cache), confere se o horário está livre e dentro das regras, cria o evento (título
  "Serviço — Nome", telefone e e-mail na descrição, a pessoa como convidada: o Google manda o convite) e
  só então devolve "MARCADO" para a IA confirmar. Ocupado, fora do expediente, e-mail errado ou Google fora
  do ar viram ERRO, e a IA não pode dizer que marcou. **Rede de segurança:** se ela escrever "está
  agendado/marquei" sem nenhuma ferramenta ter marcado, o painel volta uma vez com um aviso para ela
  marcar ou reescrever (`conversarIa`, `simulador.ts`). O nome e o e-mail ficam no contato (`contatos.email`,
  migração 0055). **Simulador (04/12/2026):** marcar cria o evento de verdade no Google com "[TESTE]" no título
  (sem registro, lembrete nem CRM), para ver funcionando; pode apagar depois.
- **Um bloco só de agenda (04/12/2026)**: com Google conectado, as regras de agenda (`BLOCO_AGENDA_FERRAMENTAS`
  + serviços, profissionais, dias fechados, o que pedir) vão num bloco ÚNICO, logo DEPOIS do prompt da empresa,
  com escopo: manda em dia/horário/marcação; no resto manda o prompt. Antes eram vários textos antes do prompt,
  que se contradiziam ("a equipe confirma" × "você marca").
- **Agenda inteira (04/12/2026)**: a lista "Agenda consultada agora" mostra TODOS os dias do prazo (inclusive
  "sem horário livre" e "FECHADO") e TODOS os horários livres de cada dia (antes: só 8 por dia e os dias cheios
  sumiam, e a IA completava inventando). `ver_horarios_livres` aceita uma data e devolve o dia inteiro.
- **Trava sempre ligada (04/12/2026)**: dizer "está agendado/marquei" sem ter marcado faz a IA reescrever,
  também sem Google conectado (aí ela diz que anotou e a equipe confirma). O CRM avança sozinho para
  "agendado". Sem Google conectado continua o jeito antigo (marca escondida + `SEM_AGENDA_REAL`).
- A IA recebe os horários que o contato já tem e pode **remarcar** ou **cancelar** (com Google: pelas
  ferramentas; sem: pelas marcas REMARCADO e CANCELADO, `agenda-contato.ts`). Remarcar muda o evento no Google; cancelar apaga.
- **IA pode agendar mas sem Google conectado** (03/12/2026): ela não confirma horário nem escreve a marca;
  pergunta o serviço, o dia e o período, anota e diz que a equipe confirma (`SEM_AGENDA_REAL`, `agenda-ia.ts`).
  Antes, sem a lista de horários livres, ela podia inventar um horário.
- Antes de responder, a IA **confere no Google** os horários futuros do contato (03/12/2026,
  `agenda-cliente.ts`): se a clínica apagou ou mudou o evento direto no Google, o registro e o lembrete
  acompanham. A IA continua recebendo só horários livres (nunca nomes de outros pacientes).
- **Lembrete**: quando um horário é marcado, entra na fila uma mensagem de lembrete no WhatsApp,
  X horas antes (aba Agenda → Lembrete; padrão 1 dia). Ela muda se o horário for remarcado e é
  tirada se for cancelado.
- A aba **Agenda** tem a base completa e uma ficha para o cliente preencher pelo WhatsApp.

**Outras funções**
- **Áudio** (planos PRO e ELITE, `audio-ia.ts`): o áudio é transcrito pela OpenAI (Whisper) e o
  Claude responde. A API do Claude não recebe áudio; por isso a chave da OpenAI precisa estar em
  Configurações → APIs.
- **Follow-up com IA** (`ia-followup.ts`): quando o contato para de responder, a IA retoma a conversa
  depois de X horas, no máximo N vezes.
- **Ritmo humanizado** (`ritmo-ia.ts`): a IA espera e aparece como "digitando" igual uma pessoa. Cada tempo é ajustado numa frase ("Esperar [10] segundos…"), com um exemplo ao vivo do tempo de resposta.
- **Pedido de humano**: a IA para naquela conversa e avisa o grupo de avisos do cliente.
- **Simulador** na aba IA: é fiel ao WhatsApp, inclusive no tempo de resposta, em juntar as mensagens e no modo humanizado com partes (`teste-ia.ts`). Tem rascunho, "Publicar" e histórico de versões.
- **Painel do cliente → Minha IA**: o cliente vê o que a IA sabe e pede ajustes.

**Testes da IA** (bateria de mensagens com Aprovar/Reprovar): **saiu em 11/12/2026** a pedido do Matheus (não era usada e gastava muitos tokens). As tabelas `testes_ia_rodadas` e `testes_ia_itens` ficam no banco, sem uso. Para testar, use a conversa de teste do prompt (admin) ou o "Testar a minha IA" (painel do cliente).

## Próximos passos
- Avisar o grupo do cliente quando a IA remarcar ou cancelar um horário (hoje só o agendamento avisa).
- Teste cego Claude × GPT, se ainda fizer sentido.

## Pendências para outras áreas
- (nenhuma)
