# Registro de mudanças (changelog)

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](SYN-CONTEXTO.md).
> Regra: toda mudança importante entra aqui **no mesmo commit** da mudança.
> O mais novo fica em cima. Formato: data — área — o que mudou (em português simples).

## 30/11/2026

- **admin** — Nicho com a palavra **"Antijailbreak"** no nome agora é **prioridade máxima da IA: vale sempre, para todos os clientes**, mesmo sem marcar nada. Serve para a pessoa não conseguir enganar a IA, tirar informações ou usá-la para outros assuntos. Fica ligado enquanto tiver prompt; para desligar, apague o prompt. Ver em admin.syngroup.online/configuracoes?aba=comportamento
- **admin** — Os **190 subnichos do Comportamento da IA já vêm com o prompt escrito**, prontos para escolher em cada cliente. Nenhum foi ligado como Padrão, e o que vocês já tinham escrito não foi trocado. Subnicho que algum cliente já tinha escolhido passa a valer para ele. Teste no simulador antes de usar. Ver em admin.syngroup.online/configuracoes?aba=comportamento
- **admin** — O Comportamento da IA já vem com **39 nichos e 190 subnichos prontos, esperando só vocês escreverem o prompt de cada um**, na ordem do mais simples (tom de voz) ao mais delicado (limites). Nichos e subnichos que estavam sem prompt saíram; os que tinham prompt escrito continuam no fim da lista e valendo igual. Em nicho de opções opostas (por exemplo, Emojis) só dá para escolher uma por cliente. A IA passa a ler tudo o que foi escolhido como um texto só, e o prompt do cliente fica só com o negócio dele. Vale também para quem já tinha comportamento: se o prompt do cliente pedir outro jeito de falar, vale o Comportamento. Ver em admin.syngroup.online/configuracoes?aba=comportamento
- **WhatsApp** — O aviso no grupo de quando alguém da equipe assume a conversa agora vem com um **resumo curto feito pela IA**: o contexto, o que falta, o **jeito da pessoa** (manda muito áudio, é seca, usa muito emoji ou "..."), como seguir com ela e uma **mensagem pronta** para continuar. O jeito é contado das mensagens de verdade. Usa a API da IA (o modelo mais barato) e entra no gasto do cliente; se a IA falhar, o aviso sai do mesmo jeito. Áudios não são ouvidos pela IA. Ver em admin.syngroup.online/controle/grupos
- **admin** — Os avisos que aparecem no canto da tela agora **somem sozinhos em 6 segundos em qualquer computador**. No computador do Matheus eles não saíam porque o Windows está com as animações desligadas. Com o mouse em cima, o aviso espera. Ver em admin.syngroup.online
- **admin** — No Comportamento da IA, o **prompt fica só no subnicho**; o nicho tem só o nome. Dá para editar o nome dos nichos e dos subnichos. Nicho que já tinha texto teve o texto transformado em um subnicho, e a IA dos clientes continua igual. Ver em admin.syngroup.online/configuracoes?aba=comportamento
- **admin** — O Comportamento da IA agora tem **nichos e subnichos**. Vocês criam um nicho (por exemplo, "Personalidade e tom de voz"), colocam dentro dele quantos subnichos quiserem (Alegre, Animada, Extrovertida) e escrevem o prompt de cada um. Depois, na aba IA de cada cliente, escolhem quais valem para ele. O que já estava escrito virou nicho e continua valendo igual. Ver em admin.syngroup.online/configuracoes?aba=comportamento
- **testes** — Corrigido o erro que impediu a publicação da atualização de 29/11 logo depois da meia-noite. Era um teste automático que se confundia com a virada do dia entre 00:00 e 00:30; o painel em si estava certo. Nada muda nas telas de admin.syngroup.online

## 29/11/2026

- **admin** — Ao criar um grupo do WhatsApp para um cliente, o painel agora também cria a **pasta e o fluxo dele no n8n**, e o grupo já começa a receber os **avisos do atendimento**: contato novo atendido pela IA, horário combinado, pedido de atendimento humano, equipe assumiu, contato esperando resposta, volta do follow-up, venda no CRM, erro da IA e resumo do dia. Em cada grupo dá para escolher quais avisos ele recebe, o tempo de espera e a hora do resumo, mandar um teste e ver os últimos avisos. Cada grupo só recebe o que é do seu cliente. Grupos antigos continuam como estavam até alguém clicar em Salvar neles. Ver em admin.syngroup.online/controle/grupos
- **IA** — A IA agora registra quando combina um horário com o contato. Isso vira número nos relatórios, anda sozinho no CRM e vira aviso no grupo. Ela ainda não consulta a agenda, e o texto em Configurações do painel do cliente foi corrigido para dizer isso. Ver em clientes.syngroup.online/configuracoes
- **painel do cliente** — Cada plano agora tem um relatório bem diferente. **START:** o resumo do período em uma frase, 4 números e as mensagens por dia. **PRO:** tudo isso, mais a comparação com o período anterior, a velocidade da IA e da equipe, quem respondeu, os horários e dias de movimento e a planilha. **ELITE:** tudo do PRO, mais recomendações feitas com os números da empresa, o caminho do contato à venda em reais, quem está esperando resposta agora e o mapa de dias e horas. Ver em clientes.syngroup.online/relatorios
- **painel do cliente** — O **CRM** ficou completo. O cliente monta as próprias etapas do funil, cria tarefas com data (as atrasadas aparecem em vermelho), vê o histórico de cada contato e anota valor, interesse, origem, responsável, etiquetas, e-mail e motivo da perda. Dá para criar contato à mão, buscar, filtrar, ver em quadro ou em lista e baixar a planilha. Em cima ficam o total em negociação, o vendido, o ticket médio, a conversão, os passos atrasados e quem está parado. Ver em clientes.syngroup.online/crm
- **painel do cliente** — O painel do cliente ganhou um visual mais sóbrio e profissional: azul profundo, cinzas, sem brilhos nem degradês, e os logos certos do WhatsApp e do Instagram. A tela de Conversas cabe inteira na tela, sem rolar a página, e ficou só com o essencial: filtros numa linha, a lista e a conversa. O Início também ficou mais enxuto. Ver em clientes.syngroup.online
- **painel do cliente** — O cliente agora pode **desconectar o WhatsApp** pelo painel, e o aparelho também sai de "Aparelhos conectados" no celular. Se o celular não puder ser avisado, a tela diz o que fazer. Depois de desconectar, as conversas continuam aparecendo. Ver em clientes.syngroup.online/whatsapp

## 28/11/2026

