# SYN — Contexto completo do projeto

> **Última atualização:** 03/12/2026 (resumo do estado atual logo abaixo; o histórico detalhado continua nas seções 1 a 10)
> **Para quem é este arquivo:** Matheus e Breno (sócios), o Claude do VS Code (Claude Code) e o Claude do navegador (Chrome).
> **Como usar:** quando abrir uma conversa nova com qualquer Claude, ou quando algo der erro, mande este arquivo primeiro. Ele resume tudo o que foi feito desde o início.
>
> ⚠️ **Este arquivo NÃO contém senhas, tokens nem chaves.** Ele diz apenas **onde** cada segredo está guardado. Nunca cole segredos aqui.
>
> 📌 **Fonte única da verdade.** Este arquivo e os documentos linkados abaixo valem mais que qualquer outro documento antigo. Toda mudança importante no projeto atualiza a documentação **no mesmo commit** e ganha uma linha no [registro de mudanças](CHANGELOG.md).

## Estado atual em 03/12/2026 (resumo rápido)

- **No ar e atualizando sozinho a cada envio ao GitHub:**
  - painel admin (admin.syngroup.online);
  - painel do cliente (clientes.syngroup.online);
  - site de vendas (syngroup.online).
- **A IA atende no WhatsApp pelo próprio painel**, não pelo n8n, usando o Claude pela API da Anthropic.
  - Ela tem regra de segurança, comportamento por categorias, base de dados do cliente e agenda real
    no Google Agenda (desde 03/12/2026 o próprio cliente conecta o Google dele no painel do cliente).
  - A **base da agenda** inclui serviços com duração, quem atende, regras, dias fechados, o que pedir
    e os combinados.
  - Também tem áudio (transcrito pela OpenAI), follow-up e pedido de humano.
  - Tudo explicado em [areas/ia.md](areas/ia.md).
- **O Telegram saiu do painel.** Os avisos de cada cliente vão para grupos de WhatsApp (grupos de
  avisos). Os fluxos de Telegram no n8n (WF 01 e WF 01b) ainda precisam ser desligados lá.
- **Painel admin:**
  - Início ao vivo: dólar, clima, frases, pendências.
  - Clientes com abas IA, Agenda, Base de dados, Regras, Conversas, Contrato.
  - Operação: pipeline, prospecção, follow-ups, agenda, reuniões, metas, relatórios.
  - Dashboard financeiro, Contratos, Auditoria e Configurações: aparência, acessos, APIs,
    comportamento da IA, painel do cliente.
