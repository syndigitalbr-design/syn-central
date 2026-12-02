# Painel admin: todas as telas e o que cada botão faz

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).

Endereço: **https://admin.syngroup.online** (no PC: http://localhost:3000).
Toda tela, menos `/entrar`, exige login. Toda ação que muda algo fica registrada na **Auditoria**.

## Partes fixas (aparecem em todas as telas)

**Confirmações:** nenhuma ação usa a janela de confirmação do navegador. Quando algo pede
confirmação (ligar a IA, trocar de modo, excluir, publicar o prompt…), a pergunta aparece **no
lugar do botão**, com **Sim, …** e **Cancelar** (`src/components/pergunta-na-linha.tsx`).

**No computador:** menu à esquerda. **No celular:** barra fina no topo + botão ☰ que abre o menu.

| Item | O que faz |
|---|---|
| Cartão amarelo "Olá, Nome! 👋" | Mostra sua foto e e-mail. Clicar abre Configurações → Perfil |
| "N online agora" | Quantas pessoas estão com o painel aberto. Muda **na hora** quando alguém abre o painel; quem fecha some em ~5 s |
| **Avisos no canto** (embaixo à direita; no celular, embaixo) | Quando **qualquer pessoa** muda algo, todos os logados veem, inclusive quem fez ("Você…"). **Verde** = adicionou, **vermelho** = excluiu, **amarelo** = alterou. A barrinha embaixo marca 6 s; o mouse em cima pausa; o **X** fecha. No máximo 4 ao mesmo tempo |
| Menu | Início, Clínicas, Servidor, Dashboard, Operação, Auditoria, Configurações |
| Equipe ao vivo (24–25/11/2026) | Borda na cor do sócio em tudo que leva para onde ele está (menu, cartão do cliente, aba exata), faixa no canto "Breno está em …" (clicar leva até lá), campos digitados aparecem ao vivo para quem está na mesma tela (menos senhas e chaves). Borda na cor do sócio (com a foto ou a inicial) no item do menu onde ele está e a seta do mouse dele com o nome, quando os dois estão na mesma tela. Cor de cada um em Configurações → Perfil (padrão: dono azul, sócio verde). Posições só na memória do painel, transmitidas pela linha ao vivo (`src/lib/cursores.ts`, `src/components/equipe-ao-vivo.tsx`) |
| Tema claro / Tema escuro | Troca o tema (fica salvo só no seu navegador). O escuro é o padrão |
| Sair | Encerra o login neste aparelho |

Se o login expirar (30 min sem usar), qualquer tela volta para `/entrar`.

**Nada precisa de F5.** O que uma pessoa muda aparece na hora na tela de todo mundo (listas,
números, status do WhatsApp, verificação das chaves). Quando sai uma versão nova do painel,
aparece o aviso "Nova versão do painel. Atualizando…" e a tela recarrega sozinha uma vez.
Se a internet cair, a tela reconecta sozinha e se atualiza ao voltar.

## /entrar — Login

Campos e-mail e senha + botão **Entrar**. 5 senhas erradas seguidas bloqueiam aquele e-mail
por 15 minutos. Não existe cadastro pela tela nem login com Google (de propósito).
Depois de entrar, abre a tela **Início**.

## /inicio — Início (tela padrão depois do login)

Enxuta (item C da lista A–L): três números grandes do dia e o que precisa de alguém agora.
**Atualiza sozinha a cada 30 s** (além dos avisos ao vivo). No celular, um bloco embaixo do outro.

| Bloco | O que mostra | De onde vem |
|---|---|---|
| Saudação | "Bom dia/Boa tarde/Boa noite, Nome!" + dia da semana e data (horário de Brasília) | — |
| **Mensagens hoje** (cartão grande) | Mensagens que **clientes** mandaram hoje (desde 0 h de Brasília) para as clínicas fora da lixeira. Embaixo, à parte: "+ N no Controle" (grupos de teste). Clicar abre as Conversas | `mensagens` (direção `entrada`, com `clinica_id`); Controle: `mensagens` com `recurso_id` |
| **Pedidos de humano** (cartão grande) | Conversas abertas passadas para a equipe em que a **última mensagem é do cliente** (ninguém respondeu ainda). Fica vermelho se tiver algum; clicar abre a conversa mais urgente | `conversas` (`transferida`, `aberta`) + última `mensagens.origem` = `paciente` |
| **Clínicas ativas** (cartão grande) | Clínicas com situação "Ativa", fora da lixeira. Clicar abre Clínicas | `clinicas` |
| **Precisa de você** | Alertas do mais urgente para o menos. Cada um tem um botão que leva direto para onde resolve. Sem nada: **"Tudo em dia ✅"** | ver lista abaixo |
| Saúde do sistema (faixa fina, no fim) | Bolinha de cada serviço (Painel, n8n, Evolution, Webhook, Easypanel) + memória e disco. Clicar abre **Servidor**. Carrega por último, sem travar a tela | `lib/saude.ts`, `usoDoServidor` |

**Sem dado = 0:** cada número tem a própria consulta; se uma falhar, aquele número mostra 0 (e o
erro vai para o log), sem quebrar a tela. Saíram (19/11): Leads novos (o n8n ainda não grava
leads), atalhos, últimas atividades (estão na Auditoria) e implantação das clínicas (está em cada
clínica).

**Alertas do "Precisa de você"** (código: `src/lib/inicio.ts`):

| Urgência | Alerta | Botão leva para |
|---|---|---|
| Agora (vermelho) | Paciente esperando um humano há mais de **10 min** (a última mensagem da conversa é do paciente) | a conversa |
| Agora (vermelho) | WhatsApp de uma clínica **ativa** não conectado | aba WhatsApp da clínica |
| Hoje (laranja) | Painel sem **Cloudflare Access** na frente (só aparece no servidor, nunca no PC) | Cloudflare |
| Hoje (laranja) | **5 ou mais** senhas erradas em 24 h | Auditoria |
| Hoje (laranja) | Ações que deram erro nas últimas 24 h (fora login) | Auditoria |
| Hoje (laranja) | Chaves de API que falharam na última conferência | Configurações → APIs |
| Quando der (roxo) | Clínica **ativa** sem Telegram, sem prompt ou com a IA desligada | aba que falta |