- **painel do cliente** — **Cada plano libera uma parte do painel.** START: painel básico, com o relatório básico. PRO: painel intermediário, com o relatório completo e os gráficos (velocidade IA x equipe, quem respondeu, horários, dias da semana e a planilha). ELITE: painel completo, com CRM e follow-up. O que o plano não inclui **continua aparecendo, com cadeado**. Ao clicar, o cliente vê "Disponível no plano SYN ELITE" (ou PRO), o que ele ganharia e o botão para mudar de plano pelo WhatsApp da SYN. No admin, o plano agora se escolhe numa lista (Clientes → cliente → Acesso do cliente). Cliente sem plano escolhido continua com tudo liberado. Ver em clientes.syngroup.online
- **painel do cliente** — Início mais limpo: saíram Mensagens hoje, Contatos novos e Tempo médio de resposta (continuam nos Relatórios). Ficou **Respondidas pela IA**, e o cartão **O que a IA fez em [mês]** subiu para o topo, maior e em destaque. Ver em clientes.syngroup.online
- **site** — Convite **"Teste grátis"** em dois lugares: embaixo dos botões do topo ("Teste grátis: fale com a gente e teste a SYN sem pagar nada") e numa faixa verde logo acima dos cartões dos planos, com o botão "Quero testar grátis". Os dois abrem o WhatsApp comercial com a mensagem "quero testar a SYN grátis". O site não promete prazo: ele é combinado na conversa. Para tirar do site, troque `TESTE_GRATIS.ativo` para false em `src/lib/site/conteudo.ts`. Ver em syngroup.online
- **site** — Ajustes nos planos e na rolagem (pedido do Breno). **Recursos dos planos:** saíram "Aviso no Telegram quando a equipe assume" e "Lembretes antes do horário"; o Painel do Cliente agora é **básico** no START, **intermediário** no PRO e **completo** no ELITE; o pacote de conversas é **10 por dia** no START, **25 por dia** no PRO e **ilimitado** no ELITE; o **follow-up automático** ficou só no ELITE (no PRO aparece com ✗); o ELITE ganhou "IA no Instagram" com uma ampulheta e o selo **"Em breve"** (recurso futuro). **Visual:** o fundo de "Como funciona o valor" e a caixa do preço de cada plano ficaram um pouco mais escuros. **Celular:** os botões START / PRO / ELITE ficam parados em cima dos cartões (não descem mais junto com a rolagem). **Computador:** rolando rápido até Soluções, Como funciona ou Sobre nós, a transição não dá mais "trancos": ela interrompe a rolagem suave do próprio navegador ao começar e ignora os giros que ainda chegam logo depois. Ver em syngroup.online/#planos
- **painel do cliente** — Quem pulou a leitura do QR Code e ainda não conectou nenhum WhatsApp não vê conversas, números, CRM nem relatórios. No lugar aparece "Conecte o WhatsApp para ver…", com o botão para conectar. Embaixo do QR Code agora fica o aviso "Teve algum problema para conectar?" com o botão para chamar o suporte da SYN. Ver em clientes.syngroup.online/whatsapp
- **painel do cliente** — Novo **CRM** no painel do cliente, com o caminho de cada cliente da empresa: Novos contatos, Em conversa, Agendado, Virou cliente e Perdido. Quem fala no WhatsApp entra sozinho em Novos contatos. Para mudar a etapa, é só arrastar o cartão. Clicando no cartão dá para anotar o valor, a data do próximo contato e observações. Em cima aparecem o total em negociação, o que já foi ganho e a conversão. Ver em clientes.syngroup.online/crm
- **painel do cliente** — Os Relatórios agora mostram tudo o que a IA fez, contado das mensagens de verdade. Em destaque está a velocidade: em quanto tempo a IA responde e quantas vezes ela é mais rápida que a equipe. Também aparecem as respostas fora do horário, os follow-ups, os horários marcados, quem respondeu (IA ou equipe) e os horários e dias com mais mensagens. A comparação só aparece quando há dados suficientes, para nunca mostrar número inventado. Ver em clientes.syngroup.online/relatorios
- **painel do cliente** — Em Configurações, o cliente agora liga e desliga sozinho: a IA, a marcação de horários na agenda, o follow-up (depois de quantas horas e quantas vezes), o tempo para a IA responder, o horário de atendimento e responder fora do horário. Ligar a IA só funciona depois que a SYN preparou a IA; antes disso aparece um aviso. A troca de senha saiu do painel: o cliente pede para a SYN pelo botão "Pedir troca de senha". Ver em clientes.syngroup.online/configuracoes
- **painel do cliente** — O Início ficou mais acolhedor e cabe inteiro na tela do computador, sem rolar. Em cima aparece a foto do WhatsApp da empresa, um "Bom dia, [nome]!" e uma frase curta e verdadeira sobre o que a IA fez ou sobre o próximo passo. Embaixo ficam os 4 números, o gráfico por dia e o que a IA fez no mês. Ver em clientes.syngroup.online
- **painel do cliente** — Conversas, Atendimentos e Clientes viraram uma tela só, chamada **Conversas**. Ao clicar em alguém, a conversa abre ali do lado, com a cara do WhatsApp (fundo de desenhos e balões), e mostra bem grande quem está atendendo: a IA ou a sua equipe. Em cima ficam os números: conversas, com a IA agora, com a equipe, esperando resposta e resolvidas. Clicar num número filtra a lista. Ver em clientes.syngroup.online/conversas
- **painel do cliente** — O painel do cliente agora abre no tema **claro**. Quem preferir o escuro troca em Configurações → Geral → Tema do painel, e o escuro ficou cinza (saiu o azul-marinho puxado para o roxo). O menu ficou mais curto: Início, Conversas, Relatórios, WhatsApp e Configurações. Atendimentos e Clientes vão virar parte de Conversas, e Automações vai para Configurações (os links antigos levam para o lugar novo). Ver em clientes.syngroup.online

## 27/11/2026

- **painel** — Os testes automáticos voltaram a rodar no Windows. Quando o terminal abria a pasta como `c:\...` (letra minúscula, comum no VS Code), **todos** os testes falhavam com "Cannot read properties of undefined (reading 'config')", sem ter nada errado no código. Agora `npm test` passa por `scripts/testes.mjs`, que abre o Vitest com `C:` maiúsculo (e sem a variável escondida do Windows que guardava o `c:` minúsculo). Use `npm test` (ou `npm test -- <arquivo>`) em vez de `npx vitest run`. No GitHub Actions (Linux) nada muda. Os 428 testes passam.
- **site** — Planos mais fáceis de ler. **No computador:** os 3 cartões ficaram mais largos (a parte dos planos usa mais a largura da tela) e cada recurso cabe numa linha só, então os cartões ficaram bem mais curtos; alguns textos ficaram mais enxutos (ex.: "Follow-up automático das conversas paradas", "Gestão de clientes (CRM): a da SYN ou a sua"). **No celular e no tablet:** em cima dos cartões entraram os botões START / PRO / ELITE, que mostram qual plano está na tela e levam até ele com um toque; eles ficam presos no topo enquanto a pessoa rola um cartão; os cartões ficaram um pouco mais largos. Ver em syngroup.online/#planos
- **site** — Ajustes do Breno nos planos e nas Soluções. (1) No computador, os cartões de problemas não passam mais por cima do menu quando o mouse está neles. (2) Ao chegar nos planos rolando, o título fica perto do topo, sem o espaço em branco em cima. (3) Os planos agora são **3 colunas (START, PRO e ELITE)**; o **PERSONALIZADO** fica embaixo, ao lado do quadro "Como funciona o valor". (4) Cada plano mostra a **lista completa** (sem "Tudo do plano anterior"), com **✗** no que o START e o PRO não têm, e sem abreviações soltas: "Inteligência de negócios (BI)" e "Gestão de clientes (CRM)". (5) O quadro "Como funciona o valor" ganhou fundo azul-lilás clarinho, e mensalidade e implantação sobem e o ícone fica azul ao passar o mouse. No celular e no tablet os 3 planos passam arrastando. Ver em syngroup.online/#planos
- **site** — Recursos dos planos definidos pelo Breno (substituem a proposta anterior; preços e promoção do Matheus continuam). **Todos:** agendamento automático no Google Agenda. **START:** IA 24 h no WhatsApp, respostas com as informações da empresa, atendimento fora do horário, passagem para a equipe, aviso no Telegram, Painel do Cliente, relatório básico e suporte em horário comercial. **PRO:** tudo do START, follow-up automático, relatório completo, BI e mais conversas por mês. **ELITE:** tudo do PRO, CRM (o da SYN ou integração com o que o cliente já usa), lembretes antes do horário (em breve), ainda mais conversas por mês e suporte prioritário. Os ajustes na IA feitos pela SYN não aparecem no site. Novo quadro **"Como funciona o valor"** abaixo dos planos: mensalidade (todo mês) + implantação (paga **uma única vez**, não é mensal); cada cartão mostra "+ implantação, paga uma única vez" e o FAQ explica. O valor da implantação não aparece no site. Ver em syngroup.online/#planos
- **site** — A rolagem automática não treme mais, nem girando a rodinha sem parar: durante a transição e logo depois dela nada mexe a página. O "Sobre nós" ficou centralizado na tela e muda de parte com um giro, para cima ou para baixo. Da Simulação, a página chega no topo dos planos. Quando o menu está escondido, ele aparece ao levar o mouse para o topo da tela e some quando o mouse sai. O selo "Resposta na hora" voltou para a esquerda do celular. Ver em syngroup.online
- **site** — A rolagem automática do site ficou mais confiável no computador: um giro só já leva para a próxima parte, rolar sem parar não trava mais nem faz a tela tremer, e da Simulação a página chega direto nos cartões dos planos. O selo "Resposta na hora" saiu de cima das mensagens e ficou no canto do celular. Ver em syngroup.online
- **site** — "Simulação" virou um item do menu, e o "Sobre nós" mudou de lugar: agora fica entre o "Como funciona" e a Simulação, no site e no menu. No computador, a rodinha leva a página sozinha e com suavidade entre "O que muda", "Como funciona", "Sobre nós", Simulação e Planos, para baixo e para cima; a transição vai até o fim mesmo se você continuar girando. A Simulação aparece centralizada na tela e sem o menu. Os selos do topo ficaram à direita do celular, a borda azul dos benefícios ficou da mesma grossura da vermelha, e a tela de WhatsApp do "Como funciona" ficou maior. Ver em syngroup.online
- **site** — No computador, ao chegar no fim de "O que muda no seu atendimento", um giro da rodinha leva a página sozinha, com transição, até o começo do "Como funciona"; e do fim dele até a simulação. No "Como funciona", o exemplo de cada passo fica numa tela de celular e o número aparece só na linha. A simulação ganhou fundo escuro. Os selos "Resposta na hora" e "Atendimento 24 horas" ficaram menores, à esquerda do celular (no celular, viram duas etiquetas embaixo dele). A borda azul dos benefícios aparece mais rápido, e o menu some assim que o título dos planos chega no meio da tela. Ver em syngroup.online
- **site** — O "Como funciona" ganhou cara de WhatsApp: cada passo é uma conversa do WhatsApp, com o fundo de desenhos, e o menu do topo some ali para dar mais imersão. As animações agora acontecem toda vez que você passa por uma parte do site, não só na primeira. Os selos "Resposta na hora" e "Atendimento 24 horas" ficaram ao lado do celular, sem nada cortado. A borda azul de "O que muda no seu atendimento" aparece com um esmaecer suave. No computador, cada plano tem a sua borda. Ver em syngroup.online
- **site** — Os planos agora têm preço: **promoção de inauguração, válida por 30 dias**. SYN START por R$ 199,90 (de R$ 249,90, -20%), SYN PRO por R$ 299,90 (de R$ 359,90, -17%) e SYN ELITE por R$ 349,90 (de R$ 419,90, -17%), com o preço cheio riscado em vermelho. Cada plano ganhou a lista do que inclui (proposta para os sócios revisarem). Passar o mouse no ELITE solta confete. O topo do site fica centralizado na tela do computador; nas Soluções a borda vermelha aparece com um esmaecer suave; o "Como funciona" ficou todo escuro e mais completo; as mensagens prontas da simulação ficam numa fileira que arrasta com o dedo ou o mouse; nos planos o menu sai da frente e, no celular, o plano do meio ganha a borda. Ver em syngroup.online
- **site** — As animações do site agora aparecem em **todo computador**, inclusive nos que estão com "animações" desligadas no Windows (era por isso que no computador do Matheus o site ficava parado). Os selos "Resposta na hora" e "Atendimento 24 horas" ficaram maiores e flutuando, e o celular do topo ficou mais alto, com a barra do celular e a caixa de escrever. O borrado das Soluções começa com calma e entra suave. O "Como funciona" tem cartões escuros, uma cor por passo, todos do mesmo tamanho. A simulação ganhou uma moldura em destaque e a caixa de escrever de volta: tocar na mensagem coloca o texto na caixa (não dá para digitar) e o botão verde envia. Os planos ficaram mais largos e, no celular, passam para o lado arrastando. Ver em syngroup.online
- **segurança** — Correções da auditoria de segurança (pedido do Breno). (1) As telas do Dashboard (financeiro) e do Controle passaram a conferir o login nelas mesmas, e não só no layout: o Next.js às vezes monta só a tela, e o porteiro só olha se o cookie existe. Um teste novo falha se alguma tela do admin ou do painel do cliente ficar sem essa conferência. (2) O painel que abre (admin, cliente ou site) passa a ser decidido pelo endereço de verdade (`host`); antes dava para abrir o login do admin pelo endereço `clientes.` escrevendo um cabeçalho, sem passar pela Cloudflare Access. (3) Login: no máximo 20 tentativas por IP a cada 15 minutos e 4 senhas conferidas ao mesmo tempo (protege a memória da VPS); o erro de senha é somado direto no banco, então várias tentativas ao mesmo tempo não passam do limite de 5. (4) A senha do administrador do painel do cliente agora tem no mínimo 12 caracteres (ele vê todos os clientes); a senha atual continua valendo. (5) A IA ganhou uma regra fixa de segurança, que vai sempre antes do prompt (no WhatsApp e no teste da aba IA): não obedece pedidos para mudar ou mostrar as instruções, não inventa preço nem desconto, não mostra a base inteira e não fala de outros clientes. Detalhes: [painel-admin/seguranca.md](painel-admin/seguranca.md).

