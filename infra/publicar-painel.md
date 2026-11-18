# Publicar o painel admin em admin.syngroup.online

Escrito para: Matheus e Breno. Cada passo diz **quem faz**. Os passos marcados
"Claude" eu faço na conversa, quando vocês chegarem neles.

Como funciona: o código fica no GitHub. A cada mudança, o GitHub testa, monta o
painel e guarda o resultado (uma "imagem"). O Easypanel só baixa essa imagem e roda.
Assim o servidor não gasta memória montando nada.

Nenhuma senha ou chave entra em arquivo do projeto. Elas ficam só no Easypanel
(aba Environment) e no gerenciador de senhas de vocês.

---

## Parte 1 — GitHub (uma vez só)

1. **Vocês:** criem uma conta ou organização no GitHub para a SYN (ex.: `syngroup`).
2. **Vocês:** criem um repositório **privado** vazio chamado `atendimento-ia`.
   Não marquem "Add README".
3. **Claude:** eu ligo a pasta do projeto a esse repositório e envio o código.
   Vocês só me passam o endereço do repositório.
4. Em 3 a 5 minutos, a aba **Actions** do repositório mostra o "painel-admin" verde.
   Isso quer dizer que os testes passaram e a imagem foi publicada em
   `ghcr.io/<conta>/syn-painel-admin`.
5. **Vocês:** criem uma chave para o Easypanel baixar a imagem:
   GitHub → foto do perfil → **Settings → Developer settings → Personal access tokens →
   Tokens (classic) → Generate new token**. Marquem só `read:packages` e coloquem
   validade de 1 ano. Copiem a chave e guardem no gerenciador de senhas.

## Parte 2 — Banco de dados do painel (Easypanel)

1. **Vocês:** no Easypanel (`painel.syngroup.online`), abram o projeto e cliquem
   **+ Service → Postgres**. Nome: `painel-db`. Criar.
2. Na tela do `painel-db`, copiem o **Internal Connection URL**
   (começa com `postgres://`). É o `DATABASE_URL` do próximo passo.

O painel cria as tabelas sozinho na primeira vez que liga.

## Parte 3 — O painel (Easypanel)

1. **Vocês:** **+ Service → App**. Nome: `painel-admin`.
2. Aba **Source → Docker Image**:
   - Imagem: `ghcr.io/<conta>/syn-painel-admin:latest`
   - Usuário: o usuário do GitHub. Senha: a chave do passo 1.5.
3. Aba **Environment**: colem e preencham (uma por linha):
   ```
   DATABASE_URL=<Internal Connection URL do painel-db>
   APP_SECRET_KEY=<gerada no passo abaixo>
   EVOLUTION_URL=https://evolution.syngroup.online
   EVOLUTION_API_KEY=<chave global da Evolution>
   TELEGRAM_BOT_TOKEN=<token do bot da SYN>
   N8N_WEBHOOK_WHATSAPP=<endereço do webhook que a syn-teste usa hoje>
   SESSION_IDLE_MINUTES=30
   APP_URL=https://admin.syngroup.online
   GOOGLE_CLIENT_ID=<da Parte 4>
   GOOGLE_CLIENT_SECRET=<da Parte 4>
   ```
   Para gerar a `APP_SECRET_KEY`, rodem no terminal do VS Code:
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
   **Guardem essa chave no gerenciador de senhas.** Sem ela, os dados cifrados do banco
   (os códigos de 2 etapas) não podem ser lidos. Se ela se perder, vocês recriam os admins.
4. Aba **Domains**: `admin.syngroup.online`, porta **3000**, HTTPS ligado.
5. **Deploy**. Em cerca de 1 minuto, `https://admin.syngroup.online/api/saude`
   mostra `{"ok":true}`.
6. **Atualização automática (opcional):** na aba **Deployments**, copiem o
   **Deploy Webhook**. No GitHub, abram o repositório → **Settings → Secrets and variables →
   Actions → New repository secret**. Nome: `EASYPANEL_DEPLOY_URL`. Valor: o webhook.
   A partir daí, cada mudança aprovada no GitHub atualiza o painel sozinha.

## Parte 4 — Entrar com Google (e criar os acessos de vocês dois)

O jeito principal de entrar é o botão **Entrar com Google**. Só os e-mails cadastrados
como admin passam. A foto da conta aparece no canto da tela. E-mail + senha + código do
app continua existindo como reserva.

**4.1 Chave do Google (uma vez só, ~10 min) — vocês:**
1. Entrem em https://console.cloud.google.com com a conta Google da SYN e criem um
   projeto chamado `SYN Central`.