- **Painel do cliente:**
  - Início, Conversas (carregam aos poucos), CRM, Agenda, **Datas especiais** (24/12/2026: dia fechado para tudo (31/12/2026), dia aberto
    fora do padrão e happy hour a mais, sem mexer no prompt), **Catálogos** (28/12/2026: PDF ou link com vencimento; a SYN liga por cliente), **Preços** (29/12/2026: rodízio, adicionais, entrega, promoções e preços do cardápio, mudados pelo cliente sem mexer no prompt; só Rock's e SYN), **Horário da IA** (31/12/2026: horário da semana e dias específicos; todos os clientes), **Contatos da IA** (28/12/2026: quem a IA nunca responde e os únicos que ela responde; todos os clientes), Relatórios, Painéis BI (PRO e ELITE),
    Minha IA, WhatsApp, Contrato e Configurações.
  - Um login por cliente, criado pela SYN.
- **Banco:** migrations até a `0066` (0066: catálogos do cliente com vencimento, 28/12/2026; 0065: pausa humana de 90 min; 0064: datas especiais do cliente, 24/12/2026; 0061: reservas de mesa, tabela `reservas`; 0060: arquivos da base que a IA manda; 0059: modo humanizado é o padrão de todos; 0056: `clinica_whatsapp.conectado_em`; 0057: convidados e local da agenda; 0058: horário da agenda separado do das Regras) (0053: prospecção com IA; 0054: Google Agenda do próprio cliente e fuso da agenda). Lista em [painel-admin/banco.md](painel-admin/banco.md).
- **O que mudou, dia a dia:** [CHANGELOG.md](CHANGELOG.md).

## 0. Mapa da documentação

| Assunto | Documento |
|---|---|
| **Computador novo / Claude novo:** ferramentas, regras, jeito de trabalhar, testar e publicar | [novo-computador.md](novo-computador.md) |
| O que mudou e quando | [CHANGELOG.md](CHANGELOG.md) |
| Painel: tecnologias, versões, pastas, comandos | [painel-admin/estrutura.md](painel-admin/estrutura.md) |
| Painel: todas as telas e o que cada botão faz | [painel-admin/telas.md](painel-admin/telas.md) |
| Painel: rotas de API e ações dos formulários | [painel-admin/rotas-api.md](painel-admin/rotas-api.md) |
| **WhatsApp oficial (Meta Cloud API)**: decisões, etapas, onde ficam os segredos | [painel-admin/whatsapp-oficial.md](painel-admin/whatsapp-oficial.md) |
| Painel: login, sessão, dono, acessos, criptografia | [painel-admin/seguranca.md](painel-admin/seguranca.md) |
| Painel: integrações (Evolution, Telegram, IA, n8n, Easypanel) | [painel-admin/integracoes.md](painel-admin/integracoes.md) |
| Google Agenda conectado pelo próprio cliente (e passo a passo do Google Cloud) | [painel-admin/google-agenda-cliente.md](painel-admin/google-agenda-cliente.md) |
| Banco `syn_central`: tabelas, campos, índices, migrations | [painel-admin/banco.md](painel-admin/banco.md) |
| **Pedido para a IA** (o simulador chama a Claude direto do painel; o motor do n8n manda igual) | [specs/contrato-n8n.md → Pedido para a IA](specs/contrato-n8n.md#pedido-para-a-ia-modo-ia--igual-ao-simulador-do-painel-23112026) |
| **O que o n8n lê e grava no banco** (para ligar os workflows) | [specs/contrato-n8n.md](specs/contrato-n8n.md) + o SQL exato, testado: [specs/contrato-n8n.sql](specs/contrato-n8n.sql) |
| **Plano: Controle + painel orquestrando Evolution e n8n** (aprovado, em andamento) | [specs/2026-11-18-controle-e-orquestracao.md](specs/2026-11-18-controle-e-orquestracao.md) |
| Deploy: Actions, Dockerfile, imagem, variáveis, rollback, logs, criar-admin | [painel-admin/deploy.md](painel-admin/deploy.md) |
| Operação: "se der erro", backup e restauração | [painel-admin/operacao.md](painel-admin/operacao.md) |
| **Lista de feedback A–L do painel** (o que falta, na ordem combinada) | [areas/melhorias.md → Lista de feedback A–L](areas/melhorias.md#lista-de-feedback-al-do-painel-matheus-19112026) |
| **Plano: Operação → central de prospecção e follow-up** (em andamento) | [specs/2026-11-23-prospeccao.md](specs/2026-11-23-prospeccao.md) |
| **Contrato com os clientes, versão 2** (conexão atual pela Evolution, fidelidade de 3, 6 ou 12 meses, sem aviso de 30 dias; **rascunho para o advogado revisar**) | [contratos/contrato-prestacao-servicos-v2.md](contratos/contrato-prestacao-servicos-v2.md) · Word: [contratos/contrato-prestacao-servicos-v2.docx](contratos/contrato-prestacao-servicos-v2.docx) · [notas para o advogado](contratos/notas-advogado-v2.md) |
| **Contrato da Rock's Pizza Bar** (**rascunho de 30/12/2026**, feito da versão 2; falta completar os campos e o advogado revisar) | [contratos/contrato-rocks-pizza-bar-rascunho.md](contratos/contrato-rocks-pizza-bar-rascunho.md) · Word: [contratos/contrato-rocks-pizza-bar-rascunho.docx](contratos/contrato-rocks-pizza-bar-rascunho.docx) |
| **Contrato versão 1** (para quando usarmos a API Oficial da Meta) (fidelidade de 3 meses, multas, API Oficial, bloqueio do WhatsApp; **rascunho para o advogado revisar**) | [contratos/contrato-prestacao-servicos-v1.md](contratos/contrato-prestacao-servicos-v1.md) · Word: [contratos/contrato-prestacao-servicos-v1.docx](contratos/contrato-prestacao-servicos-v1.docx) |
| Decisões que valem para todas as áreas | [decisoes.md](decisoes.md) |
| Planejamento do produto | [planejamento.md](planejamento.md) |

---

## 1. O que é o projeto

**SYN Atendimento IA**: um SaaS de atendimento automático pelo WhatsApp para **clínicas de estética** (meta inicial: até 3 clínicas).

- O **cliente da clínica** conversa pelo **WhatsApp**.
- Uma **IA** responde como recepcionista, qualifica o lead e transfere para um humano quando precisa. *(Ainda não ligada.)*
- A equipe (sócios + clínica) recebe **notificações organizadas no Telegram**.
- O **n8n** é o "motor" que liga tudo.
- O **painel admin** (admin.syngroup.online) é o "volante": os sócios controlam tudo sem abrir o n8n.

**Pessoas**

| Quem | Papel |
|---|---|
| Matheus | Sócio. Iniciante em servidores: precisa de explicações simples, passo a passo, em português. |
| Breno | Sócio. Nome do contato no WhatsApp do Matheus: "Breno - Socio". |

**Regras de trabalho combinadas com o Claude**

1. Uma etapa por vez, explicando como para um leigo, e esperar confirmação antes de seguir.
2. **Nenhum bot responde no WhatsApp** sem o Matheus autorizar antes.
3. O Claude **nunca digita senhas, tokens nem chaves** em campos. O Matheus cola. O Claude pode deixar a tela pronta, com o cursor no campo.
4. Segredos nunca vão para o chat, para arquivos nem para o GitHub.
5. Ações no navegador (Easypanel, n8n, Evolution, GitHub) → **Claude do navegador**. Código do painel → **Claude do VS Code**. Não criar a mesma coisa nos dois lados.
6. Priorizar ferramentas gratuitas ou baratas. Não começar pela IA.

---

## 2. Infraestrutura

| Item | Valor |
|---|---|
| VPS | Hostinger **KVM 1**: 1 vCPU, 4 GB RAM (~3,8 GB úteis), ~47 GB de disco, Ubuntu 24.04 |
| IP da VPS | `187.53.117.137` |
| Painel do servidor | **Easypanel** v2.38 → https://painel.syngroup.online (login: syndigital.br@gmail.com) |
| Projeto no Easypanel | `agenciadeia` |
| Domínio | `syngroup.online` (comprado na Hostinger) |
| DNS | **Cloudflare** (plano grátis), conta syndigital.br@gmail.com |
| SSL do Cloudflare | **Full (strict)** |
| HTTPS | Let's Encrypt automático pelo Easypanel |

**Subdomínios** (todos registro A → `187.53.117.137`)

| Endereço | Aponta para | Nuvem Cloudflare |
|---|---|---|
| painel.syngroup.online | Easypanel | cinza |
| n8n.syngroup.online | n8n (porta 5678) | cinza |
| webhook.syngroup.online | n8n (porta 5678), recebe webhooks | cinza |
| evolution.syngroup.online | Evolution API (porta 8080) | cinza |
| admin.syngroup.online | Painel admin `syn-central` (porta 3000) | **cinza por enquanto → ligar laranja depois** |
| clientes.syngroup.online | **Painel do cliente** (o MESMO serviço `syn-central`, porta 3000; o painel separa pelo endereço) | a criar (25/11/2026). **Não** colocar atrás do Cloudflare Access (o cliente entra com o login dele) |
| syngroup.online e www.syngroup.online | **Site de vendas** (o MESMO serviço `syn-central`, porta 3000; o app separa pelo endereço). Código em `src/app/site` (a página toda em `_partes/pagina-site.tsx`), textos/planos/contatos e "Indique e ganhe" em `src/lib/site/conteudo.ts`, FAQ em `src/lib/site/perguntas.ts`, **páginas por nicho** (syngroup.online/contabilidade, /clinicas; 04/12/2026) em `src/lib/site/nichos.ts`: um objeto por nicho, o endereço e o sitemap saem sozinhos. No PC: http://site.localhost:3000 | a ligar (26/11/2026): DNS `@` e `www` na Cloudflare apontando para a VPS e os dois domínios no serviço `syn-central` do Easypanel. **Sem** Cloudflare Access (é público) |

**Serviços no Easypanel (projeto agenciadeia)**

| Serviço | Tipo | Observação |
|---|---|---|
| `n8n` | app | template n8n + Postgres + runner, imagens `:latest`. `WEBHOOK_URL=https://webhook.syngroup.online` |
| `n8n-db` | postgres | banco do n8n. **Não mexer.** |
| `n8n-runner` | app | runner do n8n |
| `evolution-api` | app | Evolution API **v2.4.0** (conferido em 29/12/2026; exige ativação em `/manager/login`, já feita) (`evoapicloud/evolution-api:latest`). `SERVER_URL=https://$(PRIMARY_DOMAIN)` (correto) |
| `evolution-api-db` | postgres | banco da Evolution. **Não mexer.** |
| `evolution-api-redis` | redis | cache da Evolution |
| `syn-central-db` | postgres 18 | **banco do painel admin**: banco `syn_central`, usuário `syn`, host interno `agenciadeia_syn-central-db:5432` |
| `syn-central` | app | **painel admin**, imagem Docker do GHCR (ver seção 7) |

> O link "manager" da Evolution aparece com `http://`: é só visual (a Evolution monta o link pelo protocolo interno). O acesso externo é HTTPS.

**Pendências de infraestrutura**

- [ ] Confirmar se o swap de 2 GB está ativo (`free -h` no console da VPS)
- [ ] Ativar a licença grátis do n8n (Settings → Usage and plan)
- [ ] **Backup automático** dos bancos (n8n-db, evolution-api-db, syn-central-db). **Prioridade alta.** Script pronto em 03/12/2026: [infra/backup/LEIA-ME.md](../infra/backup/LEIA-ME.md) (falta ligar na VPS, 5 minutos).
- [ ] Monitoramento (Uptime Kuma) com alerta no Telegram
- [ ] Verificação em 2 etapas: Easypanel, GitHub, Cloudflare, painel admin

---

## 3. Onde estão os segredos (NUNCA os valores)

| Segredo | Onde está guardado |
|---|---|
| Token do bot do Telegram | Credencial **"SYN \| Telegram Bot"** no n8n, e no @BotFather (conta do Telegram) |
| API Key global da Evolution | Easypanel → evolution-api → Environment → `AUTHENTICATION_API_KEY` |
| Senha do banco do painel | Easypanel → syn-central-db → Credentials |
| `DATABASE_URL` do painel | Easypanel → syn-central → Environment (já preenchida) |
| `APP_SECRET_KEY` do painel | Easypanel → syn-central → Environment (já preenchida) **+ cópia no bloco de notas do Matheus. Se perder, as chaves salvas no painel ficam ilegíveis.** |
| Webhook do WF 08 (aviso de atualização) | GitHub → syn-central → Settings → Secrets → Actions → `N8N_UPDATE_WEBHOOK` |
| Token GitHub `easypanel-ghcr` (read:packages, sem expiração) | Easypanel → syn-central → Source (Password) + cópia guardada pelo Matheus |
| Chave da API do Easypanel (para o painel ler o uso do servidor) | Gerar em Easypanel → **Settings → Users → Generate API Key** e cadastrar dentro do painel admin (Configurações → APIs) |
| Google (Agenda e Meet), desde 25/11/2026 | Credencial OAuth (ID do cliente e chave secreta) criada no Google Cloud, projeto **SYN Central**, e colada no painel em Configurações → APIs (grupo "Google (Agenda e Meet)"). Endereços de retorno cadastrados: `https://admin.syngroup.online/api/google/retorno` e (desde 03/12/2026, Google Agenda conectado pelo próprio cliente) `https://clientes.syngroup.online/api/portal/google/retorno`. Escopos do cliente: `calendar.events` e `calendar.calendarlist.readonly`; o app precisa estar **publicado** (em "Teste" a conexão cai a cada 7 dias) e, para tirar o aviso de "app não verificado", **verificado** — passo a passo em [painel-admin/google-agenda-cliente.md](painel-admin/google-agenda-cliente.md). APIs que precisam estar ativadas no projeto: **Google Calendar API** e **Google Meet API**. A permissão de cada conta conectada fica cifrada na tabela `google_contas` do banco do painel. Páginas públicas exigidas pelo Google: `/privacidade` e `/termos` |
| Chaves de API cadastradas no painel (Evolution, Telegram, IA, n8n, Easypanel, Google) | Banco do painel, tabela `integracoes`, **cifradas** com a `APP_SECRET_KEY`. ⚠️ As que foram cadastradas no painel do PC **não vão** para o servidor: cadastrar de novo em admin.syngroup.online → Configurações → APIs |
| Senhas de acesso ao painel | Banco do painel, tabela `admins`, só o resumo scrypt (ninguém consegue ler a senha) |
| Senha do usuário `n8n_app` (a criar) | Credencial Postgres no n8n + gerenciador de senhas do Matheus |

**Recomendação:** trocar o bloco de notas por um gerenciador de senhas (ex.: Bitwarden) compartilhado entre os sócios.

> ⚠️ O token do Telegram chegou a ser exibido no chat do Claude do navegador. Se quiser segurança máxima, gere um novo no @BotFather (`/revoke`) e atualize a credencial no n8n.

---

## 4. Telegram

| Item | Valor |
|---|---|
| Bot | **Syngroup Atendimento**, `@syngroup_atendimento_bot` |
| Dono do bot | Conta do Telegram do Matheus que **o irmão usa**. Pendente: transferir a propriedade para uma conta só dos sócios (@BotFather → /mybots → Transfer ownership) |
| Grupo | **SYN \| Central de Atendimento** (supergrupo) |
| Chat ID do grupo | `-1004356948011` (o antigo, `-5557605973`, deixou de valer quando o grupo virou supergrupo) |
| Bot no grupo | **Administrador**: recebe todas as mensagens |
| Convite do grupo | https://t.me/+r3KR06z84l0zZTQx |
| Breno no grupo | Link enviado. Confirmar se entrou. |

**Formatação:** as mensagens usam `parse_mode: HTML` (`<b>`, `<code>`), emojis e separador `━━━━━━━━━━━━━━━━━━`. Texto vindo de usuário é escapado (`&`, `<`, `>`).

**Lições aprendidas**

- Cada bot aceita **um webhook só**: apenas **um** workflow ativo com Telegram Trigger por bot. Testar com "Execute" um workflow publicado com Telegram Trigger "rouba" o webhook da produção.
- Se o grupo virar supergrupo, o **Chat ID muda** (`-100…`).
- Um bot que não é admin só recebe comandos `/` no grupo.

---

## 5. WhatsApp (Evolution API)

| Item | Valor |
|---|---|
| Manager | https://evolution.syngroup.online/manager (login com a API Key global) |
| Instância | `syn-teste` |
| Número conectado | **Número pessoal do Matheus** (aparece no celular como "Google Chrome (Evolution API)") |
| Configurações | Reject Calls: off · **Ignore Groups: off** (precisa para o grupo de teste) · Always Online: off · Read Messages: off · Sync Full History: off · Read Status: off |
| Webhook | Ligado, só no evento **MESSAGES_UPSERT**, sem "by events" e sem base64 |
| URL do webhook | `https://webhook.syngroup.online/webhook/evolution/syn-teste-<código aleatório>`: o caminho completo está no node **"📥 Evolution \| Webhook"** do WF 02 |
| Grupo de teste | **SYN \| Teste IA**: só Matheus e Breno. ID: `120363413697043116@g.us` |

**Decisões**

- Os testes são feitos **só no grupo "SYN | Teste IA"**. Nenhuma outra conversa recebe resposta automática.
- A Evolution **não é a API oficial** do WhatsApp: existe risco de bloqueio. Regras: só responder (nunca disparar), atraso + "digitando…", volume baixo, chip aquecido.
- Para clínicas reais: usar **chip separado**. Depois que validar, avaliar a **WhatsApp Cloud API oficial** (respostas a quem chamou primeiro, dentro de 24h, são gratuitas; paga-se só por modelos iniciados pela empresa). A arquitetura deixa a troca concentrada no WF 02 e no WF 04.
- Anti-loop: toda resposta futura do bot começa com **🤖**, e o WF 02 ignora mensagens que começam com 🤖.
- Ao conectar, a Evolution guardou ~2.100 contatos e ~34 mil mensagens do número pessoal **no banco da própria VPS** (nada vai para fora).
- Na primeira tentativa de conectar o QR apareceu "não é possível conectar novos dispositivos no momento". Depois de reiniciar a instância e gerar um QR novo, funcionou.

---

## 6. n8n — workflows

URL: https://n8n.syngroup.online · Credencial: **SYN | Telegram Bot** (id `swMD5RVm3aKPGqJB`)

| Workflow | ID | Status | O que faz |
|---|---|---|---|
| **WF 01 — Telegram \| Testes e notificações** | `Q2mUGxPsKk4FZp7M` | manual | ▶️ Testar manualmente → 📨 Telegram \| Mensagem de teste (envia "✅ TESTE DE CONEXÃO — SYN" ao grupo) |
| **WF 01b — Telegram \| Comandos** | `nRcss1kxy5zlzxdX` | **publicado** | 📥 Telegram \| Mensagem recebida → 🔎 Mensagem válida do grupo? (chat = -1004356948011, texto não vazio, não é bot) → 📨 Telegram \| Confirmar recebimento ("📩 MENSAGEM RECEBIDA — SYN"). **Era só teste: pode ser despublicado** para não poluir o grupo. |
| **WF 08 — Painel \| Aviso de atualização** | `YUhT3pHZYBo9Clrw` | criado (conferir se está **publicado**) | Recebe do GitHub Actions (job **avisar**) o resumo de cada atualização do painel e manda no WhatsApp dos sócios. Endereço do webhook: só no segredo `N8N_UPDATE_WEBHOOK` do GitHub. Formato e regras: [deploy.md](painel-admin/deploy.md#github-actions-githubworkflowspainel-adminyml) |
| **WF 02 — WhatsApp \| Recebimento** | `gDV39ZxVv7vEtUUi` | **publicado, ligado ao banco (19/11/2026)** | Evolution → `@identificar` → `@gravar_mensagem` (banco do painel, credencial **"SYN \| Banco do painel"**, usuário `n8n_app`) → decide se responde (modo de resposta + resposta do contato; no Controle também responde `fromMe`) → envia pela Evolution → grava a resposta. **Telegram só para alertas** (desde 19/11/2026): não espelha mais cada mensagem; só 🆘 humano, 🔥 lead, 🔴 erro e 📊 resumo diário. **Falta:** atualizar para o `@identificar` novo (modo teste e `ignorar`). Contrato: [specs/contrato-n8n.md](specs/contrato-n8n.md) |

**Campos do node "🧹 Normalizar mensagem"** (WF 02): `evento`, `instancia`, `chatId` (remoteJid), `ehGrupo`, `enviadoPorMim` (fromMe), `remetente` (participant), `nome` (pushName), `mensagemId`, `texto` (conversation ou extendedTextMessage.text).

**Configurações do WF 02:** não salva execuções com sucesso (privacidade: as mensagens pessoais que passam são descartadas). Salva só os erros.

**Como ver o que rodou:** workflows publicados rodam "escondidos". Para ver, abra o workflow → aba **Executions**. O "verdinho ao vivo" só aparece quando você clica em **Execute** (modo teste).

**Workflows planejados**

- ~~WF 03 — Atendimento | IA~~: **quem responde é o painel** (23/11/2026). O n8n não responde clientes no modo IA
- WF 04 — WhatsApp | Envio de respostas (via HTTP Request na Evolution, com a API Key numa credencial do n8n) — **só com autorização**
- WF 05 — Atendimento humano (pausar IA, avisar no Telegram, retomar)
- WF 06 — CRM | Leads e clientes
- WF 07 — Monitoramento (erros, alertas, resumo diário com dados reais)
- ~~WF 09 — IA | Simulação~~: **não precisa mais** (23/11/2026). O simulador chama a Claude direto do painel

**Modelos de notificação desejados no Telegram:** 🔥 Novo lead qualificado · 🆘 Atendimento humano solicitado · 🟢 Novo contato · 🔴 Alerta do sistema · 📊 Resumo diário. Botões inline só com ação real (ex.: abrir o WhatsApp do cliente via link `wa.me`, assumir atendimento → pausar a IA no banco).

---

## 7. Painel admin (syn-central)

**Objetivo:** um painel bonito e visual, só para os sócios. Gerenciar clínicas (WhatsApp/QR Code, Telegram, IA, prompt, tokens, liga/desliga), ver números e conversas, status do servidor, sem abrir o n8n.

**Princípio da arquitetura:** o painel **não edita o n8n**: ele grava configurações no **banco**, e o n8n lê o banco a cada mensagem (ex.: `ia_ativa`, prompt, grupo do Telegram). O n8n grava as mensagens no banco e o painel exibe.

| Item | Valor |
|---|---|
| Código | Claude do VS Code (Claude Code), pasta `frontend/painel-admin`, branch `main` |
| Repositório | https://github.com/syndigitalbr-design/syn-central (**privado**, conta syndigitalbr-design = syndigital.br@gmail.com) |
| CI/CD | GitHub Actions `painel-admin.yml`: ao mesmo tempo: **tipos** (typegen + tsc), **testar** (testes em 4 máquinas) e **montar** (imagem Docker só com o código da versão) → **liberar** (se tudo passou: a imagem vira `latest` e o Easypanel atualiza) → **avisar** (resumo no WhatsApp pelo n8n, WF 08; nunca derruba o Actions). Passo a passo em [deploy.md](painel-admin/deploy.md) |
| Documentação completa | Telas, rotas, segurança, integrações, banco, deploy e operação: ver o **Mapa da documentação** (seção 0) |
| Imagem | `ghcr.io/syndigitalbr-design/syn-painel-admin:latest` |
| App no Easypanel | `syn-central`, Source = Docker Image (usuário `syndigitalbr-design` + token read:packages), porta 3000, limite de 512 MB (21/12/2026: com quedas "Bad gateway", conferir o uso em https://admin.syngroup.online/api/saude → `processo`: `ligadoHaSegundos` zerado = reiniciou; `memoriaMb` perto de 512 = falta de memória → subir o limite para 1024 MB em Easypanel → syn-central → Resources) |
| Banco | `syn-central-db` (migrations rodam sozinhas na primeira conexão ao banco: no primeiro login, ou ao rodar qualquer script do Console. O `/api/saude` **não** toca no banco). Conferir: Console → `node conferir-banco.mjs` |
| **Clientes** (antes "Clínicas") | Desde 20/11/2026 o painel chama de **cliente** cada negócio atendido e de **empresa** os dados dele ("Nome da empresa", "WhatsApp da empresa"); quem manda mensagem para o cliente é **contato**. Endereços `/clinicas`, tabela `clinicas` e o código não mudaram de nome (o n8n depende deles). Detalhes: [telas.md](painel-admin/telas.md#clinicas--clientes-antes-clínicas) |
| Tela inicial | **Início** (`/inicio`): abre depois do login e é o 1º item do menu. **Enxuta (19/11):** três números grandes do dia (**Mensagens hoje**, **Pedidos de humano** ainda sem resposta, **Clínicas ativas**, contados direto de mensagens e conversas; sem dado = 0), **"Precisa de você"** (alertas por urgência, cada um leva à tela que resolve) e uma faixa fina de saúde do sistema. Atualiza sozinha a cada 30 s. Detalhes: [telas.md](painel-admin/telas.md#inicio--início-tela-padrão-depois-do-login). O Dashboard financeiro continua igual |
| Health check | `GET /api/saude` → `{"ok":true}` |
| Controle | Área interna da SYN, só para os sócios. Usa o **número do Matheus** (instância `syn-teste`, provisória, até chegar o **chip da SYN**, que entra com um QR Code novo). Só para recursos internos (grupos de teste e de avisos). **Cada clínica tem a própria instância, o próprio QR Code e o próprio histórico, isolados** |
| Quem pode o quê | **Dono** (`syndigital.br@gmail.com`): tudo + criar, trocar senha, trocar o tipo e remover acessos. **Acesso total:** tudo, menos mexer nos acessos. **Só leitura** (desde 19/11): vê tudo, não muda nada (botões desligados e o servidor recusa). Permissão por clínica: só no futuro painel do cliente. Detalhes: [seguranca.md](painel-admin/seguranca.md#dono-e-acessos) |
| Edição simultânea | Se outra pessoa salvou o mesmo formulário da clínica depois que você abriu, o painel não sobrescreve e mostra "Fulano mudou isso às 14:02". Cada clínica tem a aba **Histórico** (quem mudou o quê e quando) |
| Tempo real | **Nada precisa de F5.** Quando alguém muda algo, todos os logados veem um aviso no canto (verde = adicionou, vermelho = excluiu, amarelo = alterou, com barrinha de 6 s) e a tela se atualiza sozinha. Versão nova do painel → a tela recarrega sozinha uma vez. Como funciona: [telas.md](painel-admin/telas.md#partes-fixas-aparecem-em-todas-as-telas) e [rotas-api.md](painel-admin/rotas-api.md) (`/api/ao-vivo`) |
| Primeiro login | Easypanel → syn-central → **Console** → (1) `node conferir-banco.mjs` (roda as migrations que faltarem e lista as tabelas e os acessos já criados) → (2) `node criar-admin.mjs "Matheus" syndigital.br@gmail.com` (o Matheus digita a senha). Esse é o **dono**, que cria os outros acessos em Configurações → Acessos. Se der erro, o script mostra o motivo real do Postgres e o que fazer (nunca mostra senha nem segredo). |

**Variáveis de ambiente (Easypanel → syn-central → Environment)**

| Nome | Status |
|---|---|
| `DATABASE_URL` | ✅ preenchida (secreta, termina com `?sslmode=disable`, que é normal) |
| `APP_SECRET_KEY` | ✅ preenchida (secreta, 44 caracteres base64) |
| `SESSION_IDLE_MINUTES` | ✅ 30 |
| `EVOLUTION_URL` | ✅ https://evolution.syngroup.online |
| `N8N_WEBHOOK_WHATSAPP` | **Desde 23/11/2026 só é usada se o painel não se alcançar pela rede interna** (as mensagens chegam direto no painel). ⏸️ não preenchida no servidor. **Precisa existir** (aqui ou em Configurações → APIs, que vale mais): é o endereço do motor (Production URL do **WF 02**) que a montagem coloca no webhook de cada clínica nova. Sem ela, a montagem para na etapa "Webhook" |
| `PORT` | ✅ **3000**: precisou ser colocada à mão no Easypanel (18/11/2026). Sem ela o painel não respondeu, mesmo com a imagem já definindo 3000. **Não apagar.** |
| `HOSTNAME`, `NODE_ENV` | não preencher: a imagem já define |

**Histórico do GitHub Actions**

- #1 e #2 ❌: `Cannot find name 'PageProps' / 'LayoutProps'` → corrigido com `npx next typegen` antes do `tsc`.
- #3 ❌: **testar passou**, **publicar falhou**: `"/app/public": not found` no build do Docker (pasta `public` vazia, que não ia para o git) → **corrigido** no commit `8245e67` (`public/.gitkeep`), que disparou a execução #4.
- Aviso de Node 20 → **corrigido**: checkout v5, setup-node v5, setup-buildx v4, login v4, metadata v6, build-push v7 (todas em Node 24).

**Próximos passos do painel**

1. ✅ Actions verde e deploy feito (tela de login e `/api/saude` respondendo).
2. ⚠️ `criar-admin.mjs` falhou na 1ª tentativa com "Failed query" sem motivo e mostrou os valores na tela → corrigido: agora mostra o erro real do Postgres e esconde os valores. Fazer novo deploy (Actions verde → Deploy).
3. Matheus roda `node conferir-banco.mjs` e depois `node criar-admin.mjs "Matheus" syndigital.br@gmail.com` pelo Console. Se disser que o e-mail já existe: `node redefinir-senha.mjs syndigital.br@gmail.com`.
4. (Opcional) Deploy automático: copiar o **Deploy Webhook** do app no Easypanel → GitHub → Settings → Secrets → Actions → `EASYPANEL_DEPLOY_URL` (o Matheus cola, porque é um segredo).
5. **Segurança antes de usar de verdade:** ligar a **nuvem laranja** no registro `admin` → configurar **Cloudflare Access** liberando só syndigital.br@gmail.com, o e-mail do Matheus e o do Breno → bloqueio após várias senhas erradas → 2FA.
6. ✅ Nomes das tabelas e campos para o n8n: documentados em [specs/contrato-n8n.md](specs/contrato-n8n.md) e [painel-admin/banco.md](painel-admin/banco.md). Antes de ligar os workflows: criar o usuário `n8n_app` ([deploy.md → Acesso do n8n ao banco](painel-admin/deploy.md#acesso-do-n8n-ao-banco)).
7. Cadastrar as chaves de API de novo no painel do servidor (Configurações → APIs): as do PC não vão junto.
8. Backup automático do `syn-central-db` ([operacao.md](painel-admin/operacao.md#backup-do-banco-syn_central)).

**Plugins sugeridos para o Claude Code:** frontend-design, security-guidance, code-review, feature-dev (oficiais), claude-mem (já instalado), MCP Context7 e Playwright.

---

## 8. Contas

| Conta | Situação |
|---|---|
| syndigital.br@gmail.com | Conta da empresa: Easypanel, Cloudflare, GitHub (`syndigitalbr-design`) |
| GitHub pessoal (e.matheusenior@gmail.com) | **Suspensa.** Pedir reativação em support.github.com. Não criar conta nova para driblar a suspensão. |
| Telegram | Conta usada pelo irmão do Matheus é dona do bot e do grupo |

---

## 9. Roadmap

1. ✅ Infraestrutura (VPS, Easypanel, domínio, Cloudflare, n8n, Evolution)
2. ✅ Telegram + n8n (bot, grupo, credencial, WF 01, WF 01b)
3. ✅ WhatsApp recebendo (instância syn-teste, webhook, WF 02 travado no grupo de teste)
4. 🔄 Painel admin no ar (build corrigido; falta Actions verde, deploy, criar o dono e a Cloudflare Access)
5. 🧭 **Nova direção (18/11/2026): a SYN Central é a fonte da verdade e orquestra a Evolution e o n8n.** Área **Controle** (interna, fixa, não pode ser excluída); criar/editar/excluir clínica cria/ajusta/apaga a instância na Evolution (com webhook para o motor) e a pasta + fluxo "Lógica — \<nome\>" no n8n; **motor único** no n8n; Telegram vinculado com um clique quando o bot entra no grupo; lixeira de 30 dias. **Plano aprovado; fases 0 a 3 feitas (19/11/2026): criar clínica já monta instância + webhook + pasta + fluxo; excluir vai para a Lixeira (Controle → Lixeira, 30 dias) e desmonta tudo lá fora. Próximo: rodada de telas (seção 13 do plano), depois fase 4:** [specs/2026-11-18-controle-e-orquestracao.md](specs/2026-11-18-controle-e-orquestracao.md)
6. ✅ **Conversas no banco (19/11/2026):** aba Conversas (clínica e Controle), só leitura, atualizando sozinha; `n8n_app` criado e **WF 02 gravando no banco** (grupo **SYN \| Teste IA** no Controle). **Modo de resposta por clínica** (Desligado / **Teste** / IA, com "Responder só estes números"). Contrato testado em [specs/contrato-n8n.sql](specs/contrato-n8n.sql)
7. ⏳ WF 04: resposta no WhatsApp (resposta fixa, sem IA) — **com autorização**
8. ✅ **IA respondendo no WhatsApp (23/11/2026)** pelo **próprio painel** (Claude pela API, prompt publicado, modo IA). Liga por cliente na aba IA; desliga geral com `IA_ATENDENTE=desligado` no Easypanel. **As mensagens chegam direto no painel** (rede interna, sem o n8n), qualquer número; tempo para responder escolhido na aba IA. Voltar para o n8n: `WHATSAPP_ENTRADA=n8n`. Endereço interno: `PAINEL_URL_INTERNA` (padrão `http://agenciadeia_syn-central:3000`). Detalhes: [specs/contrato-n8n.md → Entrada direta](specs/contrato-n8n.md#entrada-direta-as-mensagens-chegam-no-painel-não-no-n8n-23112026). Detalhes: [specs/contrato-n8n.md → Quem responde](specs/contrato-n8n.md#quem-responde-no-modo-ia-o-painel-23112026). ⏳ Falta: base de conhecimento, transferência para humano com aviso
9. ⏳ Backup, monitoramento, 2FA
10. ⏳ Piloto com uma clínica real (chip separado)
10b. 🔄 **Lista de ajustes de 24/11/2026** (IA, Conversas, Início, Controle/grupos, financeiro, servidor, equipe ao vivo, Operação + Google Meet): [specs/2026-11-24-ajustes-central.md](specs/2026-11-24-ajustes-central.md)
11. 🔄 **Operação (vendas da SYN) vira a central de prospecção e follow-up** (plano aprovado em 23/11/2026, 7 etapas; etapa 1 ✅ banco): [specs/2026-11-23-prospeccao.md](specs/2026-11-23-prospeccao.md)
12. **syngroup.online = site de vendas: 1ª versão feita em 26/11/2026.** **Cores dos planos (09/12/2026):** cada cartão de plano tem a borda e a faixa do topo na cor dele, no celular e no computador: START verde, PRO azul, ELITE amarelo/dourado, PERSONALIZADO roxo (`VISUAL_PLANO` em `pagina-site.tsx`; mesmas cores no cartão do plano do painel do cliente). **Desde 02/12/2026 o site NÃO mostra preço** (pedido do Breno): valores, implantação e promoção são passados só pelo time; os botões abrem o formulário "Fale com o time" (nome completo, negócio, WhatsApp; `src/app/site/_partes/formulario-contato.tsx` + `src/app/site/acoes.ts`) e o pedido vira lead quente na **Operação** (tag `site`, tarefa "Chamar no WhatsApp (site)" na aba Hoje; `src/lib/site/lead.ts` + teste). Teste grátis de **3 dias**. Histórico antes disso: (preços com a **promoção de inauguração** de 27/11/2026: START 199,90 / PRO 299,90 / ELITE 349,90, cheios 249,90 / 359,90 / 419,90, em `PLANOS` e `PROMOCAO` de `src/lib/site/conteudo.ts`; recursos de START/PRO/ELITE definidos pelo Breno em 27/11/2026; abaixo dos planos, o quadro "Como funciona o valor": mensalidade + implantação paga uma única vez (valor da implantação não aparece no site); o número do WhatsApp comercial ainda "a definir"; e-mail e telefone do rodapé definidos em 27/11/2026). **27/11/2026:** menu fixo com a seção atual sublinhada em azul e botão "Ver planos" separado; botões do topo em neon; problemas com borda vermelha e o resto do site borrado ao passar o mouse (só computador); "Como funciona" com 5 passos (inclui agenda e follow-up) e trilho que se enche ao rolar; simulação como cópia do WhatsApp escuro (o visitante é o cliente: toca na mensagem e ela é enviada; sem caixa de escrever; a IA fica 2 s "digitando…"), com exemplos de agenda e follow-up; conversa do topo no mesmo visual; foto de perfil ilustrada por negócio. Planos: START, PRO, ELITE (recomendado, borda dourada e coroa) e PERSONALIZADO; o link #planos para direto nos cartões. O fundo do WhatsApp é `public/marca/fundo-whatsapp.png`. **O site anima sempre**, mesmo com "menos movimento" ligado no aparelho (a regra geral de `globals.css` que desliga animações não vale para `.site-syn`) · Futuro: KVM 2 · Chatwoot · Metabase · Uptime Kuma. **clientes.syngroup.online = painel do cliente: 1ª versão feita em 25/11/2026** (ver [painel-admin/telas.md](painel-admin/telas.md#painel-do-cliente-appsyngrouponline)). Para ligar: DNS `clientes` na Cloudflare apontando para a VPS, domínio `clientes.syngroup.online` no serviço `syn-central` do Easypanel (porta 3000), e nada de Cloudflare Access nele. **29/11/2026:** visual sóbrio, CRM completo, um relatório por plano, desconectar o WhatsApp pelo painel do cliente; no admin, **grupos de avisos por cliente** com pasta e fluxo no n8n (`src/lib/avisos-grupo.ts`) e marcas escondidas da IA (`src/lib/sinais-ia.ts`). **28/11/2026: painel do cliente refeito**: tema claro por padrão (escuro cinza em Configurações), menu Início · Conversas · CRM · Relatórios · WhatsApp · Configurações, conversa com cara de WhatsApp ao lado da lista, Configurações com tudo que liga e desliga, Relatórios com dados verdadeiros e **CRM do cliente** (tabela `crm_cliente`, migration 0036; integração com outros CRMs pelo admin ainda pendente).
13. 🔭 **Futuro: a clínica conecta o próprio WhatsApp** no painel do cliente (`clientes.syngroup.online`), com o login dela. Hoje o QR Code aparece no admin; ao mexer nele, manter a parte de **gerar e mostrar o QR** separada da tela do admin (componente e ações próprios, sem depender do login de sócio), para reaproveitar lá. **Feito em 19/11/2026 (item K):** a tela do QR é `src/components/whatsapp/qr-whatsapp.tsx` (recebe as funções `pedirQr` e `conferir`, não sabe nada de login) e a lógica é `src/lib/whatsapp-qr.ts` (`pedirQr`, `conferirConexao`, sem login). O admin só liga as duas às ações dele (`clinicas/[id]/whatsapp/qr.tsx` + `acoes.ts`); o painel do cliente fará o mesmo com o login da clínica.

---

## 10. Se der erro: checklist rápido

Lista completa do painel (login, chaves, banco, rollback): [painel-admin/operacao.md](painel-admin/operacao.md).

| Sintoma | Onde olhar primeiro |
|---|---|
| Notificação não chega no Telegram | n8n → workflow → aba **Executions** (erro em vermelho). Conferir o Chat ID `-1004356948011` e se o workflow está **Published**. |
| Mensagem do WhatsApp não chega no n8n | Evolution Manager → syn-teste está **Connected**? Events → Webhook ligado com MESSAGES_UPSERT? WF 02 publicado? |
| WhatsApp desconectou | Evolution Manager → syn-teste → Get QR Code → celular → Dispositivos conectados → Conectar |
| Clicar em algo no painel abre uma janela com "localhost" | Era o porteiro do login montando o endereço com o nome interno do servidor (corrigido em 18/11/2026: agora usa o endereço que o navegador usou). Se voltar a acontecer, avise o Claude do VS Code |
| admin.syngroup.online dá "not found" | O app syn-central foi publicado (Deploy)? O Actions está verde? A variável `PORT=3000` está no Environment? |
| `criar-admin.mjs` deu erro | Console → `node conferir-banco.mjs` (mostra migrations, tabelas e acessos). Leia a linha "O que fazer" da mensagem de erro. |
| admin.syngroup.online dá loop de redirecionamento | Cloudflare → SSL/TLS precisa estar em **Full (strict)** |
| Actions vermelho | GitHub → syn-central → Actions → abrir a execução → copiar o erro em "Annotations" → mandar para o Claude do VS Code |
| Evolution Manager não mostra coisas novas | Ele não atualiza sozinho: F5. Nomes de grupo novos demoram a aparecer. |
| Extensão do Claude no Chrome travou | Fechar e abrir o painel do Claude, ou recarregar a aba. O Cloudflare bloqueia a extensão: lá, o Matheus clica. |