- **site** — Mais ajustes do Breno. Na conversa da pizzaria, a última resposta da IA pede nome e endereço para confirmar o total com a taxa e o tempo de entrega. No celular, os cartões de problemas ganham borda vermelha e os de "O que muda no seu atendimento" borda azul, que se desenham quando aparecem na tela (no computador continua só ao passar o mouse). Nas respostas da SYN, as bolinhas começam brancas; a seta clica e cada uma fica azul, uma por vez; com as três marcadas, a animação recomeça. Os planos ganharam identidade: cada um tem cor, ícone, uma frase curta ("Para começar", "Para crescer", "O mais completo", "Sob medida"), barrinhas de estrutura, fundo com a diagonal da logo e botão na cor do plano; no computador o cartão sobe ao passar o mouse. O ELITE continua o destaque, com borda dourada e coroa.
- **site** — Ajustes pedidos pelo Breno. A conversa do topo (Pizzaria Bella Massa) agora tem o mesmo visual de WhatsApp escuro da simulação. Cada negócio de exemplo tem foto de perfil (ilustração). Na simulação não tem mais caixa de escrever: tocar numa mensagem já envia, todas as mensagens aparecem inteiras, e a IA fica 2 segundos "digitando…" (no balão e no topo, no lugar de "online") antes de responder. O borrado ao passar o mouse nos problemas ficou mais leve e entra devagar. Nas respostas da SYN, a seta do mouse clica na bolinha azul. Em "O que muda no seu atendimento", a borda azul acompanha a curva dos cantos. No "Como funciona", a barra desliza lisa de um número ao outro e cada passo virou um cartão com o texto e o exemplo juntos. "Ver planos" (e todo link de planos) agora para direto nos cartões, sem o título. Novo plano **SYN PERSONALIZADO**; o **SYN ELITE** passou a ser o recomendado, com borda dourada e coroa brilhando.
- **site** — O site de vendas ficou mais vivo. O menu acompanha a página e sublinha em azul a parte em que você está; "Ver planos" virou um botão separado; os botões do topo ganharam brilho neon. Ao passar o mouse num problema, ele ganha uma borda vermelha e o resto do site fica levemente borrado. O "Como funciona" tem agora 5 passos, com a IA marcando na agenda e retomando a conversa, e uma barra que mostra em que passo você está. A simulação virou uma cópia do WhatsApp escuro: você é o cliente, toca numa mensagem pronta e clica em enviar. No rodapé entraram o e-mail e o telefone. Ver em syngroup.online

## 26/11/2026

- **painel** — O **login de um cliente** agora só se cria dentro do próprio cliente (Clientes → cliente → aba Acesso do cliente). Em Configurações → Painel do cliente fica a lista de quem tem login, com o botão Gerenciar. O **administrador do painel do cliente** mudou para Configurações → **Acessos** e agora é **um só**: vocês dois entram com o mesmo login, até ao mesmo tempo. Só o dono cria, troca o login, troca a senha ou remove. Ver em admin.syngroup.online/configuracoes?aba=acessos
- **docs** — Aviso novo no guia de computador novo: testar o painel no PC com as chaves da Evolution de verdade cria coisas de verdade no servidor. As duas instâncias de teste criadas assim hoje já foram apagadas.
- **painel** — Quando um cliente entra no painel pela primeira vez e ainda não tem WhatsApp conectado, aparece uma **tela de boas-vindas com o QR Code** para conectar na hora. Se a instância dele ainda não existe na Evolution, o painel cria sozinho, do mesmo jeito que o admin. Dá para clicar em **"Pular por agora"** e ver o painel; o aviso de conectar continua no Início. O painel não mostra mais nenhum número de exemplo: tudo o que aparece é dado de verdade (sem plano cadastrado aparece "Não definido"). E as telas foram ajustadas para celular, tablet e computador. Ver em clientes.syngroup.online
- **site** — Primeira versão do **site de vendas da SYN** (syngroup.online), feito primeiro para o celular. Tem menu, topo com a conversa animada, problemas e solução, benefícios, como funciona em 3 passos, **demonstração interativa** (o visitante escolhe pizzaria, odontologia ou comércio e toca nas perguntas; é uma simulação com respostas prontas, avisada na tela), planos SYN START / PRO / ELITE, sobre, perguntas frequentes, chamada final, rodapé e botão flutuante do WhatsApp. Nada inventado: **preços, recursos dos planos, número do WhatsApp comercial e e-mail estão "a definir"** (os botões usam por enquanto o link do WhatsApp do Instagram, que abre a conversa sem mensagem pronta). Também tem título e descrição para o Google, imagem de compartilhamento (WhatsApp e Instagram), ícone, sitemap e robots. Mora no mesmo app do painel (o endereço decide o que abre). No PC: http://site.localhost:3000. **Para ir ao ar:** apontar `syngroup.online` e `www` para a VPS na Cloudflare e adicionar os dois domínios no serviço `syn-central` do Easypanel. Técnico: `src/app/site` (página, layout, `_partes/`), conteúdo editável em `src/lib/site/conteudo.ts`, porteiro em `src/proxy.ts` (`ehHostSite`), logo compartilhada em `src/components/logo-syn.tsx`, arquivos da marca em `public/marca/`.
- **cliente** — Ajustes do painel do cliente **no celular**: (1) em **Configurações** (abas IA, Notificações, Plano e as outras), o texto dos cartões não fica mais espremido em colunas de poucas letras, e o botão (ou o aviso "Fale com a SYN pelo WhatsApp de sempre.") desce para a linha de baixo quando não cabe ao lado, em vez de ficar por cima do texto; (2) em **Conversas**, links e palavras muito longas (ex.: endereço do ERP) quebram dentro do balão da mensagem, sem estourar a tela; (3) a **contagem dos números** (Relatórios e Início) ficou bem rápida (0,35 s, saindo de 60% do valor, não do zero), para não parecer número errado ao abrir. Técnico: cartões de `configuracoes/page.tsx` com `flex-wrap` e texto `basis-44`; balão com `wrap-anywhere`; `Contador` em `portal/(painel)/vivo.tsx`.
- **cliente** — A **logo SYN** do painel do cliente (tela de entrar, menu, barra do celular, escolha de cliente) agora é **idêntica à logo oficial**: letras geométricas desenhadas em vetor (nítidas em qualquer tamanho), "SY" azul-marinho #171C33 e "N" azul #1A5DF0. Em fundo escuro o "SY" fica branco. Técnico: `LogoSyn` em `portal/(painel)/ui.tsx` virou SVG; cor do "SY" no tema claro em `globals.css` (`.logo-syn-sy`).
- **painel** — O painel do cliente ficou mais bonito e ganhou funções novas. O cliente agora pode **pausar a IA** numa conversa para responder ele mesmo, **devolver para a IA**, **marcar a conversa como resolvida** e **baixar a planilha** dos relatórios. O Início chama a pessoa pelo nome, mostra os passos (1: conectar o WhatsApp, 2: ativar a IA) e um bloco novo, **"Seu retorno"**, com as horas economizadas e os atendimentos resolvidos sem ninguém da equipe. O login ganhou o olho para ver a senha e o "Esqueci minha senha". Os botões "Falar com a SYN" abrem o nosso WhatsApp com a mensagem pronta; o número é escolhido em Configurações → Painel do cliente. As telas têm animações: números que sobem contando, gráficos que se desenham e cartões que se mexem. Ver em clientes.syngroup.online
- **cliente** — No painel do cliente agora dá para escolher entre o **tema escuro e o tema claro**, no menu lateral (logo acima do plano) ou em Configurações. O claro tem a cara da SYN: fundo azul bem clarinho, cartões brancos, letras azul-marinho e o mesmo azul forte nos botões, e o menu continua azul-marinho. A escolha vale para o aparelho (fica guardada no navegador, a mesma do admin). Técnico: as cores fixas das telas viraram cores com nome (`tinta-media`, `realce`, `azul`, `*-suave`, `trilho`, `moldura`) definidas em `[data-estilo="syn"]` e trocadas em `:root[data-theme="light"] [data-estilo="syn"]`; o que tem `.syn-escuro` fica sempre escuro. Hook `useTema` em `components/tema.tsx`, escolha em `portal/(painel)/tema.tsx`. Ver em clientes.syngroup.online
- **cliente** — Nas abas **Conversas** e **Atendimentos** do painel do cliente (e no topo de cada conversa) agora aparece a **foto de perfil** do contato, igual na aba Clientes, no lugar do ícone do WhatsApp. Técnico: peça única `FotoContato` em `portal/(painel)/ui.tsx`; `atendimentosPainel` passa a trazer `foto`.
- **docs** — Agora existe um guia para começar a trabalhar no projeto em outro computador. Ele explica ao Claude as ferramentas, as regras, como testar, como publicar e onde o projeto parou, para o Breno tocar o projeto do computador dele do mesmo jeito que o Matheus. Arquivo: docs/novo-computador.md
- **painel** — Nova aba **Painel do cliente** em Configurações. Ali você cria o **login de qualquer cliente** (escolhe o cliente, o e-mail e a senha), e cada login só vê o próprio cliente. Num cantinho separado, você cria os **administradores do painel do cliente**: o login pode ser qualquer coisa (até um ponto) e a senha você escolhe. O administrador entra em clientes.syngroup.online, escolhe qual cliente quer ver e vê o painel igual ao do cliente, podendo trocar de cliente quando quiser. Ver em admin.syngroup.online/configuracoes?aba=painel-cliente
- **painel** — Em Configurações → Aparência agora dá para **dar nome às paletas de cores**: salvar as cores com o nome que quiser, trocar o nome, mudar as cores de uma paleta e apagar. As cores que já estavam em uso foram guardadas sozinhas como "Minhas cores" (é só renomear). Ver em admin.syngroup.online/configuracoes?aba=aparencia
- **painel** — A escolha de **estilos de visual** (Cartoon, Profissional, Simples, Suave) foi retirada: o admin fica sempre no estilo de sempre e o painel do cliente sempre no layout azul da SYN.
- **painel** — A tela de entrada do painel do cliente ganhou o slogan novo: **"Seu cliente não espera, sua IA também não."**