> **Nome na tela (20/11/2026): "Clínicas" virou "Clientes".** O menu, os títulos e as mensagens
> falam em **cliente** (o negócio que a SYN atende) e **empresa** para os dados dele ("Nome da
> empresa", "WhatsApp da empresa"). Quem manda mensagem no WhatsApp para o cliente aparece como
> **contato**. Por baixo nada mudou de nome: endereços continuam `/clinicas/...`, a tabela continua
> `clinicas` (o n8n depende dela) e o código usa `clinica`. A pasta no n8n passou a ser
> "Cliente — \<nome\>" (as antigas são renomeadas na próxima sincronização).

## /clinicas — Clientes (antes "Clínicas")

No topo, sempre, o cartão **Controle** (roxo com borda turquesa, "só sócios"): resumo dos recursos
e das mensagens de hoje do Controle. Clicar abre `/controle`. Não tem filtro nem botão de excluir.

- Cartão de cada clínica: foto do WhatsApp (ou as iniciais), nome, nicho, situação,
  sinais de WhatsApp / Telegram / IA, mensalidade.
- **Busca** (nome, responsável ou telefone): filtra sozinha 0,3 s depois que você para de digitar.
- **Filtros**: situação (implantação, ativa, pausada); WhatsApp (conectado, desconectado, sem WhatsApp); IA (ligada, desligada); ordem (nome, mais novas, maior mensalidade).
- **+ Nova clínica**: abre `/clinicas/nova`.
- **Desligar todas as IAs** (vermelho, ao lado de Novo cliente; mostra quantas estão ligadas): emergência. Pergunta se tem certeza e pede para digitar **4 letras sorteadas na hora**; põe todos os clientes em Desligado e desliga a IA do Controle. Fica na Auditoria (23/11/2026).

### /clinicas/nova — Novo cliente
Nome, **WhatsApp da clínica** (obrigatório: o número que vai atender), área, responsável, telefone → **Cadastrar clínica**. **Antes de criar**, a Evolution confere (pelo WhatsApp do Controle, que precisa estar conectado) se o número tem WhatsApp: sem WhatsApp → não cria e diz o motivo; número de outra clínica → não cria; Controle desconectado → cria e anota "não deu para conferir" na etapa Banco.
Cria a clínica (copiando o **Modelo padrão**: prompt, modelo, limite, horários, pausa e mensagens)
e abre a página dela. **Na mesma hora o painel monta tudo lá fora**, sem esperar o "Gerar QR Code":
instância `syn-<slug>` na Evolution (com a chave dela guardada cifrada), webhook para o motor do
n8n, pasta **"Cliente — \<nome\>"** e fluxo **"Lógica — \<nome\>"** no n8n. O quadro **Montagem**
da Visão geral mostra cada etapa ao vivo. Depois é só escanear o QR Code na aba WhatsApp.

### /clinicas/[id] — Página do cliente

Topo **discreto, numa linha** (item E): voltar, nome, área, situação e os 3 sinais pequenos (WhatsApp, Telegram, modo de resposta). Sem foto nem cartão. Abas:

| Aba | O que tem | Botões |
|---|---|---|
| **Visão geral** | Só os dados básicos: nome, área, responsável (e telefone dele), mensalidade e situação. Embaixo, **sempre o quadro inteiro da montagem, ao vivo** (painel → Evolution → n8n, cada etapa com ✅ ⏳ ❌; aparece já ao abrir a clínica recém-criada), com **Tentar de novo** se algo falhar e, pronto, **Configurar lógica no n8n ↗**; clínica nunca montada: **Montar agora** | **Salvar dados** (numa clínica já montada também **sincroniza**: renomeia pasta e fluxo se o nome mudou e recria o que sumiu lá fora; o nome da instância nunca muda). **Mensalidade:** campo vazio quando não tem valor; aceita só números; ao sair do campo formata sozinho (500 → 500,00). A ficha da Operação não é mais criada daqui |
| **WhatsApp** | **Conectar** (revisado em 23/11/2026): **Gerar QR Code** ou **Conectar por código** (8 letras, para quando não dá para usar a câmera; precisa do número da empresa cadastrado). **Um pareamento por cliente, no servidor:** quem clica gera e **todos que estão na tela veem o mesmo QR/código em até 2 s**, com "gerado por Fulano" e a contagem (QR: 1 min; código: 2 min); clicar de novo não gera por cima. Só o servidor renova o QR (a cada 20 s) e confere se conectou (a cada 3 s); conectou → a tela muda sozinha para todos. **Cancelar (para todos)** fecha. **Número da empresa** (Trocar número; a Evolution confere; se não der para conferir, salva e avisa em verde). Conectaram **outro número** → aviso vermelho aqui e alerta no Início (só quando o WhatsApp devolve um número de telefone de verdade). Situação, número e nome do perfil. **Confere sozinha a cada 10 s** | **Conectar WhatsApp** (cria a instância `syn-<slug>`); **Gerar QR Code**; **Conectar por código**; **Reconectar (QR Code novo)** (desconecta e já abre o QR para todos); **Desconectar WhatsApp**: desconecta **na hora e de verdade** (logout na Evolution, que tira o aparelho de "Dispositivos conectados" no celular; se a Evolution responder que a sessão dela já caiu, o painel **reabre a sessão e faz o logout de novo**; se mesmo assim não der, para de usar a conexão e mostra o motivo + como tirar pelo celular, nunca finge que deu certo; a foto e o número somem daqui; um QR aberto fecha para todos; a resposta da Evolution fica na Auditoria); **Ligar a este cliente** (usa uma instância que já existe) · **Desconectar/Reconectar só aparecem com tudo conectado** (WhatsApp + Evolution respondendo). Com o WhatsApp conectado, mostra se **as mensagens chegam direto no painel** (✓) ou ainda pelo n8n (com o motivo). Desconectar **sempre** deixa o painel desconectado: se a Evolution der erro, o painel confere de novo; travada em "conectado" → reinicia a sessão dela; ainda travada → apaga a conexão `syn-<nome>` (a tela volta para **Conectar WhatsApp**); nem isso → desconecta só no painel (`desconectado_em`) e avisa para conferir o celular. Um "conectado" velho da Evolution não volta a aparecer até gerar QR/código novo (23/11/2026) |
| **Telegram** | Chat ID e link do grupo da clínica | **Salvar Telegram**; **Enviar teste** (manda uma mensagem de teste no grupo) |
| **IA** | Liga/desliga, gasto do mês, prompt, modelo, limite mensal | **Ligar IA / Desligar IA**; **Salvar configuração** |
| **Regras** | Horário de atendimento por dia, pausa para humano (minutos), números ignorados | **Salvar regras** |
| **IA** | **Modo de resposta** (2 cartões, desde 23/11): **Desligado** (só grava e mostra) · **IA** (responde sozinha no WhatsApp em poucos segundos com o **prompt publicado** e o modelo; mostra o que falta: prompt publicado, modelo, chave da Anthropic). O modo Teste saiu. **Comportamento da IA** (25/11): **Padrão da SYN** ou **Escolher para este cliente**, com os nichos e uma caixinha por subnicho (apagadas enquanto o padrão estiver marcado) → **Salvar comportamento** (Auditoria). **Modo IA: prompt**: o campo tem altura fixa e rola só por dentro (a página não rola junto); prompt à esquerda, **salvo sozinho** (só o que a própria pessoa digitou; rascunho vazio nunca é guardado; com rascunho diferente, o quadro verde **"No ar agora"** mostra o publicado) enquanto se escreve e **ao vivo para todos** (mostra "Editado agora por …"); **borda verde neon** quando o texto é o publicado (o que está no ar). **Conversa de teste** à direita, **a mesma para todos** (quem perguntou, "IA pensando…"), chama a Claude direto do painel, mostra o custo em US$; nada vai para o WhatsApp nem para Conversas. **Números que a IA responde** (vazio = todos; com números, só eles, os outros aparecem em Conversas sem resposta). **Tempo para a IA responder** (0 a 300 segundos depois da última mensagem do contato; responde as seguidas de uma vez). **Modo IA: modelo e limite** (tabela Haiku/Sonnet/Opus, limite em US$; atualiza ao vivo). **Gasto da IA no mês** ao vivo (US$ e R$, hoje, respostas, custo médio, tokens, previsão do mês, quanto falta para o limite e em quantos dias acaba) | **Usar modo …** (confirmação na própria tela), **Publicar**, **Voltar ao publicado**, **Recomeçar conversa**, **Salvar modelo e limite**. Trocas de modo, publicações e modelo na Auditoria |
| **Agenda** | "A IA pode agendar?" (24/11). Desmarcado (padrão): a IA nunca agenda, mesmo se o prompt mandar | **Deixar a IA agendar** / **Não deixar** (Auditoria) |
| **Base de dados** | **Follow-up com IA** (no topo, 25/11): **Ligar o follow-up com IA**, **Esperar sem resposta** (1 a 168 horas), **No máximo** (1 a 5 vezes seguidas; zera quando o contato responde) e **Como a IA deve fazer o follow-up** → **Salvar follow-up**; aviso se o cliente não está no modo IA; embaixo, quantos follow-ups foram enviados nos últimos 30 dias e quantos contatos responderam depois. A IA só manda se a última mensagem da conversa foi dela (não de alguém da empresa), com as regras do atendimento, e não manda se a conversa já terminou. Itens que a IA usa além do prompt: anexar PDF/foto/.txt (a IA transcreve uma vez; até 8 MB) ou escrever. Cada item: nome, texto editável, "Usar". Limite 80 mil caracteres no total | **Anexar**, **Adicionar**, **Salvar**, **Remover** (Auditoria) |
| **Conversas** | **Foto do WhatsApp** de cada contato (24/11). **Tokens**: cada resposta da IA mostra tokens e US$ embaixo do nome; topo da conversa = total da conversa; topo da aba = total do cliente. **Humano assumiu** (24/11): faixa amarela "a IA está parada nesta conversa, volta às HH:MM ou com 'IA <código>' no grupo de alertas" + botão **Voltar ao atendimento com IA**. Contatos (o mais recente em cima, última mensagem, "esperando humano", "IA desligada aqui") e o histórico do escolhido: **Cliente** à esquerda, **IA** e **Humano** à direita, com horário e separação por dia; em grupo, o nome de quem escreveu (sem repetir "IA · IA"). Mostra **\*negrito\***, **\_itálico\_**, **\~riscado\~**, **\`mono\`** e quebras de linha como no WhatsApp. Mensagem do cliente sem resposta ganha a marca **"sem resposta"**. **Só leitura, atualiza sozinha a cada 5 s.** No celular: lista → toque no contato → histórico (seta para voltar) | Clínica: botão com o **modo de resposta** atual ("Trocar o modo na aba IA →"); Controle: botão **IA de \<recurso\>**. **Resposta neste contato** (liga/desliga só aquele contato). Os botões de IA são **interruptores** (chavinha verde = ligada, com "clique para ligar/desligar"; ligar pede confirmação). Os dois ficam na Auditoria |
| **Números** | Mensagens recebidas, respondidas, leads, agendamentos, transferências no período | Escolher o período |
| **Histórico** | Tudo o que foi feito nesta clínica, do mais novo para o mais antigo (até 200): quando, quem, o quê e **o que mudou** ("Nome: Bella → Bella Centro"). O resto está na Auditoria | — |
| **Excluir** (última aba) | O que acontece ao excluir e o campo para digitar o nome da clínica | **Mandar para a lixeira** (com confirmação): o atendimento para na hora, a instância é desconectada e apagada na Evolution e a pasta e o fluxo são apagados no n8n; fica 30 dias em Controle → Lixeira |

## /controle — Controle (interno da SYN, só sócios)

Área fixa, **não é clínica e não pode ser excluída**. **Abre direto no chat, sem título** (só as abas). No computador a área tem a **altura da tela, como no WhatsApp Web**: a página não rola; a lista de contatos e o chat rolam cada um por conta própria (no celular continua lista → conversa). A escolha do recurso (ex.: **SYN \| Teste IA**) fica na mesma linha do botão **IA de \<recurso\>**. Cores leves: balões claros com contorno fino. Na lista de Clínicas, o cartão do Controle é turquesa suave (diferente das clínicas, sem o roxo escuro). Abas:

| Aba | O que tem |
|---|---|
| **Conversas** (`/controle`) | Escolhe o recurso (ex.: **SYN \| Teste IA**, grupo do WhatsApp) e lê as conversas, igual à aba Conversas da clínica. Em grupo, quem escreve aparece como **Participante** + o nome. Botões **IA de \<recurso\>** (geral, começa desligada) e **IA neste contato** |
| **Grupos** (`/controle/grupos`) | Grupos do WhatsApp ligados ao painel, com **função** (Alertas de atendimento humano · Avisos da SYN · Relatórios · Outro) e **cliente**. **Criar grupo** (nome, por qual número: da SYN ou de um cliente conectado, participantes) e **Ligar um grupo que já existe** (lista os grupos do número escolhido) | **Criar grupo**, **Ver grupos desse número**, **Ligar ao painel**, **Salvar** (função/cliente), **Tirar do painel** (Auditoria) |
| **Número da SYN** (`/controle/numero`) | O WhatsApp da SYN (instância principal do Controle): situação, número e nome. Sem número: **Gerar QR Code**. Conectado: **Trocar número** (desconecta e mostra QR novo, com confirmação) | Auditoria na troca |
| **Recursos** (`/controle/recursos`) | Lista dos recursos (instância provisória `syn-teste`, grupo "SYN \| Teste IA"…), só leitura por enquanto. Criar e editar: fase 4 do [plano](../specs/2026-11-18-controle-e-orquestracao.md) |
| **Lixeira** (`/controle/lixeira`) | Clínicas excluídas, com quantos dias faltam para sumir de vez (30 dias) e o quadro **Exclusão** de cada uma. **Restaurar** (volta para as listas e monta tudo de novo; o WhatsApp precisa de **QR Code novo**) · **Apagar agora** (com confirmação; só apaga do banco se a desmontagem lá fora deu certo) · **Tentar de novo** (se uma etapa da exclusão falhou). O que passou de 30 dias é apagado sozinho (conferido no máximo uma vez por hora, ao abrir Clínicas ou a Lixeira) |

## /servidor — Servidor

Atualiza sozinha enquanto a aba está aberta.
1. **Serviços da SYN** (a cada 1 s): Painel, n8n, Evolution, Webhook, Easypanel. Para cada um:
   "No ar / Fora", tempo de resposta em ms e uma linha do último minuto.
   Botão **Abrir X** para os que têm site (n8n, Evolution manager, Easypanel).
2. **Uso do servidor** (a cada 2 s, vindo do Easypanel):
   processador (núcleos e %), memória, disco, tempo ligado e uma tabela com **cada serviço**:
   processador, memória, arquivos no disco. Serviço novo aparece com selo **novo**,
   parado aparece com selo **parado**, apagado some. O nome abre o serviço no Easypanel.
   Precisa da chave do Easypanel em Configurações → APIs.

- **Capacidade e custos** (`/servidor/capacidade`, botão no topo do Servidor, 24/11/2026): plano atual (pela memória medida), quantos clientes ainda cabem (memória livre com 15% de folga ÷ memória por cliente), em quantos meses enche (ritmo de clientes novos em 90 dias), clientes que cabem em cada plano Hostinger (KVM 1/2/4/8), custo do servidor por cliente (despesas "servidor" que repetem todo mês) e o peso estimado de cada cliente ao vivo. Conta em `src/lib/capacidade.ts`.

## /dashboard — Dashboard (dinheiro da SYN)

Abas **Visão geral**, **Lançamentos** e **Por clínica**.

**Visão geral**
- Períodos prontos: Hoje, 7 dias, 30 dias, Este mês, Mês passado, 90 dias, Este ano;
  ou datas "de / até" + **Aplicar**. Agrupar por dia, semana ou mês.
- Cartões: Receita, Despesas, Lucro (ou Prejuízo), comparando com o período anterior.
- **Evolução**: gráfico de Receita × despesas ou Lucro, em Barras, Linhas ou Área.
- **Para onde foi o dinheiro**: despesas por categoria.
- **Clínicas no período**: receita, custo de IA e lucro de cada clínica.

**Lançamentos**
- Lista do mês. **Salvar lançamento** cria uma entrada (receita) ou saída (despesa) com categoria,
  descrição, valor, data e clínica (opcional). **Apagar** remove um lançamento.
- As mensalidades das clínicas ativas viram receita do mês sozinhas (marcadas como automáticas;
  dá para apagar se a clínica não pagou).

**Por clínica** (`/dashboard/clinicas`, item H da lista A–L)
- Uma linha por clínica (fora da lixeira): **Por mês** (mensalidade), **Paga desde** (primeira
  mensalidade lançada), **Próx. vencimento** (dia do vencimento, padrão 10), **Situação** (**Em
  dia** · **Atrasada (N meses)** = alguma mensalidade vencida e não paga · **Sem cobrança**),
  **Total pago** (só as marcadas como pagas), **Custo de IA** (tudo o que a IA gastou com ela),
  **Sobrou** (total pago − custo de IA, vermelho se negativo) e o total embaixo.
- Clicar no nome abre o **mês a mês** (`/dashboard/clinicas/<id>`): os 6 números da clínica, o
  **dia do vencimento** (1 a 28, **Salvar**) e cada mês com valor, vencimento e situação (pago em
  dd/mm, atrasada ou a receber), com **Marcar como pago** / **Desfazer**. Tudo fica na Auditoria.
- ⚠️ As mensalidades lançadas antes de 19/11/2026 começam **não pagas**: marque como pagas as que
  as clínicas já pagaram, senão aparecem como atrasadas.

## /operacao — Operação (funil de vendas da SYN; antes se chamava CRM)

Endereços antigos `/crm/...` continuam funcionando (levam para `/operacao/...`).

Abas no topo: **Hoje**, **Pipeline**, **Prospecção**, **Follow-ups** (Agenda, Reuniões, Cadências e
Relatórios aparecem apagadas até ficarem prontas). Todas as abas estão prontas. **Pipeline** (25/11): grade fixa de 3 colunas no computador (as 9 etapas em 3×3), 2 no tablet e 1 no celular, colunas da mesma linha com a mesma altura e nomes que quebram linha em vez de cortar.

| Aba | O que tem |
|---|---|
| **Hoje** (`/operacao/hoje`) | **Meta do dia** (contatos feitos hoje ÷ meta, com barra). **Fila de hoje**: tarefas atrasadas (borda vermelha) e de hoje, cada uma com **WhatsApp**, **Adiar 1 dia** e **✓ Feito**; o nome abre a ficha. **Sem próximo passo**: leads ativos sem nada marcado |
| **Follow-ups** (`/operacao/followups`) | Leads ativos em grupos: Atrasados, Hoje, Amanhã, Esta semana, Depois, Sem próximo passo. Caixinhas para marcar vários (ou **Marcar todos**) e **Adiar 1/3/7 dias** ou trocar o **Responsável** de uma vez |
| **Prospecção** (`/operacao/prospeccao`) | **Minerar leads** (25/11): nicho e cidade → **Buscar no Google Maps / Google / Instagram / LinkedIn ↗** (busca pronta em outra aba) e **Começar sessão de prospecção →**. **Cadastro rápido**: uma linha por lead (empresa, contato, WhatsApp, Instagram, cidade, nicho, origem), com cidade/nicho/origem "de todos" para as linhas em branco, **+ 3 linhas**, **Cadastrar todos** (até 200; quem já existe fica de fora). **Importar planilha** (.csv, separado por vírgula ou ponto e vírgula; colunas empresa, contato, telefone, whatsapp, email, instagram, site, cidade, nicho, origem; até 2.000 linhas). Quem já existe (mesmos últimos 9 dígitos do telefone, mesmo e-mail ou mesmo nome) fica de fora e é listado no aviso. Embaixo, a lista de leads frios e em primeiro contato, com as mesmas ações em lote |
| **Sessão de prospecção** (`/operacao/prospeccao/sessao?nicho=&cidade=&origem=&pular=`) | Um lead frio por vez (Lead frio ou Primeiro contato, sem contato marcado para depois de hoje; o mais antigo primeiro), com filtros de nicho, cidade e origem, quantos faltam e quantos contatos você fez hoje. À esquerda: telefone (ligar), WhatsApp, Instagram, site, e-mail, Ficha e **Mensagens prontas**. À direita: **Como foi o contato** (DM, LinkedIn, WhatsApp, Ligação, E-mail, Visita; já vem escolhido pelo que o lead tem), observação e o **resultado**, com botões que mudam conforme o canal (atalhos 1 a 9). Ligação: não atendeu, caixa postal, número indisponível, atendeu, falou com recepção, pediu retorno, interessado, agendou, não tem interesse; WhatsApp/DM/e-mail: sem resposta, visualizou e não respondeu, número indisponível, respondeu, pediu retorno… "Pediu retorno" deixa escolher quando. Regras: Não atendeu / Sem resposta / Caixa postal → tenta de novo amanhã às 9h; Respondeu / Interessado → retorno amanhã às 9h; **Agendou reunião** → pede dia e hora e cria a reunião na Agenda; **Não tem interesse** → vai para Perdido ("Sem interesse"). Tudo vai para a linha do tempo, e o próximo lead aparece. **Pular este lead** deixa para depois | Auditoria em cada registro |

| **Agenda** (`/operacao/agenda?ver=dia\|semana\|mes&data=AAAA-MM-DD`) | Tarefas da Operação (follow-up, ligação, reunião, tarefa) com uma cor por tipo, das 6h às 23h, linha vermelha na hora atual. **‹ Hoje ›** navega; **Dia / Semana / Mês** troca a vista (semana de segunda a domingo). **Criar:** arraste numa área vazia (de 30 em 30 min; no celular, toque no horário; no mês, clique no dia, começa às 9h) → janela com título, tipo, lead (opcional), dia, início, fim e local/link. **Remarcar:** arraste o bloco (também para outro dia; no mês a hora fica a mesma). Clicar no bloco abre: lead, local, **Remarcar para** (dia e hora), **Excluir** (pergunta antes) e **✓ Feito**. Remarcar um follow-up também muda o próximo contato do lead. Com a agenda integrada e o Google da SYN conectado, os eventos criados direto no Google Agenda aparecem em **cinza tracejado** (só leitura; clicar abre no Google/Meet), e as tarefas do painel vão para o Google sozinhas (logo depois de cada mudança e a cada 2 minutos; apagar aqui apaga lá). **Como a agenda funciona** (embaixo, 25/11): **Só do painel** (padrão; agenda só da SYN, sem botões do Google Agenda) ou **Integrada ao Google Agenda** (aparecem **Google Agenda ↗** e, em cada tarefa, **Adicionar ao Google Agenda ↗**; quando o Google for conectado, as etapas 9 e 11 levam e trazem sozinhas). **Links do Google** (sem precisar conectar o Google): **Google Agenda ↗** e **Google Meet ↗** no topo (sempre); **Criar sala no Google Meet ↗** na janela de nova tarefa (abre uma sala nova; cole o link em "Local ou link"); em cada tarefa, **Adicionar ao Google Agenda ↗** (abre o Google Agenda com título, horário e local preenchidos; é só salvar lá) e **Entrar no Meet ↗** quando o local é um link do Meet |

| **Cadências** (`/operacao/cadencias`) | **Cadências**: sequências de contato (ex.: dia 0 DM, dia 2 WhatsApp, dia 4 ligação). Cada uma mostra os passos e quantos leads estão nela; **Editar** (nome, Ligada, passos com dia 0–90, canal e o que fazer; subir/descer/tirar; até 20) e **Excluir** (pergunta antes). **+ Nova cadência**. **Leads em cadência**: passo atual (ex.: 2/5) e situação (Em andamento, Pausada, Terminou), com **Pausar** e **Tirar**. **Modelos de mensagem**: um ou mais por canal, com `{{nome}}` (primeiro nome do contato, ou a empresa), `{{empresa}}`, `{{segmento}}` e `{{cidade}}`; editar, excluir, criar |

**Como a cadência funciona:** colocar um lead (Prospecção ou Follow-ups: marque e escolha em **Colocar na cadência…**; ou na ficha do lead) cria uma tarefa por passo na Agenda, às 9h do dia (passo de hoje que já passou das 9h fica para agora). **✓ Feito** na tarefa avança o passo. Se o lead **responder** (resultado "respondeu", "interessado" ou "agendou" em Registrar contato), as cadências dele **pausam sozinhas** e as tarefas futuras somem. Na aba **Hoje**, a tarefa de cadência mostra o canal e os botões **WhatsApp com texto** / **E-mail com texto** / **Copiar texto**, já com o modelo do canal preenchido. Na ficha do lead, **Mensagens prontas** mostra todos os modelos preenchidos. **Follow-up com IA** (ficha do lead e sessão de prospecção, 25/11): escolhe o canal, um pedido extra opcional e **Escrever com IA**; a IA (Haiku) lê a ficha e a linha do tempo e escreve a mensagem, que dá para ajustar e enviar com **WhatsApp com texto** / **E-mail com texto** / **Copiar texto**. Nada é enviado sozinho.

| **Relatórios** (`/operacao/relatorios?periodo=semana\|mes\|30dias\|personalizado&de=&ate=&pessoa=`) | Período: **Esta semana** (segunda a hoje), **Este mês**, **Últimos 30 dias** ou de/até (**Ver**); pessoa: **Todo mundo** ou uma (**Filtrar**). Números: **Contatos feitos** (tudo que não é anotação), **Respostas** (respondeu/interessado/agendou, com a % dos contatos), **Reuniões marcadas** (agendou), **Leads novos**, **Fechados** (com o valor mensal somado) e **Perdidos** (mudaram para a etapa no período e continuam nela), **Ligações** (com quantas foram atendidas e a %), **WhatsApp** (quantos responderam), **Sem resposta** (inclui visualizou) e **Números indisponíveis**. **Resultado de cada contato**: tabela canal × resultado (quantos e a %). **Contatos feitos por dia** (barras; o número aparece ao passar o mouse). **Por canal**, **Por pessoa** (o nome filtra), **Funil agora** (leads em cada etapa hoje) e **Motivos de perda** | Só leitura |
| **Metas** (`/operacao/metas`) | **Metas da equipe** (barras feito/meta; verde quando bate; **Tirar**). **Quem fez o quê**: por pessoa, hoje e na semana (contatos, ligações, atendidas, WhatsApp, DMs, respostas, reuniões, fechados), leads sob responsabilidade e tarefas de hoje (com as atrasadas); o nome abre o relatório da pessoa; aviso de leads sem responsável. **Metas de cada pessoa**. **Nova meta**: de quem (equipe ou pessoa), o quê (contatos, ligações, ligações atendidas, WhatsApp, DMs, e-mails, visitas, respostas, reuniões, leads novos, fechados), quanto e período (por dia, semana, mês); se já existe igual, troca o número. A meta da equipe "contatos por dia" é a meta da aba Hoje. O Início mostra um resumo (metas da equipe de hoje e da semana) | Auditoria |
| **Reuniões** (`/operacao/reunioes`) | Topo: se o **seu Google** e a **agenda da SYN** estão conectados (com link para conectar). **Nova reunião**: nome, lead (opcional), **Na hora** ou **Agendar** (dia e hora), duração (15 min a 2 h), convidados (e-mails) e pauta → **Criar reunião**: a sala do Google Meet sai no Google de quem criou (anfitrião) e o evento vai para o Google Agenda da SYN com os convidados (o Google manda convite e lembrete); a reunião também vira tarefa na Agenda e o lead no começo do funil sobe para "Reunião marcada". **Próximas reuniões** (com "agora" quando está acontecendo, **Entrar ↗**, **Copiar texto** do link, **Chamar sócio** e **Cancelar reunião**) e **Últimas 2 semanas**; embaixo, **Abrir o Google Meet ↗** e **Abrir o Google Agenda ↗**. **Chamar sócio** (25/11): escolhe quem da equipe recebe o aviso (mostra quem está online); a pessoa vê na hora um aviso grande, com som, "<nome> está te chamando para a reunião …" com **Entrar na reunião ↗** e **Agora não**; quem está fora vê ao abrir o painel (vale 15 min); depois de clicar, não volta. **Cancelar reunião** (pede confirmação): tira da agenda do painel e do Google Agenda da SYN, e os convidados recebem o aviso de cancelamento do Google | Auditoria |

**Apagar lead** (25/11): na ficha lateral (embaixo da linha do tempo) e na ficha completa, **Apagar lead** (pede confirmação); em Prospecção e Follow-ups, marque vários e **Apagar**. Apaga de vez o lead com a linha do tempo, as tarefas e as cadências; os eventos dele no Google Agenda da SYN também saem. Quem já virou cliente não perde o cliente. Para quem só não deu certo, o melhor continua sendo mover para "Perdido" (entra nos relatórios).

Código: `src/lib/crm-hoje.ts`, `src/lib/crm-agenda.ts`, `src/lib/crm-cadencias.ts` e `src/lib/crm-relatorios.ts` (+ testes), `operacao/mensagens.tsx` (botões de mensagem pronta e "Colocar na cadência"), `operacao/cadencias/editor.tsx`, `src/lib/agenda-datas.ts` (datas em Brasília, usado no servidor e na tela), `operacao/lote.tsx` (lista com caixinhas), `operacao/agenda/grade.tsx` (grade de arrastar).

- Colunas por etapa: Novo, Conversando, Proposta, Fechado, Perdido. Busca por nome.
- **Arrastar:** pegue o cartão e solte na coluna da etapa. Mouse: clicar e arrastar. Celular:
  **segurar o cartão um instante** e arrastar (deslizar rápido continua rolando a tela). Teclado:
  Tab até o cartão, Espaço para pegar, setas para escolher a coluna, Espaço para soltar, Esc
  cancela. Clicar no nome abre a ficha. O cartão muda na hora; se o servidor recusar, ele volta
  e aparece um aviso. Os outros logados veem a mudança ao vivo.
- **+ Novo contato** (`/operacao/novo`): empresa, responsável, telefone, e-mail, nicho, cidade,
  valor mensal, origem, próximo contato, observações → **Salvar contato**.
- **/operacao/[id]**: **Salvar** os dados; mudar a etapa; **Anotar** (anotação com data e autor);
  **Virou cliente: criar clínica** (cria a clínica com os dados do contato e liga os dois).

## /auditoria — Auditoria

Lista de tudo que foi feito: quem, quando, o quê, em que, se deu certo. Inclui tentativas de
login (certas e erradas). Só leitura. Duas abas (item G da lista A–L):

| Aba | O que mostra |
|---|---|
| **Recentes** (`/auditoria`) | Só os **100 registros mais recentes** |
| **Arquivo** (`/auditoria?ver=arquivo`) | Todo o resto (nada some do banco), 100 por página (**Mais antigos →** / **← Mais novos**). Filtros: **Ver por** semana (padrão: a atual), mês, dia ou período (de/até), e **Quem fez** (todos ou um acesso). Os filtros ficam no endereço da página, dá para mandar o link |

Código: `src/lib/auditoria-lista.ts` (+ testes).

## /configuracoes — Configurações

**Google (25/11/2026):** na aba **APIs**, no topo, o cartão **Google da SYN (agenda)** (onde a agenda sempre cai) e o **Seu Google (Meet e foto)**; no grupo **Google (Agenda e Meet)**, os campos **ID do cliente OAuth** e **Chave secreta do cliente OAuth** (com **Pegar a chave**; o selo confere de verdade no Google). Na aba **Perfil**, o cartão **Seu Google**. Botões: **Conectar** (abre a tela do Google; volta com "Conectado: e-mail" ou o motivo do erro), **Trocar conta**, **Desconectar** (pede confirmação e cancela a permissão no Google). Ao conectar o seu Google, se o seu perfil não tem foto, a foto do Google entra sozinha. O cookie do login é SameSite=Lax (desde 25/11/2026) para a volta do Google chegar logada; o **Conectar** regrava o cookie de quem entrou antes disso.

| Aba | O que tem | Botões |
|---|---|---|
| **Perfil e senha** | Nome e foto (até 200 KB) | **Salvar perfil**; **Trocar senha** (pede a atual). O dono não troca a senha pelo site: aparece o aviso "Senha do dono" |
| **APIs** | Chaves de cada integração, por grupo: WhatsApp (Evolution), Telegram, IA, n8n, Easypanel | **Salvar** (já confere se a chave funciona); **Remover**; **Verificar de novo**; **Pegar a chave** (abre a página onde a chave é gerada, com o passo a passo). Selo ✓ Válida / ✗ Inválida / ? Não deu para conferir. A chave aparece só com o final (••••1234) |
| **Acessos** | Quem tem acesso, quem está online, seus aparelhos | Só o dono: **Criar acesso** (nome, e-mail digitado duas vezes, senha digitada duas vezes); **Trocar senha** de outra pessoa; **Remover acesso** (digitar o e-mail por extenso). Todos: **Sair dos outros aparelhos**. Embaixo, **Administrador do painel do cliente** (26/11/2026): **só existe um**, e os sócios entram com o mesmo login (ao mesmo tempo, se quiserem). Login livre (até "."), senha de 12+ (era 8+ até 27/11/2026). Só o dono cria, troca o login/nome, troca a senha (todos os aparelhos saem) e remove |
| **Aparência** | Cores do painel | **Paletas com nome**: as prontas (SYN, Oceano, Floresta, Pôr do sol, Grafite, Uva) e as criadas por vocês. Clicar numa paleta carrega as cores; dá para mudar cor por cor, com prévia. **Usar estas cores no painel**; **Voltar ao padrão SYN**; **Salvar como nova paleta** (com o nome que quiser); na paleta escolhida, **trocar o nome e as cores** ou **apagar** (com confirmação). A paleta em uso mostra "(em uso)". Se as cores em uso não estiverem em nenhuma paleta, entram sozinhas como "Minhas cores". Vale para todos os acessos. Código: `src/lib/tema.ts` (+ teste), preferência `paletas_painel` |
| **Painel do cliente** | Quem tem login e o suporte | **Quem tem login no painel do cliente** (todos os clientes, só para ver; o botão **Gerenciar** abre a aba "Acesso do cliente" daquele cliente). **Login de cliente se cria só dentro do cliente** (Clientes → cliente → Acesso do cliente). **WhatsApp de suporte da SYN** (o número que os botões "Falar com a SYN" e "Esqueci minha senha" abrem). O administrador do painel do cliente fica em **Acessos** |
| **Nichos e categorias** (`?aba=listas`) | Três listas: **Áreas das clínicas** (Nova clínica, Visão geral, filtro de Clínicas), **Categorias de receita** e **Categorias de despesa** (o "Tipo" em Dashboard → Lançamentos). Cada item mostra quanto está em uso | **Adicionar**; **Salvar** (muda o nome, vale na hora em todo o painel); **↑ ↓** (ordem nas listas); **Remover** (com confirmação; só aparece quando nada usa o item). **Mensalidades** e **IA** têm 🔒: dá para renomear, não para remover (as contas automáticas usam). Tudo na Auditoria |
| **Comportamento da IA** (`?aba=comportamento`) | **Nichos e subnichos (30/11/2026).** Nicho = assunto (ex.: "Personalidade e tom de voz"), só com nome; dentro dele, subnichos (Alegre, Extrovertida…), cada um com o próprio prompt. **Padrão** no subnicho = vale para todo cliente que não escolheu. Texto que o nicho tinha virou um subnicho com o mesmo nome (`normalizar`). Subnicho novo nasce fora do padrão, para não mudar a IA de todos sem querer. Na aba IA do cliente escolhe-se por subnicho. **Catálogo pronto:** 39 nichos e 190 subnichos (`lib/comportamento-catalogo.ts`), com os prompts de `lib/comportamento-prompts.ts` postos uma vez só onde estava vazio (`instalarPrompts`; cópia de antes na preferência `ia.comportamento.prompts`), cadastrados uma vez quando o painel sobe (`instalarCatalogo`); o que tinha prompt ficou no fim, e o que for removido depois não volta. Cada nicho é **Só um** (opções opostas: bolinha na aba IA, um Padrão só) ou **Pode combinar vários**. Cada subnicho tem uma frase de "O que faz", que não vai para a IA. A ordem da tela é a que vai para a IA. Antes dos itens vai `ABERTURA_COMPORTAMENTO`: ler tudo como um jeito só; em choque, vale o item mais abaixo; fatos e regras vêm do prompt do cliente e da base, o jeito de conversar vem do Comportamento. **Nicho com "antijailbreak" no nome** = prioridade máxima (`ehPrioridade`): todos os subnichos dele com prompt valem sempre, para todos os clientes, logo após a segurança, e um lembrete vai depois do prompt do cliente. Vai antes do prompt do cliente; prompt vazio não vai. Código: `lib/ia-contexto.ts` (+ teste) | **Criar nicho**, **Criar subnicho**, **Salvar**, **Subir/Descer**, **Remover** (o nicho leva os subnichos, com confirmação); tudo na Auditoria |

## /privacidade e /termos — páginas públicas (25/11/2026)

Abrem **sem login** (exigidas pelo Google para o app OAuth). Privacidade: quem usa o painel, que dados guarda, exatamente o que usa das contas Google (nome/e-mail/foto, eventos do Google Agenda da SYN, salas do Meet), a declaração de Uso Limitado da política de dados das APIs do Google, onde os dados ficam, por quanto tempo e como pedir para apagar (LGPD). Termos: uso interno da equipe da SYN.

## Painel do cliente (clientes.syngroup.online)

1ª versão em 25/11/2026, refeita no mesmo dia no **layout SYN** (o desenho que o Matheus fez). **Mesmo app** do admin, outro endereço: o `src/proxy.ts` leva `clientes.syngroup.online/<caminho>` para as telas de `src/app/portal/<caminho>`. No `clientes.` nada do admin abre (as rotas `/api` dão 404); no `admin.`, `/portal` dá 404. No PC: `http://clientes.localhost:3100`. **Layout SYN:** fundo azul-marinho, cartões de "vidro" com brilho azul, barra lateral com o logo SYN, o menu e o cartão **Plano Atual** embaixo (no celular, o menu abre num botão). **Atualiza sozinho a cada 30 s.** **Tema (28/11/2026): CLARO por padrão.** O escuro (cinza neutro, sem o azul-marinho/roxo) só se escolhe em Configurações → Geral → **Tema do painel**; fica guardado no navegador numa chave só do painel do cliente (`syn-tema-cliente`; o admin continua com `syn-tema`, escuro por padrão). O menu lateral e a barra do celular seguem o tema (só a marca da tela de entrar continua com `.syn-escuro`). **Menu (28/11/2026):** Início · Conversas · CRM · Relatórios · WhatsApp · Configurações. Os endereços antigos continuam funcionando: `/atendimentos` e `/clientes` levam a **Conversas**, `/automacoes` leva a **Configurações**. **Foto do contato** (26/11/2026): Clientes, Conversas, Atendimentos e o topo da conversa usam a mesma peça `FotoContato` (foto do WhatsApp ou bonequinho azul). **Cada login só vê a própria clínica** (a clínica vem da sessão, nunca da tela). **O que cada plano libera (28/11/2026, pedido do Breno; `src/lib/cliente/planos.ts` + teste):** **SYN START** = painel básico (Início, Conversas, WhatsApp, Configurações e o relatório básico: os números e as mensagens por dia); **SYN PRO** = painel intermediário (+ relatório completo com dashboard: velocidade IA x equipe, quem respondeu, horários e dias da semana, e a planilha); **SYN ELITE** e **SYN PERSONALIZADO** = painel completo (+ CRM e follow-up). O que o plano não libera **continua visível**: o CRM fica no menu com cadeado e, ao abrir, mostra **"Disponível no plano SYN ELITE"**, o que o cliente ganha e os botões **Quero o SYN ELITE** (WhatsApp de suporte da SYN, mensagem pronta) e **Comparar os planos** (site); nos Relatórios do START, o dashboard vira esse mesmo convite (para o PRO) e "Baixar planilha" fica com cadeado; em Configurações, o follow-up aparece com cadeado e "Quero o SYN ELITE". O servidor também recusa (mexer no CRM, ligar/ajustar o follow-up, baixar a planilha), não só a tela. Desligar o follow-up continua possível em qualquer plano. **Sem plano escolhido (clientes antigos), tudo fica liberado.** A aba Configurações → Plano mostra o painel do plano e o que está liberado ou com cadeado.

| Tela | O que tem |
|---|---|
| **/entrar** | No computador: à esquerda o login, à direita a marca ("SYN · Seu cliente não espera, sua IA também não.") e o que o cliente acompanha lá dentro (só texto, **sem números de exemplo**). No celular, só o login. **E-mail ou login** e senha, com o **olho** para mostrar a senha. **Esqueci minha senha** abre o WhatsApp de suporte da SYN com a mensagem pronta (sem número cadastrado, mostra "fale com a SYN"). 5 senhas erradas bloqueiam por 15 min |
| **/** (Início) | **Refeito em 28/11/2026: acolhedor e cabe numa tela (computador), sem rolar.** Em cima, as **boas-vindas**: foto do WhatsApp da empresa (`clinica_whatsapp.foto`; sem foto, a inicial) com bolinha verde/vermelha, a data e o nome da empresa, **"Bom dia/Boa tarde/Boa noite, [primeiro nome]! 👋"** e UMA frase verdadeira: sem WhatsApp = "falta só conectar" + botão **Conectar WhatsApp**; WhatsApp ok e IA desligada = botão **Pedir para ligar a IA**; tudo ok = "Este mês a IA já respondeu N mensagens por você" + selos **WhatsApp conectado** e **IA atendendo**. **Desde 28/11/2026 (pedido do Breno):** no meio, em destaque (cartão dourado, números grandes), **O que a IA fez em [mês]** (horas economizadas, estimativa de 3 min por resposta; resolvidas só pela IA; mensagens da IA) com o link **Ver o relatório**, e ao lado **Respondidas pela IA** (% das mensagens dos últimos 7 dias). Saíram Mensagens hoje, Contatos novos e Tempo médio de resposta (continuam nos Relatórios). Embaixo, **Atendimentos por dia** (7 ou 30 dias, com a linha de canais: WhatsApp %, Instagram em breve) |
| **/atendimentos** *(desde 28/11/2026 redireciona; ver abaixo)* | Cada conversa dos últimos 30 dias: quem atendeu (IA ou equipe + IA), mensagens recebidas e se terminou. Totais em cima |
| **/conversas** | **Sem rolar a página (29/11/2026).** Título e filtros numa linha (**Todas, Esperando resposta, Com a IA, Com a equipe, Resolvidas**, com o número); embaixo, a lista (foto, nome, hora, última mensagem, não lidas) e, ao lado, a conversa aberta (`?c=<contato>`), com cara de WhatsApp (`.wa-painel`/`.wa-balao`). No topo da conversa: nome, quem atende ("Atendida pela IA" / "pela sua equipe" / "Resolvida") e os botões **Vou atender**, **Devolver para a IA** e **Resolver**; no rodapé, **Responder no WhatsApp**. Saíram por pedido do Matheus: cartões de números, selo em cada linha, ficha do contato e textos de explicação. `/conversas/<id>` leva para `/conversas?c=<id>` |
| **/automacoes** *(desde 28/11/2026 redireciona; ver abaixo)* | O que a IA faz sozinha: atendimento, tempo para responder, follow-up, horário e "responder fora do horário" (ativo ou desligado). Só para ver |
| **/clientes** *(desde 28/11/2026 redireciona; ver abaixo)* | Quem já falou com a empresa: primeiro contato, nº de mensagens, última conversa. Busca por nome ou número |
| **/crm** | **Completo em 29/11/2026 (plano ELITE).** Quatro visões: **Quadro** (arrastar o cartão; no celular, "Mover para"), **Lista** (tabela), **Tarefas** (todas as abertas, a que vence antes em cima) e **Etapas** (renomear, criar, apagar e ordenar; sempre há uma de entrada, uma de venda feita e uma de perdido; até 10). Topo: em negociação, vendido, ticket médio, conversão (ganhos ÷ decididos), **passos atrasados** e **parados há 7 dias ou mais** (clicar filtra). Busca (nome, número, interesse, etiqueta), filtros e **Planilha** (`/crm/planilha`). **Novo contato** à mão. A ficha (gaveta) tem tarefas, dados do negócio (etapa, valor, interesse, próximo contato, responsável, origem, e-mail, etiquetas, motivo da perda, resumo) e histórico (mudanças de etapa, anotações, tarefas feitas, com autor). Código: `lib/cliente/crm.ts` (+ teste). No admin, `/crm` leva para Operação |
| **/relatorios** | **Um relatório por plano (29/11/2026)**, sempre contado das mensagens gravadas (`lib/cliente/relatorio.ts`). **START:** o período em uma frase, 4 números (pessoas atendidas, cuidadas só pela IA, respostas fora do horário, tempo economizado) e mensagens por dia. **PRO:** + de/até, variação contra o período anterior (só com 5 ou mais no anterior), mensagens, contatos novos, horários combinados, com a equipe, **velocidade** IA × equipe, quem respondeu, horas e dias, **planilha**. **ELITE** (`relatorioElite`): + **O que os números mostram** (frases com condição; sem dado, não aparecem), **Do contato à venda** (funil do CRM em R$), **Esperando resposta agora** (mais de 30 min, até 14 dias), mapa dia × hora, novos × que voltaram e follow-ups. Contato criado à mão no CRM não conta como contato novo |
| **/whatsapp** | Conectado: foto, número e **Desconectar WhatsApp** (29/11/2026), que usa o mesmo `desconectarWhatsapp` do admin: tira o aparelho também de "Aparelhos conectados" no celular; se a Evolution não confirmar, a tela explica como terminar pelo celular. Desconectado: o QR (aparece e se renova sozinho), os 3 passos e o suporte. Quem desconecta **continua vendo** as conversas: a trava "conecte o WhatsApp" só vale para quem não tem nenhuma mensagem gravada (`jaUsou`) |
| **/configuracoes** | **Reorganizada em 28/11/2026: tudo o que se liga, desliga e ajusta fica aqui** (a antiga Automações IA entrou aqui). Abas: **IA e atendimento** (a padrão): **IA atendendo** (interruptor; ligar só funciona se a SYN já preparou modelo e chave, senão aparece "A SYN ainda está preparando a sua IA"), **Marcar horários na agenda**, **Follow-up** (interruptor + depois de quantas horas e quantas vezes; a instrução escrita pela SYN continua), **Tempo para responder** (na hora até 2 min), **Horário de atendimento** (editor por dia) e **Responder fora do horário**. **Empresa e perfil**: dados da empresa (alteração pela SYN), **Tema do painel** (claro padrão / escuro), **Seu perfil** (foto e nome) e **E-mail e senha**: o cliente **não troca a senha sozinho**, pede para a SYN (botão Pedir troca de senha). **WhatsApp e canais**, **Avisos**, **Plano**. Código: `lib/cliente/ajustes.ts` (+ teste), que usa as mesmas funções do admin (`definirModo`, `definirAgenda`, `salvarFollowup`, `salvarEspera`), com auditoria |
| *(todas as telas)* | **Visual vivo (26/11/2026):** fundo com brilho azul, cartões que entram suavemente e sobem ao passar o mouse, números que sobem contando, gráficos que se desenham, blocos "respirando" enquanto a tela carrega. Quem pede menos movimento no aparelho vê tudo parado. Os "fale com a SYN" viraram botões **Falar com a SYN** que abrem o WhatsApp de suporte com a mensagem pronta (dados da empresa, ligar/ajustar a IA, avisos, plano) |
| **/boas-vindas** | **Primeira tela de quem nunca conectou um WhatsApp** (sem número guardado; 26/11/2026): "Bem-vindo(a), [nome]! Vamos conectar o WhatsApp da [empresa]", o **QR Code** (o mesmo do admin, com o login da clínica; no celular fica centralizado e maior), os 3 passos e o que acontece depois de conectar. Se a clínica ainda não tem instância na Evolution, o painel **monta sozinho igual ao admin** (instância `syn-<slug>`, webhook do motor, pasta e fluxo no n8n; rodar de novo não duplica). **Pular por agora e ver o painel** guarda a escolha neste aparelho (cookie `syn_pulou_whatsapp`) e abre o Início, onde o aviso "Passo 1" continua. Conectou: vai sozinho para o painel. Quem já conectou um dia e caiu não vê esta tela (só o aviso). O modo administrador nunca vê | **28/11/2026:** embaixo do QR (aqui e em /whatsapp) fica o quadro **"Teve algum problema para conectar? Chamar o suporte"** (`AjudaQr`). **Quem pulou e nunca conectou um WhatsApp** (`travadoSemWhatsapp`: nem conectado, nem número guardado; o administrador do painel não trava) **não vê** os números do Início, Conversas, CRM nem Relatórios: no lugar aparece **"Conecte o WhatsApp para ver…"** com o botão Conectar e o suporte (`(painel)/trava.tsx`). Configurações e WhatsApp continuam abertos || **/escolher** | Só para **administradores do painel do cliente**: "Qual cliente você quer ver?", com busca. Escolhido, o painel abre como aquele cliente vê, com a faixa **"Modo administrador: você está vendo o painel de X · Trocar cliente"**. No modo administrador não há perfil nem troca de senha (isso é no admin). Cliente comum que abre /escolher volta para o Início dele |

**No admin:** aba **Acesso do cliente** em cada cliente: os logins (nome, e-mail, último acesso), **Trocar a senha** (a pessoa sai de todos os aparelhos), **Remover** (com confirmação), **Novo login** (nome, e-mail, senha de 8+), **Plano do cliente** (desde 28/11/2026 é uma lista: Sem plano, SYN START, SYN PRO, SYN ELITE, SYN PERSONALIZADO; define o que o painel libera e aparece no cartão "Plano Atual"; um nome antigo digitado à mão, como "Professional", continua na lista e vale como PRO). Tudo na Auditoria. Código: `src/lib/cliente/` (auth, sessão, `painel.ts` com os dados das telas + testes), `src/app/portal/`, `src/proxy.ts` (+ teste).

### Controle → Grupos: avisos do atendimento (29/11/2026)

Função **Avisos do atendimento** (a padrão ao criar; cliente obrigatório; atalho **Criar grupo de avisos** na aba WhatsApp do cliente). Ao criar ou ligar o grupo, o painel monta no n8n a pasta **"Grupo — <nome>"** e o fluxo **"Avisos — <nome>"**, já ligado. Em cada grupo: **o que recebe** (9 tipos), minutos de espera, hora do resumo, mostrar ou não o que o contato escreveu, **Montar/Conferir no n8n**, **Mandar aviso de teste** e os **últimos avisos** (enviado, barrado pelo n8n ou não enviado, com o motivo). Roda a cada 30 s em produção (`src/lib/avisos-grupo.ts` + teste; `avisos_grupo` garante que nada se repete). Só conta o que acontece depois de o grupo ser ligado. "Equipe assumiu" (e a função Alertas de atendimento humano) leva **resumo, o que falta, jeito da pessoa, como seguir e sugestão de mensagem** feitos pela IA (`lib/resumo-humano.ts`, 30/11/2026) e o código "IA 4821"; o grupo aceita a resposta. Aviso que falha não é mandado de novo sozinho: aparece no histórico.

### Estilo de visual (fixo)

**29/11/2026, painel do cliente sóbrio** (pedido do Matheus: "muito brilho, cara de IA"): azul `#27488f` (`bg-marca`, `text-azul`), cinzas neutros, superfícies lisas, linhas finas; sem degradê, halo, mancha de luz, cartão que pula nem cor decorativa. As regras ficam no bloco "Painel do cliente SÓBRIO" do `globals.css`. O menu fica parado e só a área da direita rola (`main`).

Desde 26/11/2026 o visual é **fixo**: o admin usa sempre o **Cartoon** (contorno grosso, sombra sólida, Baloo/Nunito; o original) e o painel do cliente sempre o **SYN** (Inter, azul elétrico; claro por padrão e escuro cinza à escolha do cliente) (as cores ficam em `[data-estilo="syn"]` e `:root[data-theme="light"] [data-estilo="syn"]` no `globals.css`; nas telas do portal use as cores com nome, como `text-tinta`, `text-tinta-media`, `bg-superficie`, `bg-realce` e `text-azul`, e não hexadecimais, senão o tema claro quebra). A escolha de estilos no admin (Profissional, Simples, Suave) foi retirada a pedido do Matheus ("vamos manter o padrão"); as regras de CSS antigas continuam no fim de `globals.css`, sem uso. Código: `src/lib/estilo.ts` (+ teste), regras `[data-estilo="..."]` no fim de `globals.css`.

### Agenda real do cliente (02/12/2026)
Aba **Agenda** do cliente: além de "A IA pode agendar?", o painel **Agenda do Google**: ID da agenda (compartilhada com o e-mail Google da SYN, permissão "Fazer alterações nos eventos") e duração do atendimento, com a prévia dos horários livres que a IA vê. Código: `src/lib/agenda-ia.ts` (horários livres, data e hora de agora, cache de 60 s) e `ocupadosDaAgenda`/`criarEventoNaAgenda` em `src/lib/integracoes/google.ts`. A data/hora e a agenda vão no FIM do pedido, depois da marca de cache. A marca da IA virou `[[SYN:AGENDADO|AAAA-MM-DD HH:MM|serviço]]`; com agenda ligada, vira evento e o aviso mostra a data legível.

### Ritmo das respostas da IA (02/12/2026)
Aba **IA** do cliente → **Ritmo das respostas**: **Tempo padrão** (tempo total; 30% silêncio, 70% digitando) ou **Realista humanizado** (janela do contato rápido; para o ritmo normal e o rápido: juntar mensagens picadas, silêncio antes de digitar, letras por segundo e teto do digitando; pausa entre mensagens e máximo de mensagens). Por dentro: o atendente (`src/lib/ia-atendente.ts`) grava a resposta em partes na fila `envios_ia` (`src/lib/ritmo-ia.ts` calcula); o carteiro (`src/lib/carteiro-ia.ts`, a cada 1 s) manda uma parte por vez por conversa, cancela o resto se a IA não puder mais falar ali, e a conversa só recebe outra resposta depois que a fila dela esvaziar. Desenho: `docs/superpowers/specs/2026-12-02-ritmo-ia-design.md`.
