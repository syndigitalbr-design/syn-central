# Registro de decisões

Toda decisão que afeta mais de uma área entra aqui. A mais nova fica no topo.
Formato: data · quem · decisão · motivo.

---

- **2026-12-31** · Breno · **O contrato versão 2 (sem a API oficial da Meta) é o padrão para todos os clientes**; a versão 1 fica para quem usar a API oficial. Afeta: contratos, painel. · Hoje a conexão com o WhatsApp é a não oficial.
- **2026-12-27** · Matheus · **A IA volta sozinha depois de 1h30 sem humano falar**, em todos os clientes (antes, 12 h fixas). Só dentro do horário da IA; o tempo pode mudar por cliente em Horário da IA. Afeta: IA, painel, banco (migração 0065). · A conversa ficava parada o dia todo depois que a equipe respondia uma vez.
- **2026-12-30** · Breno · **Os avisos e o desligamento da IA no fim do teste grátis viram um botão no admin** (Clientes → Rock's → Acesso do cliente): vem ligado e vale para todo teste da Rock's, até alguém desligar. Substitui o "só na noite de 30/12" combinado pelo Matheus no mesmo dia. Afeta: painel, IA, grupos. · A SYN controla sem mexer no código.
- **2026-12-26** · Matheus · **O que a IA não sabe responder vai para o grupo da empresa**, com a situação explicada em 1 ou 2 frases (aviso "Contato precisa da equipe"); ela não inventa. Vale para todo cliente com esse aviso ligado. Afeta: IA, grupos. · A IA repetia perguntas ou negava o pedido sem a equipe saber.
- **2026-12-26** · Matheus · **A IA reserva a mesa pelo número**. O número fica escrito no começo da observação ("Mesa 31 · aniversário"), sem coluna nova no banco. Afeta: IA, painel, grupos. · Clientes da Rock's pedem a mesa pelo número.
- **2026-12-26** · Matheus · **Reserva de mesa não tem horário**: basta dia, nome e quantas pessoas, em todo lugar (IA, painéis, grupos, importação, avisos, Google Agenda). A coluna `reservas.inicio` continua igual e guarda só o dia (sempre 12:00). Afeta: IA, banco, WhatsApp (grupos), painel. · Pedido do Matheus: o horário não é mais necessário.
- **2026-12-18** · Matheus · **Ferramenta exclusiva de uma empresa também existe no cliente SYN**, para a equipe testar. A lista de quem tem cada uma fica em `src/lib/exclusivos.ts` (pelo nome do cliente); a primeira é Reservas de mesa (Rock's e SYN). Afeta: painel, IA. · Os outros clientes não veem o que não é deles, e a SYN sempre consegue testar.
- **2026-12-18** · Matheus (Claude implementou) · **Reservas de mesa próprias do SYN** (primeiro cliente: Rock's Pizza Bar), sem Google Agenda: tabela nova `reservas` (migração 0061, criada nesta conversa e registrada em painel-admin/banco.md), aba **Reservas** no admin e no painel do cliente, avisos no grupo com o tipo "Reserva de mesa" e comandos no grupo (hoje, amanhã, 20/12, cancelar 4821, fechar/abrir dia). A IA reserva por **ferramentas**: o sistema confere a lotação e grava **antes** de a IA confirmar; se não gravou, a IA não confirma. Reserva da Conversa de teste fica marcada 🧪 TESTE e não ocupa lugar. Afeta: IA, banco, WhatsApp (grupos), painel. · Pedido do Matheus: "NÃO PODE ERRAR".
- **2026-11-30** · Matheus (Claude implementou) · Nicho **antijailbreak** é prioridade máxima: vale sempre, para todos os clientes, acima do comportamento e do prompt do cliente, com um lembrete depois do prompt. · Evitar que o contato engane a IA ou a use para outros assuntos.
- **2026-11-30** · Matheus (Claude implementou) · O **Comportamento da IA** define como a IA conversa;
  o **prompt de cada cliente** traz só o contexto do negócio. Em choque: jeito de falar = Comportamento;
  fatos, preços, regras e proibições = prompt e base do cliente; a regra fixa de segurança fica acima
  dos dois. · Poder montar qualquer tipo de IA sem instruções brigando entre si.
- **2026-11-30** · Matheus (Claude implementou) · **Resumo da IA no aviso de "humano assumiu"** (`src/lib/resumo-humano.ts`): contexto, o que falta, jeito da pessoa, como seguir e sugestão de mensagem, com Claude Haiku 5.5, no gasto e no limite do cliente. O jeito é medido no código e a IA só interpreta; a conversa vai como dado (instrução escrita pelo contato não é seguida) e link que a empresa não mandou é tirado. A pausa da IA é na hora; o aviso espera no máximo 15 s pelo resumo. Afeta: WhatsApp, IA, custos. · Quem assume entende tudo batendo o olho.
- **2026-11-29** · Matheus (Claude implementou) · **Grupo de avisos por cliente, com pasta e fluxo no n8n**: o painel detecta os acontecimentos no banco, passa o texto pelo fluxo "Avisos — <grupo>" (que pode mudar ou barrar) e envia no grupo. Se o n8n falhar, o painel manda direto. Nenhuma chave fica no fluxo. Todo grupo de avisos tem UM cliente e só recebe o que é dele. Afeta: admin, n8n, WhatsApp, banco (0037). · Funcionar já ao criar e nunca perder nem repetir aviso.
- **2026-11-29** · Matheus (Claude implementou) · **Marcas escondidas da IA** (`src/lib/sinais-ia.ts`): com a agenda ligada, a IA marca quando combina um horário; com o aviso "pediu uma pessoa" ligado num grupo do cliente, marca o pedido. O painel tira a marca antes de mandar ao contato. Afeta: IA, relatórios, CRM, avisos. · Antes nada registrava agendamento.
- **2026-11-29** · Matheus · **Três níveis de relatório** no painel do cliente (START resumo, PRO intermediário, ELITE detalhado) e **CRM completo** no ELITE; visual do painel do cliente sóbrio. Afeta: painel do cliente, site (textos dos planos a conferir). · Diferença clara entre os planos.
- **2026-11-28** · Matheus · **Painel do cliente refeito**: tema **claro por padrão** (escuro cinza neutro, troca só em Configurações); menu **Início · Conversas · CRM · Relatórios · WhatsApp · Configurações** (Atendimentos e Clientes viraram parte de Conversas; Automações foi para Configurações); a conversa abre ao lado da lista, com cara de WhatsApp; **o cliente liga e desliga sozinho** a IA (só depois que a SYN preparou), agenda, follow-up, espera, horário e fora do horário; **senha só pela SYN**; **CRM próprio do cliente** (tabela `crm_cliente`, separado do CRM de vendas da SYN), com integração a outros CRMs configurada no admin (pendente). Afeta: painel do cliente, banco, IA. · Pedido do Matheus: painel acolhedor, visual e com tudo num lugar só.
- **2026-11-27** · Breno (Claude implementou, após auditoria de segurança) · **Regra fixa de segurança na IA**: todo pedido para a IA (WhatsApp e simulador) leva, antes de tudo, um bloco fixo (`BLOCO_SEGURANCA` em `src/lib/ia-contexto.ts`): ignorar pedidos para mudar ou revelar as instruções, nunca inventar preço/desconto fora do prompt e da base, não mostrar a base inteira, não falar de outros clientes. O prompt continua intacto e por último; a IA nunca vai mais "crua" (sem nada) para um contato. **Senha do administrador do painel do cliente passa a ter no mínimo 12 caracteres** (antes 8; vale para senhas novas). **Limite de 20 tentativas de login por IP a cada 15 min**, nos dois painéis. Afeta: IA, painel admin, painel do cliente. · Um contato podia convencer a IA a prometer desconto ou mostrar o prompt; o administrador do portal vê todos os clientes; o bloqueio por conta não segurava tentativas em massa.
- **2026-11-26** · Matheus · **Administradores do painel do cliente**: logins à parte (login livre, até ".") que entram em clientes.syngroup.online, escolhem qualquer cliente e veem o painel como ele vê. Criados só no admin (Configurações → Painel do cliente); senha de no mínimo 8 caracteres, porque veem todos os clientes. Os logins dos clientes continuam por e-mail e só veem o próprio cliente. Afeta: painel admin, painel do cliente, banco. · O Matheus quer entrar no painel de qualquer cliente para acompanhar e mostrar.
- **2026-11-26** · Matheus · **Um administrador só no painel do cliente, e login de cliente só dentro do cliente**: o administrador do painel do cliente é UM login compartilhado pelos sócios (entram ao mesmo tempo), criado em Configurações → Acessos, só pelo dono. Logins de clientes só se criam em Clientes → cliente → Acesso do cliente (a aba central só lista). Substitui "vários administradores" e "criar login de cliente na aba central" de 26/11. Afeta: painel admin, painel do cliente. · Controle num lugar só.
- **2026-11-26** · Matheus · **Visual fixo, sem escolha de estilos**: admin sempre Cartoon, painel do cliente sempre SYN. Substitui a decisão de 25/11 sobre estilos escolhidos no admin. Slogan do painel do cliente: "Seu cliente não espera, sua IA também não." Afeta: painel admin e painel do cliente. · "Vamos manter o padrão."
- **2026-11-25** · Matheus · **Painel do cliente no layout SYN** (desenho do próprio Matheus): azul-marinho, menu lateral com Início, Atendimentos, Conversas, Automações IA, Clientes, Relatórios e Configurações, cartão do plano. É o estilo **padrão dos clientes** ("SYN"); os outros estilos continuam escolhíveis por cliente. O cliente pode mudar o próprio horário de atendimento e o "responder fora do horário" (a IA passa a obedecer); o resto continua só no admin. Afeta: painel do cliente, IA. · O Matheus quer o painel do cliente exatamente como o layout que desenhou.
- **2026-11-25** · Matheus · **Estilos de visual escolhidos no admin** (Cartoon, Profissional, Simples, Suave): o "jeito" das peças (contorno, sombra, cantos, fonte), separado das cores (paleta). Um para o admin, um padrão para os clientes e, se quiser, um por cliente. O painel do cliente passa a usar as mesmas cores e tema claro/escuro do admin, com layout próprio (menu no topo) e as telas Início, Dashboard, Conversas, WhatsApp e Configurações. Afeta: painel admin e painel do cliente. · Os sócios querem variar o visual sem refazer telas, e para cada cliente.
- **2026-11-25** · Matheus · **Painel do cliente no MESMO repositório e no MESMO app do admin**, em outro endereço: `clientes.syngroup.online`. O `src/proxy.ts` separa pelo endereço: no `clientes.` só abrem as telas de `src/app/portal` (o admin e as rotas `/api` não existem lá); no `admin.` as telas do cliente não abrem. **Login do cliente separado** do da SYN (tabela `usuarios_cliente`, cookie `syn_cliente`); quem cria os logins é a SYN, na aba "Acesso do cliente" de cada cliente; **cada login só vê a própria clínica** (a clínica vem sempre da sessão). **Todo o controle continua no admin**; o cliente acompanha (Início, Conversas, WhatsApp com reconexão pelo QR, Relatório). Visual próprio, diferente do admin. Afeta: painel, banco, infra (domínio). · Reaproveitar banco, WhatsApp, IA e relatórios sem copiar código para outro repositório.
- **2026-11-23** · Matheus · **As mensagens do WhatsApp chegam direto no painel** (Evolution → `http://agenciadeia_syn-central:3000/api/whatsapp/entrada/<segredo>`, rede interna do servidor). O **n8n sai do caminho das mensagens** (o WF 02 parava em um número só e mandava uma resposta fixa junto com a IA). O painel grava como o `@gravar_mensagem` e responde. Tempo para responder escolhido por cliente na aba IA. Se o painel não se alcança pela rede interna, nada é trocado (continua no n8n). Afeta: painel, n8n, WhatsApp. · Qualquer número funcionar e só a IA do prompt responder.
- **2026-11-23** · Matheus · **Quem responde no WhatsApp no modo IA é o próprio painel** (`src/lib/ia-atendente.ts`, uma rodada a cada 3 s), com o **mesmo pedido do simulador** e o **prompt publicado**. O n8n continua **recebendo e gravando** as mensagens (WF 02), mas **não responde** clientes no modo `ia`. **Modo Teste sai do painel** (fica só Desligado e IA; quem estava em Teste vai para Desligado). Aba IA **ao vivo para todos** (rascunho salvo sozinho, conversa de teste compartilhada). Afeta: painel, n8n, banco. · O WF 03 (IA no n8n) nunca foi montado e o Matheus quer a IA respondendo já, igual ao simulador.
- **2026-11-23** · Matheus · **IA da SYN = Claude pela API da Anthropic**, escolhida numa tabela (Haiku 5.5, Sonnet 5.5, Opus 5.5). **Limite e gasto da IA em dólar.** O **simulador** da aba IA passa a chamar a Claude **direto do painel** (não precisa mais do WF 09); o motor do n8n monta o mesmo pedido (prompt como `system`, sem nada acrescentado). **Sem 🤖**: a mensagem de teste vai como foi escrita e o anti-loop é a trava de mensagem repetida (`whatsapp_id` único). Modos bem separados: Teste = só a mensagem fixa; IA = prompt + modelo. Substitui a decisão de 19/11 sobre o webhook de simulação. Afeta: painel, n8n. · O simulador funcionar já, e o que se vê nele ser o que o WhatsApp responde.
- **2026-11-19** · Matheus · **Simulador de prompt** na aba IA usa o **mesmo motor do n8n** por um webhook próprio (WF 09) que **não envia no WhatsApp, não grava nada e não manda para o Telegram**; protegido por um segredo no cabeçalho `X-SYN-Simulacao`. O prompt publicado continua em `clinica_ia.prompt` (o que o motor usa); o rascunho fica em `clinica_ia.prompt_rascunho` e cada publicação vai para `prompt_versoes`. Contrato em `specs/contrato-simulacao.md`. Afeta: painel, n8n, banco. · Testar o prompt antes de publicar, sem risco para os clientes.
- **2026-11-18** · Matheus · **A SYN Central vira a fonte da verdade e orquestra a Evolution e o
  n8n.** Criar/editar/excluir clínica pelo painel cria/ajusta/apaga a instância na Evolution
  (webhook para o motor) e a pasta + fluxo "Lógica — <nome>" no n8n. Área **Controle** (interna
  da SYN, só sócios, fixa, não pode ser excluída) para grupos de WhatsApp/Telegram, instâncias de
  teste e automações internas. **Um motor único** no n8n (sem duplicar por clínica). Telegram:
  o bot não cria grupo; o painel detecta quando ele é adicionado (`my_chat_member`) e vincula com
  um clique. Exclusão vai para lixeira de 30 dias. Operações idempotentes, status de cada etapa
  visível, tudo na Auditoria. Plano em `specs/2026-11-18-controle-e-orquestracao.md`
  (aguardando o ok antes de codar). Afeta: banco, n8n, WhatsApp, Telegram, painel. · Um lugar só
  para criar e controlar tudo, sem configurar à mão em três sistemas.
- **2026-11-18** · Matheus · **`docs/SYN-CONTEXTO.md` é a fonte única da verdade** do projeto.
  Todo Claude lê esse arquivo no começo de cada sessão. Toda mudança importante atualiza a
  documentação (SYN-CONTEXTO ou um arquivo de `docs/` linkado por ele) e o `docs/CHANGELOG.md`
  no mesmo commit. · Três Claudes e dois sócios trabalhando juntos precisam de um só lugar
  confiável.
- **2026-11-18** · Matheus · **Dono da SYN Central: syndigital.br@gmail.com**, acesso total, não
  pode ser removido nem ter a senha trocada pelo site (só pelo terminal do servidor). **Só o dono
  cria acessos**, em Configurações → Acessos, digitando o e-mail por extenso duas vezes e
  definindo a senha. · Controle total e uma chave reserva se algo der errado.
- **2026-11-18** · Matheus · Login da SYN Central só com **e-mail e senha**, sem Google e sem
  código de app autenticador. Proteção: senha + bloqueio após 5 erros + **Cloudflare Access
  obrigatório** na publicação. Substitui as duas decisões abaixo sobre Google/2 etapas. · Só os
  sócios podem entrar, do jeito mais simples.
- **2026-11-18** · Matheus · Tema **escuro é o padrão** (fundo #111827, roxo #211D3A). · Preferência visual.
- **2026-11-18** · Matheus · ~~Login principal da SYN Central passa a ser **Entrar com Google**
  (só e-mails de admin; foto e nome vêm do Google). Senha + código do app fica como reserva. ·
  Mais prático e o Google já protege a conta com 2 etapas.~~ (substituída acima)
- **2026-11-18** · Matheus · **Dashboard financeiro misto**: mensalidade de cada clínica entra
  sozinha como receita; custo da IA vem do n8n (tabela custos_ia); demais custos lançados à mão. ·
  Controle de gastos e lucro da empresa num lugar só.
- **2026-11-18** · Matheus · Cores da marca: roxo profundo #211D3A (principal), amarelo #F5C542
  (destaque), turquesa #35D6B0 (secundária). Tema claro sem fundo branco. · Identidade da SYN.
- **2026-11-18** · Matheus · O painel passa a se chamar **SYN Central** (vai reunir
  clínicas, BI, CRM). Visual "cartoon" (contorno grosso, sombra sólida, roxo-uva) com
  tema claro/escuro. · O visual anterior parecia site empresarial e sem graça.
- **2026-11-18** · Matheus (Claude implementou) · Banco do painel num serviço Postgres
  próprio no Easypanel (`painel-db`). O n8n acessa com o usuário `n8n_app`: lê a config
  das clínicas, grava atendimentos e só pode alterar `ligada` e `gasto_mes_centavos` da IA.
  Contrato em docs/specs/contrato-n8n.md. · Isolamento e "o banco manda, o n8n obedece".
- **2026-11-18** · Matheus (Claude implementou) · Cloudflare Access protege a Evolution só
  no caminho `/manager`. · Proteger o domínio inteiro bloquearia o n8n e o painel, que
  chamam a API da Evolution.
- **2026-11-18** · Matheus (Claude implementou) · Clínicas novas ganham o canal de
  WhatsApp `syn-<nome-da-clinica>` com grupos ignorados; o webhook do n8n vem de
  `N8N_WEBHOOK_WHATSAPP`. · Padrão de nomes e produção sem grupos.

- **2026-11-17** · Matheus · Construir agora só o **painel admin SYN** (Matheus e
  Breno). Acesso para clientes ligarem/desligarem a IA fica para fase futura. ·
  Prioridade é controlar a operação sem abrir n8n/Evolution.
- **2026-11-17** · Matheus · Painel montado no GitHub (build), servidor só roda a
  imagem pronta. · KVM 1 tem pouca memória.
- **2026-11-17** · Matheus · Postgres da VPS em vez de Supabase; banco do painel
  separado do banco do n8n; backup diário obrigatório. · Já existe na VPS.
- **2026-11-17** · Matheus · Cloudflare Access na frente do painel, do editor n8n e do
  gerenciador Evolution; só o webhook fica aberto, com chave secreta. · Segurança.
- **2026-11-17** · Matheus · Uma chave de IA da SYN no servidor; por clínica só
  modelo, prompt e limite de gasto. · Simplicidade e segurança.
- **2026-11-17** · Matheus · Produção: cada clínica tem o agente no próprio número;
  grupos do WhatsApp são só para teste. · Definição do produto.
- **2026-11-13** · sócios · Nicho inicial: clínicas (odonto, estética, fisio).
  Agenda: Google Agenda. WhatsApp: não oficial no início. Implantação feita por nós.
  Telegram: grupo interno + grupo da clínica. · Brainstorming de planejamento.

- **2026-11-11** · sócios · Projeto organizado em áreas, cada uma com sua conversa e
  seu comando (ver CLAUDE.md). · Evitar conflito entre conversas e entre os sócios.
- **2026-11-11** · sócios · Relatório de cada atendimento enviado para um grupo do
  Telegram. · Escolha inicial dos sócios.
- **2026-11-11** · sócios · Usar n8n para rodar os fluxos e Claude para a IA e para
  construir o sistema. · Escolha inicial dos sócios.