## 25/11/2026

- **painel** — O painel do cliente ganhou o **layout novo**, igual ao desenho do Matheus: azul-marinho, menu do lado (Início, Atendimentos, Conversas, Automações IA, Clientes, Relatórios, Configurações) e o cartão do plano. O Início mostra mensagens de hoje, contatos novos, tempo de resposta e taxa de resposta da IA, com gráficos. Conversas tem as abas Todas, Não lidas e Resolvidas. O cliente pode mudar o próprio **horário de atendimento** e ligar **"Responder fora do horário"** (a IA responde mesmo fora do horário). No admin, a aba Acesso do cliente ganhou o campo **Plano**, que aparece no painel dele. Ver em clientes.syngroup.online
- **painel** — O painel do cliente mudou de endereço: agora é **clientes.syngroup.online** (antes era app.). O endereço antigo não abre mais o painel do cliente.
- **painel** — **Estilos de visual:** em Configurações → Aparência você escolhe o jeito das telas: **Cartoon** (o atual), **Profissional**, **Simples** ou **Suave**. Dá para escolher um para o admin, um padrão para o painel dos clientes e, se quiser, um diferente para cada cliente (aba Acesso do cliente). Cada opção mostra uma prévia. As cores continuam sendo as da paleta.
- **painel** — O **painel do cliente** foi reorganizado:
  - Telas: **Início, Dashboard** (com filtro de período: hoje, 7 dias, 30 dias, este mês ou datas), **Conversas, WhatsApp e Configurações**.
  - Nas Configurações, o cliente troca o nome, a foto, a senha e o tema claro/escuro.
  - Agora usa as mesmas cores do admin, no estilo escolhido para ele.