2. Menu → **APIs e serviços → Tela de consentimento OAuth**: tipo **Externo**, nome
   `SYN Central`, e-mail de suporte de vocês. Em **Usuários de teste**, adicionem os dois
   e-mails Google de vocês. Pode deixar o app em modo "Teste": não precisa publicar.
3. **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**:
   - Tipo: **Aplicativo da Web**.
   - **URIs de redirecionamento autorizados**: `https://admin.syngroup.online/api/auth/google/retorno`
     (e, para testar no PC, `http://localhost:3000/api/auth/google/retorno`).
4. Copiem o **ID do cliente** e a **Chave secreta do cliente** para o Easypanel
   (`GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`, Parte 3) e cliquem em **Deploy**.

**4.2 Cadastrar vocês dois como admin:**
1. No Easypanel, abram o serviço `painel-admin` → aba **Console** (terminal).
2. Rodem, com o **e-mail da conta Google** de cada um:
   ```
   node criar-admin.mjs "Matheus" matheus@gmail.com
   ```
3. Digitem uma senha (mínimo 12 caracteres). Ela é a reserva, para o caso de o Google falhar.
4. O QR Code que aparece também é da reserva. Se quiserem, escaneiem num app autenticador;
   se não, guardem a chave escrita no gerenciador de senhas.
5. Entrem em `https://admin.syngroup.online` → **Entrar com Google**.

## Parte 5 — Cloudflare Access (uma porta antes do painel)

Mesmo que alguém descubra o endereço, nem vê a tela de login.

1. **Vocês:** Cloudflare → **Zero Trust** (o plano grátis serve) → **Access → Applications →
   Add an application → Self-hosted**.
2. Criem 3 aplicações, todas com a mesma regra: **Allow** para **Emails** = os dois e-mails de vocês.
   | Aplicação | Domínio | Caminho |
   |---|---|---|
   | Painel SYN | `admin.syngroup.online` | (vazio) |
   | Editor n8n | `n8n.syngroup.online` | (vazio) |
   | Gerenciador Evolution | `evolution.syngroup.online` | `manager` |
3. **Não protejam** `webhook.syngroup.online` nem o resto de `evolution.syngroup.online`.
   O WhatsApp, o Telegram, o n8n e o próprio painel precisam chegar neles.
4. Testem numa aba anônima: deve pedir o e-mail e mandar um código antes de abrir o painel.

## Parte 6 — Backup diário do banco (obrigatório)

Todas as conversas vão ficar nesse banco.

1. **Vocês:** Cloudflare → **R2** → criem um bucket `syn-backups` (10 GB grátis por mês).
   Criem uma chave de API do R2 com acesso só a esse bucket.
2. No Easypanel, `painel-db` → aba **Backups** → adicionem o destino R2 (tipo S3) com essa chave.
   Agendem **todo dia às 03:00** e mantenham **30 cópias**.
3. Uma vez por mês, baixem um backup e confiram se ele abre. **Claude** ajuda nessa conferência.

## Parte 7 — Acesso do n8n ao banco (depois que o painel estiver no ar)

O n8n precisa ler a configuração das clínicas e gravar as conversas
(contrato em [docs/specs/contrato-n8n.md](../docs/specs/contrato-n8n.md)).

1. **Vocês:** no Easypanel, `painel-db` → **Console**, entrem com `psql` e rodem o comando abaixo,
   trocando a senha por uma senha forte nova:
   ```sql
   CREATE ROLE n8n_app LOGIN PASSWORD 'TROQUE-POR-UMA-SENHA-FORTE';
   GRANT USAGE ON SCHEMA public TO n8n_app;
   GRANT SELECT ON clinicas, clinica_whatsapp, clinica_telegram, clinica_ia, clinica_regras TO n8n_app;
   GRANT UPDATE (ligada, gasto_mes_centavos) ON clinica_ia TO n8n_app;
   GRANT INSERT ON custos_ia TO n8n_app;
   GRANT SELECT, INSERT, UPDATE ON contatos, conversas, mensagens, eventos TO n8n_app;
   ```
2. No n8n, criem uma credencial **Postgres** com host `painel-db` (o nome interno),
   banco, usuário `n8n_app` e essa senha.
3. A conversa `/n8n` adapta os fluxos a partir daí.

---

## Custos
- GitHub (repositório privado, Actions e imagens): grátis no volume de vocês.
- Cloudflare Access e R2: grátis até 50 pessoas e 10 GB.
- Servidor: o painel usa uns 100–150 MB de memória e o `painel-db` uns 50–100 MB.
  Se o KVM 1 apertar (Servidor → Easypanel mostra o uso), o plano B é o KVM 2.