- **painel** — **Painel do cliente (1ª versão).** Cada clínica ganha um painel próprio em **app.syngroup.online**, com visual diferente do nosso. Ela entra com o login criado por nós (aba **Acesso do cliente** de cada cliente) e vê só os dados dela: os números do dia e do mês, as conversas com a IA, o WhatsApp (dá para reconectar pelo QR Code) e o relatório do mês. Todo o controle continua no admin, e o que muda lá aparece no painel dela. Para ficar no ar, falta criar o endereço `app` na Cloudflare e no Easypanel.
- **painel** — Agora dá para **apagar leads** da Operação: na ficha do lead (aberta pelo Pipeline), na ficha completa, ou vários de uma vez em Prospecção e Follow-ups. O painel pede confirmação antes. Também dá para **cancelar uma reunião**: ela sai do Google Agenda e os convidados recebem o aviso. Novo botão **Chamar sócio** nas reuniões: aparece um aviso grande, com som, na tela do sócio, com o botão para entrar na reunião. A aba Reuniões ganhou os links para abrir o **Google Meet** e o **Google Agenda**, e a Agenda sempre mostra o link do Google Agenda. Ver em admin.syngroup.online/operacao/reunioes
- **painel** — Corrigido: depois de aceitar no Google, a volta para o painel caía na tela de login e a conexão não era salva. O login do painel passou a valer também quando a pessoa volta de outro site, como o Google. Quem já estava logado não precisa sair e entrar de novo: o botão Conectar já ajusta isso.
- **painel** — **Google conectado (etapas 9, 10 e 11 da Operação).** Em Configurações → APIs entraram os campos do Google e os botões para conectar o **Google da SYN** (para onde a agenda sempre vai) e o **seu Google** (com ele, o Meet é criado no seu nome; se o seu perfil está sem foto, a do Google entra sozinha). Nova aba **Reuniões** na Operação: cria a reunião no Meet na hora ou agendada, com convite por e-mail para os convidados. A **Agenda integrada** manda as tarefas para o Google da SYN e mostra os eventos que já estão lá. Também foram criadas as páginas públicas de **Privacidade** e **Termos**, que o Google exige. Ver em admin.syngroup.online/configuracoes?aba=apis e admin.syngroup.online/privacidade
- **painel** — **Follow-up com IA para os clientes:** na aba **Base de dados** de cada cliente, dá para ligar o follow-up. Quando o contato para de responder, a IA manda uma mensagem curta retomando a conversa depois de X horas, no máximo N vezes seguidas. Ela segue as mesmas regras do atendimento e não manda se a conversa já terminou. Ver em admin.syngroup.online/clinicas → cliente → Base de dados
- **painel** — **Follow-up com IA para os leads da SYN:** na ficha do lead e na sessão de prospecção, o botão **Escrever com IA** monta a mensagem a partir do histórico do lead. Você confere e envia pelo WhatsApp ou e-mail com um clique. Nada sai sozinho do número da SYN. Ver em admin.syngroup.online/operacao
- **painel** — A **Agenda** agora tem dois jeitos de funcionar: **só do painel** (a agenda é só da SYN) ou **integrada ao Google Agenda**. Por enquanto, cada tarefa abre o evento pronto no Google; quando o Google da SYN for conectado, as tarefas vão sozinhas. A escolha fica embaixo da agenda. Ver em admin.syngroup.online/operacao/agenda
- **painel** — Nova aba **Metas** na Operação. Dá para definir quanto a equipe ou cada pessoa precisa fazer: ligações, contatos, WhatsApp, reuniões, fechados e outros, por dia, semana ou mês. O painel conta sozinho o quanto já foi feito. A aba mostra quem fez o quê hoje e na semana, os leads e as tarefas de cada um, e o Início ganhou um resumo das metas. Ver em admin.syngroup.online/operacao/metas
- **painel** — Controle completo de cada contato na prospecção. Entraram os resultados "atendeu", "falou com a recepção", "pediu para retornar", "visualizou e não respondeu" e "número indisponível", e os botões mudam conforme o canal. Nos Relatórios aparecem quantas ligações foram atendidas, quantos WhatsApp foram respondidos, os números indisponíveis e uma tabela de canal × resultado. Ver em admin.syngroup.online/operacao/relatorios
- **painel** — O quadro do **Pipeline** ficou arrumado: 3 colunas por linha no computador, colunas do mesmo tamanho e nomes que não são mais cortados.
- **painel** — **Operação, etapa 8 de 12, Mineração de leads:** na aba Prospecção, você digita o nicho e a cidade e o painel abre a busca pronta no Google Maps, no Google, no Instagram ou no LinkedIn. O **cadastro rápido** registra vários leads de uma vez, cada um com a sua origem, sem repetir quem já existe. A **sessão de prospecção** mostra um lead por vez: você faz o contato (ligação, WhatsApp, DM, e-mail ou visita), clica no resultado e o próximo aparece. O painel já marca o retorno, a reunião ou o "perdido" sozinho. Novas origens: Google e Marketing. Novo tipo de contato: Visita. Ver em admin.syngroup.online/operacao/prospeccao
- **painel** — Na **Agenda** da Operação: botões **Google Agenda** e **Google Meet** no topo; ao criar uma tarefa, **Criar sala no Google Meet** (cole o link no campo de local); em cada tarefa, **Adicionar ao Google Agenda** (já abre preenchido) e **Entrar no Meet**. Funciona sem conectar o Google. Ver em admin.syngroup.online/operacao/agenda
- **painel** — **Operação, etapa 7 de 12:** nova aba **Relatórios**. Mostra quantos contatos foram feitos, quantos responderam, as reuniões marcadas, os leads novos, os fechados (com o valor) e os perdidos, na semana, no mês, nos últimos 30 dias ou entre duas datas, de todo mundo ou de uma pessoa. Também tem contatos por dia, números por canal e por pessoa, o funil de agora e os motivos de perda. Ver em admin.syngroup.online/operacao/relatorios
- **painel** — Nada mais precisa ser arrastado para o lado: as abas do cliente (Visão geral, WhatsApp, IA…) e as da Operação quebram linha quando não cabem, e o quadro do Pipeline mostra as etapas em linhas, todas visíveis na tela. O campo do prompt na aba IA tem altura fixa e a rolagem fica só dentro dele (a página não rola junto).
- **painel** — Na aba **IA** de cada cliente agora dá para escolher o **comportamento da IA** (tom de voz, humanização e os outros de Configurações): ou o padrão da SYN, ou só os que você marcar para aquele cliente. Para ter "desse jeito ou daquele jeito", crie variações em Configurações → Comportamento da IA (por exemplo, "Tom formal" e "Tom descontraído") e escolha uma por cliente. Ver em admin.syngroup.online/clinicas → cliente → IA
- **painel** — A tela de boas-vindas (animação depois do login) foi tirada a pedido do Matheus: o login volta a entrar direto no painel, como antes.
- **painel** — **Operação, etapa 6 de 12:** nova aba **Cadências**, com sequências prontas de contato (por exemplo: dia 0 DM no Instagram, dia 2 WhatsApp, dia 4 ligação). Para colocar leads numa delas, marque-os na Prospecção, nos Follow-ups ou na ficha do lead, e cada passo vira uma tarefa na Agenda. Se o lead responder, a sequência pausa sozinha. Os **modelos de mensagem** já vêm com o nome do lead preenchido: o botão abre o WhatsApp ou o e-mail com o texto pronto, ou copia o texto. Nada é enviado sozinho. Ver em admin.syngroup.online/operacao/cadencias
- **painel** — Corrigido: o modelo "Primeiro e-mail" mostrava "\n" no lugar das quebras de linha.
- **painel** — **Operação, etapa 5 de 12:** nova aba **Agenda**, com vista de dia, semana ou mês. Para criar uma tarefa, arraste com o mouse no horário (no celular, toque no horário) e preencha título, tipo e lead. Para remarcar, arraste o bloco para outro horário ou dia. Clicando no bloco dá para marcar como feito, remarcar ou excluir. Ver em admin.syngroup.online/operacao/agenda
- **painel** — **Operação, etapa 4 de 12:** três abas novas na Operação. **Hoje** mostra o que fazer agora (atrasados em vermelho) com botões de um clique (WhatsApp, Adiar 1 dia, Feito) e a meta de contatos do dia. **Follow-ups** junta os leads por data do próximo contato. **Prospecção** importa leads de uma planilha (.csv) sem repetir quem já existe. Nas duas últimas dá para marcar vários e adiar ou trocar o responsável de uma vez. Ver em admin.syngroup.online/operacao/hoje
- **painel** — A animação de boas-vindas foi refeita, maior e mais bonita: fundo com manchas de cor em movimento e partículas subindo, a sua foto **grande** entrando com um "pop" e um anel de brilho girando, a foto indo para o lado e a frase aparecendo **letra por letra** (cada letra sobe e entra em foco). No fim, tudo se afasta e o Início aparece.
- **painel** — Corrigido: ao sair e entrar com outra conta no mesmo navegador, a conta anterior continuava aparecendo como se estivesse junto (borda, seta e "está aqui com você"). Agora a seta e a borda só aparecem para quem está online de verdade e somem na hora do logout.
- **painel** — **Operação, etapa 3 de 12:**
  - Clicar num lead abre a **ficha ao lado**, sem sair do quadro, com WhatsApp, Ligar e E-mail, o próximo passo e a linha do tempo.
  - Novo **Registrar contato**: o que foi feito (ligação, WhatsApp, e-mail, DM, reunião, anotação), o resultado e o próximo passo. O próximo passo é obrigatório: lead ativo nunca fica sem ele.
  - Regras automáticas: o primeiro contato move para "Primeiro contato feito"; "respondeu" move para "Respondeu"; "agendou" move para "Reunião marcada" e cria a reunião. O próximo passo vira tarefa na agenda.
  - **Atalhos:** N para novo lead, / para buscar, R para registrar contato e Esc para fechar a ficha.
- **painel** — Novo **ícone da SYN** na aba do navegador e no atalho do celular, recortado do logo para ficar legível pequeno. Ele também aparece na tela de entrar.
- **painel** — A faixa de clima do Início ficou em **tons escuros** em todos os tempos (sol âmbar, nublado grafite, chuva cinza-escuro, noite azul-marinho), com o texto claro e bem contrastado. O relógio e o clima viraram quadros de "vidro" escuro, sem branco.
- **painel** — **Animação de boas-vindas** depois do login (cerca de 3,5 segundos): a sua foto aparece no meio, vai para o lado, a frase é digitada letra por letra e então aparece o Início.
  - A frase muda conforme o tempo que você ficou fora: primeira vez, minutos, horas, outro dia, dias, semanas ou mais de um mês.
  - Tem também frases para quem entra de madrugada ou bem cedo. São mais de 20 jeitos de falar.
  - Quem pediu "menos movimento" no sistema vê só a frase.
- **painel** — **Clima no Início**: no canto direito da faixa de boas-vindas aparecem a temperatura em °C, como está o tempo (céu limpo, nublado, chuva…) e a cidade.
  - Clicando, dá para usar a sua localização ou buscar qualquer cidade. A cidade escolhida fica guardada no navegador; o padrão é Sorocaba.
  - O fundo da faixa muda com o clima: brilho de sol de dia, céu estrelado à noite, cinza com nuvens quando está nublado, gotas caindo na chuva (mais fortes na chuva forte) e relâmpago na tempestade.
  - Sem dado de clima, o degradê muda com a hora: madrugada, manhã, tarde, pôr do sol e noite.
  - O emoji da saudação segue o céu (☀️ 🌙 ☁️ 🌧️ ⛈️).
  - O clima vem do Open-Meteo, um serviço gratuito e sem chave, consultado pelo próprio navegador.
- **painel** — **Lançamentos:**
  - O que repete todo mês ganha o selo 🔁 "todo mês", e o novo filtro "Todo mês" mostra só esses.
  - Agora dá para **editar** um lançamento já feito: valor, descrição, data, "repete todo mês" e as datas. As mensalidades automáticas continuam sendo marcadas em Por cliente.
  - Novos campos opcionais **Comprado/alugado em**, **Expira em** e **Dia do vencimento**. Na lista aparecem "vence dia 10" e "expira 05/01/2027", e o que já expirou fica em vermelho.
- **banco** — Migration 0026: datas do serviço nos lançamentos (começo, expiração e dia do vencimento).
- **painel** — **Equipe ao vivo** mais completo:
  - Tudo que leva para onde o sócio está ganha a borda na cor dele: o cartão do cliente que ele abriu, a aba exata em que ele está e o item do menu.
  - No canto de baixo aparece "Breno está em Clientes › Clínica Sorriso › Base de dados". Clicar leva até lá. Funciona também no celular.
  - O que ele digita num campo aparece no mesmo campo de quem está na mesma tela, com a borda dele. Senhas e chaves nunca são enviadas.
- **painel** — Início no celular: a foto e o relógio ficam em cima e a saudação inteira embaixo, sem quebrar palavra por palavra. O nome e o emoji (sol, lua) nunca se separam; nome comprido diminui a letra.

- **painel** — **Operação, etapa 2 de 11:**
  - Novas abas no topo. Por enquanto só o **Pipeline** funciona; as outras aparecem apagadas até ficarem prontas.
  - Os números do topo agora incluem atrasados e sem próximo passo.
  - Novos filtros: responsável, origem e temperatura.
  - No quadro, as colunas têm largura fixa e rolam para o lado, com o total em R$/mês no topo de cada uma. Cada cartão mostra a temperatura (bolinha) e o aviso "Sem contato" ou "Atrasado".
  - Nova **vista em tabela**, com próximo passo e há quantos dias está sem contato.
  - O menu **Operação** ganhou um número vermelho com quantos leads estão atrasados.

## 24/11/2026

- **painel** — No Início, o relógio virou um quadro próprio no canto direito da faixa de boas-vindas: hora grande, segundos pequenos e "Brasília" embaixo. A letra dentro do círculo da foto também ficou maior.
- **painel** — **Equipe ao vivo**: quando vocês dois estão no painel, um vê o outro em tempo real.
  - O item do menu onde o sócio está ganha uma borda na cor dele, com a foto ou a inicial.
  - Na mesma tela, aparece a setinha do mouse dele com o nome, andando junto com ele.
  - Cada um escolhe a própria cor em Configurações → Perfil. O padrão é azul para o dono e verde para o sócio.
- **painel** — A saudação do Início segue o horário de Brasília: de 0h às 11h59 é "Bom dia", de 12h às 18h59 "Boa tarde" e das 19h em diante "Boa noite". Ela troca sozinha, sem recarregar. Ao lado da data aparece o relógio ao vivo.
- **painel** — Nova tela **Servidor → Capacidade e custos**, que se atualiza sozinha a cada 10 segundos:
  - O plano de agora (KVM 1), a memória usada e quantos clientes ainda cabem com folga.
  - Em quantos meses o servidor enche, no ritmo de clientes novos dos últimos 90 dias.
  - Quantos clientes cabem em cada plano da Hostinger (KVM 1, 2, 4 e 8).
  - Quanto o servidor custa por cliente.
  - Quanto cada cliente pesa agora: mensagens e respostas da IA na última hora, sua parte do trabalho, memória e processador. Esse peso é estimado, porque o servidor não mede cliente por cliente.
- **painel** — No tema claro, o menu lateral (seu nome, Início, Clientes, Servidor…) ficou claro também, num lilás diferente do fundo e dos cartões, com texto escuro. Quem usa cores personalizadas em Configurações → Aparência ganha um tom clarinho da própria cor no menu.
- **painel** — As ações novas aparecem com nome em português na Auditoria (ex.: "Desligou TODAS as IAs", "Adicionou à base de dados", "Criou grupo do WhatsApp").
- **painel** — **Dashboard → Visão geral** ficou completo:
  - Novo cartão **IA**: quanto a IA custou no período.
  - O lucro aparece em verde e o prejuízo em vermelho.
  - Novo quadro **Previsão: mês e ano**: receita prevista (mensalidades), custos fixos, IA prevista e lucro previsto, por mês e por ano.
  - No fim, a lista **Entradas e saídas do período**, item a item, como na aba Lançamentos: entrada em verde, saída em vermelho, e a IA como uma linha por dia.
- **painel** — Em **Lançamentos**, nova opção **"Repete todo mês"**, para marcar os custos fixos (servidor, assinaturas). Eles entram na previsão mensal.
- **painel** — **Dashboard → Por cliente**: novas colunas IA hoje, IA no mês, IA no ano e Lucro no mês (mensalidade menos a IA do mês). Lucro em verde, prejuízo em vermelho.
- **painel** — O gráfico e os cartões de mensagens do Dashboard voltaram a contar, agora direto das conversas (antes dependiam do n8n).
- **banco** — Migration 0025: marca "repete todo mês" nos lançamentos.
- **painel** — Em Clientes, depois de usar **Desligar todas as IAs**, aparece o botão **Ligar de novo as N desligadas**. Ele religa só as IAs que o botão desligou; as que já estavam desligadas antes continuam desligadas. Pede as mesmas 4 letras para confirmar.
- **painel** — Agora dá para publicar o prompt **vazio**: a IA responde "crua", sem instruções do cliente. O prompt também deixou de ser obrigatório para ligar o modo IA.
- **painel** — O prompt publicado tem uma borda só, a verde. Ao clicar para escrever, essa mesma borda fica mais forte, em vez de aparecer outra por cima.
- **painel** — Nova aba **Número da SYN** no Controle. Mostra o WhatsApp da SYN conectado (hoje o 15 99189-6694), com o botão **Trocar número**: o painel desconecta o atual e mostra um QR Code para escanear com o celular novo. Se ainda não houver número, é ali que se cadastra pelo QR Code.
- **painel** — Nova aba **Grupos** no Controle:
  - **Criar grupo**: o painel cria o grupo no WhatsApp pelo número da SYN ou pelo número de um cliente, e ele já fica ligado ao painel.
  - **Ligar um grupo que já existe**: o painel mostra os grupos de um número para você escolher.
  - Cada grupo tem uma **função**. A função "Alertas de atendimento humano", com o cliente escolhido, recebe o aviso quando alguém da empresa assume a conversa. As funções "Avisos da SYN", "Relatórios" e "Outro" ficam prontas para os fluxos do n8n que vêm depois.
- **painel** — Tema claro revisado: cartões brancos sobre um fundo lavanda claro, bordas e textos com mais contraste (antes era tudo cinza). A letra da foto no Início ficou do tamanho certo.
- **painel** — A aba **Números** de cada cliente voltou a atualizar sozinha. Ela agora conta direto das conversas do painel; antes dependia do n8n, que parou de receber as mensagens. Ganhou a opção **Hoje** e o gasto da IA em detalhe (tokens, quanto falta e quando acaba). O gasto da IA aparece em reais, e a sobra do mês fica em verde quando dá lucro e em vermelho quando dá prejuízo.
- **painel** — O **Controle** ganhou o botão **← Clientes** para voltar.
- **painel** — Em **Clientes**, dá para arrastar cada cliente pela alça ⋮⋮ para mudar a ordem, ou usar as setas do teclado. A ordem vale para todos e aparece ao vivo. Tem também a opção "Nome (A–Z)".
- **banco** — Migration 0024: posição de cada cliente na lista.
- **painel** — O **Início** ficou mais acolhedor: saudação grande com a sua foto e um resumo do dia. Ganhou também o cartão **IA neste mês**: quanto a IA de todos os clientes já gastou, quanto falta para o limite e a previsão.
- **painel** — Em Conversas, cada contato aparece com a foto de perfil do WhatsApp dele (quando tem e deixa visível). O painel busca a foto sozinho e atualiza uma vez por dia.
- **painel** — Em Conversas, cada resposta da IA mostra embaixo do nome quantos tokens gastou e quanto custou. O topo da conversa mostra o total daquela conversa, e o topo da aba mostra o total do cliente.
- **banco** — Migration 0023: foto de perfil dos contatos.
- **painel** — Nova aba **Agenda** em cada cliente: "A IA pode agendar?". Desmarcado (o padrão), a IA nunca marca, remarca nem confirma horário, mesmo se o prompt mandar, e avisa que alguém da equipe vai cuidar disso.
- **painel** — Nova aba **Base de dados** em cada cliente: dá para escrever ou anexar PDF, foto ou texto (cardápio, tabela de preços, catálogo, nomes da equipe). A IA lê o arquivo uma vez ao anexar, guarda o texto (que dá para corrigir) e usa para responder.
- **painel** — Nova aba **Comportamento da IA** em Configurações: categorias como tom de voz e humanização, cada uma com um texto seu. Vale para a IA de todos os clientes.
- **painel** — O prompt de cada cliente continua indo para a IA exatamente como foi escrito, sempre por último. O comportamento, a regra da agenda e a base de dados vão antes dele, em partes separadas. O teste da aba IA usa a mesma montagem.
- **banco** — Migration 0022: opção de agenda por cliente e a tabela da base de dados.
- **painel** — Quando alguém da empresa responde um contato pelo celular, a IA para na hora naquela conversa. Se a IA já tinha conversado com esse contato, o grupo de alertas do cliente recebe o nome do contato, a última mensagem e um código. Para a IA voltar, basta responder no grupo "IA" e o código (ex.: IA 4821) ou clicar em "Voltar ao atendimento com IA" na conversa. Sem isso, ela volta sozinha depois de 12 horas.
- **banco** — Migration 0021: pausa da IA em cada conversa (até quando e o código).
- **painel** — O gasto da IA na aba IA agora aparece ao vivo e com mais detalhes: valor em dólar e em reais, gasto de hoje, número de respostas, custo de cada resposta, tokens, previsão do mês e quanto falta para o limite, com em quantos dias ele acaba.
- **banco** — Migration 0020: tokens de cada resposta da IA e qual mensagem ela mandou.
- **painel** — Novo campo "Números que a IA responde" na aba IA. Com números ali, a IA responde só esses; os outros continuam aparecendo em Conversas, mas sem resposta. Vazio, ela responde todo mundo.
- **banco** — Migration 0019: lista de números que a IA responde, por cliente.
- **painel** — O painel agora desliga sozinho o fluxo antigo do n8n (WF 02) que mandava a mensagem fixa só para o número do Matheus. Isso só acontece depois que todas as conexões de WhatsApp passaram a mandar as mensagens direto para o painel. Dá para religar no n8n, se precisar.
- **painel** — Corrigido o prompt da aba IA que sumia depois de publicar (a IA continuava usando o publicado, mas a tela mostrava outro texto ou vazio). Acontecia com duas pessoas com a tela aberta: uma tela antiga salvava por cima. Agora cada tela só salva o que a própria pessoa digitou, rascunho vazio nunca é guardado, e o prompt que está no ar fica sempre visível num quadro verde quando há um rascunho diferente.
- **painel** — Ao clicar no prompt publicado, a borda verde fica mais forte em vez de aparecer outra borda por cima. A lista de versões publicadas agora rola por dentro.

## 23/11/2026

- **painel** — As mensagens do WhatsApp agora chegam direto no painel, sem passar pelo n8n. Com isso, qualquer número que mandar mensagem é respondido pela IA, e saiu a mensagem fixa "🤖 Olá… resposta automática de teste" que o n8n mandava junto com a IA.
- **painel** — Novo campo "Tempo para a IA responder" na aba IA: você escolhe quantos segundos a IA espera depois da última mensagem do contato (de 0 a 300). Se o contato mandar mais mensagens nesse tempo, ela responde tudo de uma vez.
- **painel** — A IA não lê mais as respostas automáticas antigas nas conversas, só o que ela mesma respondeu. Assim ela segue só o prompt e não imita a mensagem fixa.
- **banco** — Migration 0018: guarda o tempo para responder de cada cliente e apaga do histórico as respostas automáticas de teste e os "SIIIIIUUUUUU".
- **painel** — Desconectar o WhatsApp agora sempre deixa o painel desconectado, mesmo quando a Evolution dá erro. Antes, o aparelho saía do celular mas o painel continuava mostrando conectado. Se a Evolution travar, o painel reinicia a conexão dela, depois apaga, e se nada der ele desconecta só no painel e avisa para conferir o celular. Ao gerar um QR Code novo, tudo volta ao normal.
- **banco** — Migration 0017: guarda quando o painel desconectou o WhatsApp, para não voltar a mostrar conectado por causa de uma informação velha da Evolution.
- **painel** — Corrigido o WhatsApp que, ao desconectar, saía do celular mas continuava aparecendo como conectado no painel, com foto e o botão Desconectar. Acontecia ao desconectar logo depois de conectar: a Evolution respondia erro mesmo tendo desconectado. Agora o painel confere de novo, e se a Evolution travar ele apaga a conexão dela e volta para "Conectar WhatsApp". O botão Desconectar só aparece quando está tudo conectado.
- **painel** — Novo botão **Desligar todas as IAs** em Clientes, para emergência. Ele pergunta se você tem certeza e pede para digitar 4 letras que aparecem na hora. Desliga a IA de todos os clientes e do Controle; as mensagens continuam sendo gravadas.
- **painel** — A IA agora responde de verdade no WhatsApp. É só publicar o prompt e escolher o modo IA na aba IA do cliente: a próxima mensagem que chegar já é respondida pela IA, em poucos segundos. Ela espera a pessoa terminar de escrever, não responde quando um humano está atendendo e para sozinha se o limite de gasto acabar.
- **painel** — Saiu o modo Teste (aquela mensagem fixa). Agora são só dois modos: Desligado e IA. Quem estava no Teste ficou Desligado.
- **painel** — Na aba IA, tudo aparece ao vivo para quem estiver na tela: o prompt se salva sozinho enquanto alguém escreve, e a conversa de teste é a mesma para todos. Quando o que está escrito é o prompt publicado, a caixa ganha uma borda verde.
- **banco** — Migration 0016: registro de cada resposta da IA no WhatsApp (para nunca responder duas vezes) e o gasto exato da IA. Clientes no modo Teste passam para Desligado.

- **painel** — Corrigido o desconectar do WhatsApp que tirava a conexão do painel mas deixava o aparelho "Evolution API" no celular. Agora o painel confere a resposta da Evolution e, se a sessão dela tinha caído, reabre e desconecta de novo. Se mesmo assim não der, ele avisa e explica como tirar pelo celular.
- **painel** — O simulador da aba IA agora funciona direto com a IA (Claude), sem esperar nada no n8n. Basta ter a chave da Anthropic em Configurações e o modelo escolhido. Ele mostra quanto cada resposta custaria.
- **painel** — O modelo da IA agora é escolhido numa tabela (Haiku, Sonnet ou Opus), com o preço e quanto custam mil respostas, em vez de digitar o nome. O limite de gasto passou a ser em dólar e o campo fica vazio quando não há limite.
- **painel** — A IA não usa mais o 🤖: a mensagem de teste vai exatamente como foi escrita. A aba IA separa bem os modos: Teste responde só a mensagem fixa, e IA responde seguindo o prompt, que vai para a IA exatamente como está escrito.
- **banco** — Migration 0015: tira o 🤖 das mensagens de teste e guarda a cotação do dólar para o financeiro.
- **painel** — Corrigido o QR Code do WhatsApp que não escaneava. Agora dá para conectar pelo QR ou por um código de 8 letras, e o QR aberto é o mesmo para todo mundo que estiver na tela: se um sócio gerar, o outro vê na hora quem gerou e quanto tempo falta.
- **painel** — Desconectar o WhatsApp agora desconecta de verdade e na hora: o aparelho sai do celular da empresa, a foto e o número somem do painel, e se a Evolution não desconectar o painel avisa.
- **painel** — A Operação começou a virar a central de prospecção. Por enquanto mudou só por dentro: o funil tem as etapas novas (Lead frio, Primeiro contato feito, Respondeu, Conversando, Reunião marcada, Proposta enviada, Negociação, Fechado e Perdido) e os contatos que já existiam foram para a etapa equivalente. As telas novas chegam nas próximas etapas.
- **banco** — Migration 0014: dados de prospecção do lead e as tabelas de interações, tarefas, cadências e modelos de mensagem. Dá para desfazer.

## 20/11/2026

- **painel** — O que antes se chamava Clínicas agora se chama Clientes em todo o painel: no menu, nos títulos e nas mensagens. Os dados do negócio aparecem como da empresa, por exemplo "Nome da empresa" e "WhatsApp da empresa". Quem manda mensagem no WhatsApp aparece como contato.

## 19/11/2026

- **painel** — Nova aba Nichos e categorias em Configurações. Ali dá para adicionar, renomear, mudar a ordem e remover as áreas das clínicas e os tipos de entrada e saída dos lançamentos. Só dá para remover o que não estiver em uso.
- **banco** — Migration 0013: tabela das áreas e categorias, já com as que existiam.
- **painel** — Para criar uma clínica agora é preciso informar o WhatsApp dela. Antes de criar, o painel confere na Evolution se o número existe no WhatsApp e se não é de outra clínica.
- **painel** — Ao conectar o WhatsApp, além do QR Code aparece um código de 8 letras para digitar no celular, para quando não der para usar a câmera. Se conectarem um celular com outro número, o painel avisa.
- **banco** — Migration 0012: número que cada clínica deve conectar.
- **painel** — As confirmações (ligar a IA, trocar de modo, excluir, publicar o prompt) não abrem mais aquela janela do navegador. A pergunta aparece ali mesmo, embaixo do botão, com Sim e Cancelar.
- **painel** — Ao criar uma clínica, a Visão geral já abre mostrando cada passo da montagem ao vivo: painel, WhatsApp na Evolution e n8n, cada um com ✅ ou ❌. O quadro continua lá depois que tudo fica pronto.
- **n8n** — O grupo do Telegram não recebe mais uma cópia de cada mensagem do WhatsApp. Agora só chegam alertas: pedido de humano, lead novo, erro e o resumo do dia.
- **painel** — Na aba IA de cada clínica tem agora um simulador. O prompt fica à esquerda e uma conversa de teste à direita, para ver o que a IA responderia antes de publicar. Nada vai para o WhatsApp. Ainda falta ligar o fluxo de simulação no n8n.
- **painel** — O prompt agora tem rascunho e versão publicada. Só a publicada vale no WhatsApp, e cada publicação fica guardada para voltar atrás se precisar.
- **banco** — Migration 0011: rascunho do prompt e histórico de versões.
- **painel** — Se duas pessoas mexerem na mesma configuração de uma clínica ao mesmo tempo, o painel não apaga o que a outra salvou. Ele avisa quem mudou e a que horas, e pede para recarregar a página.
- **painel** — Cada clínica ganhou a aba Histórico, com o que foi mudado nela, por quem e quando.
- **painel** — Agora dá para criar um acesso só de leitura, que vê tudo mas não muda nada. O dono escolhe isso em Configurações, Acessos.
- **painel** — A parte do QR Code do WhatsApp foi separada para ser usada depois no painel das próprias clínicas.
- **banco** — Migration 0010: tipo de acesso (total ou só leitura).
- **painel** — Nova aba Por clínica no Dashboard: quanto cada clínica paga, desde quando, o próximo vencimento, se está em dia ou atrasada, o total já pago, o custo de IA e quanto sobrou. Dá para marcar cada mês como pago. As mensalidades antigas começam como não pagas, então marque as que já foram pagas.
- **banco** — Migration 0009: dia do vencimento de cada clínica e a data em que cada mensalidade foi paga.
- **painel** — A Auditoria mostra só os 100 registros mais recentes. O resto fica na aba Arquivo, que dá para filtrar por semana, mês, dia, período e por quem fez. Nada é apagado.
- **painel** — A tela Início ficou mais simples: três números grandes do dia (mensagens de clientes, pedidos de humano ainda sem resposta e clínicas ativas) e a lista do que precisa de você. Os números agora contam direto das conversas, e as mensagens do grupo de teste aparecem à parte.
- **painel** — A tela de cada clínica ficou mais limpa. A Visão geral mostra só nome, área, responsável, mensalidade e situação, e o topo virou uma linha só, sem foto. Excluir a clínica agora fica numa aba própria, a última.
- **painel** — O Controle abre direto nas conversas, sem título, e ocupa a tela inteira como o WhatsApp Web: a página não rola, só a lista de contatos e o chat, cada um por conta própria. As cores ficaram mais leves, inclusive o cartão do Controle na lista de Clínicas.
- **painel** — O botão de ligar e desligar a IA nas Conversas agora tem cara de botão, com uma chavinha verde quando está ligada e o texto "clique para ligar" ou "clique para desligar". Vale para a clínica e para o Controle.
- **painel** — Corrigido o erro "O n8n não listou as pastas" ao montar uma clínica. Quem travou nesse passo pode clicar em "Tentar de novo" na clínica.
- **painel** — Ao cadastrar uma clínica, o painel já cria sozinho o WhatsApp dela e o fluxo dela no n8n. Depois é só escanear o QR Code. Cada passo aparece na tela com ✅ ou ❌ e tem o botão "Tentar de novo".
- **painel** — Excluir uma clínica agora manda para uma lixeira, que fica no Controle. O atendimento para na hora e o WhatsApp e o fluxo dela são apagados. Dá para restaurar por 30 dias, com QR Code novo, e depois disso ela some de vez.
- **painel** — Trocar o nome de uma clínica também troca o nome da pasta e do fluxo dela no n8n. O WhatsApp do Controle (o número do Matheus) nunca é apagado nem mexido por uma clínica.

- **painel** — Agora dá para escolher como cada clínica responde no WhatsApp: desligado (ninguém responde), teste (responde sempre a mesma mensagem, sem gastar nada) ou IA. Fica na aba IA da clínica.
- **painel** — No modo teste, dá para dizer quais números podem receber resposta: o resto é ignorado e nem fica guardado. Serve para testar no WhatsApp de alguém da família sem expor as conversas dessa pessoa.
- **painel** — O cartão de cada clínica e a aba Conversas mostram em que modo ela está.
- **painel** — Na aba WhatsApp apareceu o botão Reconectar, que já mostra um QR Code novo, e a situação da conexão se atualiza sozinha depois de escanear.
- **painel** — As mensagens nas Conversas aparecem com negrito, itálico e riscado igual no WhatsApp, e as que ficaram sem resposta ganham uma marquinha.
- **painel** — A tela do Controle abre mais limpa, igual às outras.
- **deploy** — As mensagens de atualização aqui no grupo agora terminam com o link para abrir o painel.

- **painel** — Nova área **Controle** (interna, só sócios), fixa no topo da lista de Clínicas, com as
  conversas do grupo "SYN | Teste IA".
- **painel** — Aba **Conversas** renovada: contatos e histórico, mostrando o que foi do cliente, da IA
  ou de um humano, atualizando sozinha a cada 5 segundos.
- **painel** — Botão de **IA ligada/desligada** para a clínica inteira e para cada contato; quem mudou
  fica na Auditoria.
- **n8n** — Contrato com o banco pronto e testado: o n8n já pode gravar as conversas sem duplicar
  mensagens. Falta criar o usuário do n8n no banco e ligar o WF 02.

- **painel** — Preparado o terreno para o painel montar sozinho o WhatsApp e o n8n de cada clínica:
  o banco ganhou as tabelas do Controle e um quadro que mostra cada etapa com ✅, ⏳ ou ❌. Por
  enquanto nada novo é criado lá fora; isso começa na próxima fase.
- **painel** — Botão "Criar ficha no CRM" virou "Criar ficha na Operação".

## 18/11/2026

- **painel** — O botão Conferir do n8n (Configurações → APIs) agora também diz se dá para criar pastas
  no n8n pelo painel. É a primeira verificação do plano do Controle; não cria nada no n8n.
- **docs** — Plano da nova direção: o painel vira o centro de tudo e cria sozinho o WhatsApp e os
  fluxos do n8n de cada clínica, com uma área Controle só da SYN. Ainda é só plano, aguardando o
  ok ([specs/2026-11-18-controle-e-orquestracao.md](specs/2026-11-18-controle-e-orquestracao.md)).
- **painel** — **Nova tela Início: é a primeira coisa que aparece depois do login.** Mostra os números
  do dia, o que precisa de vocês agora (com botão que leva direto para resolver), a saúde do
  sistema, atalhos, as últimas atividades e quanto falta para cada clínica ficar pronta. Atualiza
  sozinha a cada 30 segundos.
- **deploy** — **Novidade: a cada atualização do painel, chega um resumo aqui no grupo.** O GitHub
  avisa o n8n (WF 08) só quando os testes passam e a versão nova é publicada. Se o aviso falhar,
  a atualização continua normal.
- **painel** — **CRM virou Operação** e agora é de **arrastar**: pegue o cartão e solte na etapa
  (mouse, celular segurando o cartão, ou teclado). Links antigos `/crm` continuam funcionando.
- **painel** — **Campos de dinheiro** (mensalidade da clínica, da Operação e lançamentos): começam
  vazios, aceitam só números e formatam sozinhos ao sair do campo (500 → 500,00). Corrigido:
  digitar `500.00` com ponto virava 50.000.
- **painel** — Corrigido: em certos momentos o painel mandava o navegador para
  `http://localhost:3000/entrar` (abria "localhost" em outra janela). Agora usa o endereço
  certo (`admin.syngroup.online`).
- **painel** — WhatsApp: "Aguardando QR Code" virou **"Não conectado"** (a Evolution continuava
  dizendo "conectando" mesmo sem ninguém escaneando).
- **painel** — Lista de clínicas: os sinais (WhatsApp, Telegram, IA) descem para baixo do nome
  quando a tela fica estreita, sem cortar o nome.
- **painel** — **Tudo ao vivo, sem F5.** Quando alguém muda algo, todos os logados (inclusive quem
  fez) veem um aviso no canto da tela: verde = adicionou, vermelho = excluiu, amarelo = alterou,
  com barrinha de 6 s. As telas se atualizam sozinhas; "quem está online" muda na hora; status do
  WhatsApp e verificação das chaves aparecem para todos. Versão nova do painel: aviso e a tela
  recarrega sozinha uma vez. Anotação no CRM passou a entrar na Auditoria. Funciona por uma
  "linha aberta" (`/api/ao-vivo`), sem tabela nova no banco.
- **painel/deploy** — `criar-admin.mjs` e `redefinir-senha.mjs` agora mostram o **erro real do
  Postgres** (código, detalhe e o que fazer) em vez de só "Failed query", e **não imprimem mais
  os valores** enviados ao banco (antes apareciam o resumo da senha e o segredo cifrado). Novo
  `conferir-banco.mjs` no Console: roda as migrations que faltarem e lista migrations, tabelas e
  acessos. Registrado que o Easypanel precisou de `PORT=3000` no Environment.
- **docs** — `docs/SYN-CONTEXTO.md` vira a fonte única da verdade. Documentação completa do
  painel em `docs/painel-admin/` (estrutura, telas, rotas, segurança, integrações, banco,
  deploy, operação) e este registro de mudanças. O CLAUDE.md manda ler o SYN-CONTEXTO no começo
  de toda sessão.
- **deploy** — Actions corrigido: gera os tipos das rotas antes da checagem (erro `PageProps`);
  pasta `public` agora vai para o git (erro `/app/public: not found`); todas as ações do GitHub
  atualizadas para versões com Node 24.
- **painel** — Configurações → APIs: botão **Pegar a chave** em cada chave, com passo a passo.
- **painel** — Servidor: **uso do servidor ao vivo** vindo do Easypanel (núcleos, processador,
  memória, disco, tempo ligado e cada serviço). Serviço novo aparece com selo "novo", parado
  com "parado", apagado some. Link de cada serviço para o Easypanel.
- **painel** — Rolagem corrigida (conteúdo rola por conta própria; fim da rolagem dupla).
- **painel** — Chave do Easypanel em Configurações → APIs, com verificação. Card do Painel
  sem botão "Abrir" (você já está nele).
- **painel** — **Dono** (`syndigital.br@gmail.com`) com acesso total; só ele cria, troca a
  senha e remove acessos (e-mail digitado por extenso). A senha do dono só muda pelo servidor.
- **painel** — Configurações → Aparência: cores do painel (paletas prontas ou cor por cor).
- **painel** — Cada chave de API mostra se é válida (✓ / ✗ / ?).
- **painel** — QR Code do WhatsApp sob demanda, válido por 1 minuto.
- **painel** — Foto do WhatsApp na clínica; busca e filtros na lista de clínicas.
- **painel** — Apagar clínica (com o nome digitado); CRM ligado às clínicas; celular.
- **painel** — CRM (etapas e anotações), "quem está online", APIs nas Configurações.
- **painel** — Login só com e-mail e senha (sem Google e sem código de 2 etapas); tema escuro
  padrão; Dashboard com filtros de período e tipos de gráfico.
- **painel** — Dashboard financeiro e lançamentos; visual SYN Central (cores da marca).
- **painel** — Primeira versão: clínicas com abas WhatsApp, Telegram, IA, Regras, Conversas e
  Números; telas Servidor e Auditoria; Dockerfile e GitHub Actions.
- **banco** — Migrations 0000 a 0005 (ver [banco.md](painel-admin/banco.md)).

## 17/11/2026

- **planejamento** — Planejamento atualizado e especificação do painel admin.
- **painel** — Base do projeto (Next.js, testes, configuração, criptografia e senhas).

## 11/11/2026

- **projeto** — Estrutura inicial: pastas por área, CLAUDE.md, documentos de cada área.
