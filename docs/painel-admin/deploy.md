# Painel admin: deploy, variáveis e infraestrutura

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).
> Sem senhas, tokens ou chaves aqui: só onde ficam.

## Como o painel chega ao ar (visão geral)

```
você muda o código → commit na branch main → GitHub
   └─ GitHub Actions: 1) testar  2) publicar a imagem no GHCR  3) avisar o Easypanel (opcional)
        └─ Easypanel baixa a imagem nova e reinicia o app syn-central
             └─ https://admin.syngroup.online
```

O servidor **não monta** nada: só baixa a imagem pronta. Assim a VPS (1 núcleo) não trava o n8n.

## GitHub Actions (`.github/workflows/painel-admin.yml`)

**Quando roda:** a cada envio para a `main` que mude `frontend/painel-admin/**`, o próprio
arquivo do fluxo ou `.github/scripts/**`. Também dá para rodar na mão: GitHub → Actions → painel-admin → **Run workflow**.
Se um envio novo chega enquanto outro roda, o antigo é cancelado.

**Job 1 — testar** (máquina Ubuntu do GitHub, pasta `frontend/painel-admin`):
1. Baixa o código (`actions/checkout@v5`).
2. Instala o Node 24 (`actions/setup-node@v5`, com cache do npm).
3. `npm ci` — instala as bibliotecas exatamente nas versões do `package-lock.json`.
4. `npx next typegen` — gera os tipos das rotas (`PageProps`, `LayoutProps`).
5. `npx tsc --noEmit` — confere erros de tipo.
6. Roda os testes (`vitest`) e guarda o placar ("155 de 155") para o aviso no WhatsApp.

**Job 2 — publicar** (só roda se o testar passou):
1. Baixa o código.
2. Prepara o Docker (`docker/setup-buildx-action@v4`).
3. Entra no GHCR (`docker/login-action@v4`) com o token automático do próprio GitHub.
4. Define as etiquetas da imagem (`docker/metadata-action@v6`): `latest` e `sha-<7 letras do commit>`.
5. Monta e envia a imagem (`docker/build-push-action@v7`), com cache para ficar mais rápido.
6. **Avisar o Easypanel:** se existir o segredo `EASYPANEL_DEPLOY_URL` no GitHub, chama esse
   endereço e o Easypanel atualiza sozinho. Se não existir, o passo é pulado.

**Job 3 — avisar** (só roda se testar **e** publicar deram certo, e só na `main`):
1. Baixa o código com o histórico (para comparar o antes e o depois do envio).
2. `.github/scripts/aviso-atualizacao.mjs` monta o resumo: pega **as linhas que este envio
   acrescentou** no `docs/CHANGELOG.md`, tira a marcação e deixa a primeira frase de cada uma.
   Se o envio não mexeu no CHANGELOG, usa a primeira linha de cada commit.
3. Faz um POST JSON para o endereço do segredo `N8N_UPDATE_WEBHOOK` (WF 08 no n8n, que manda
   o resumo no WhatsApp dos sócios). Formato:
   `{ versao, data, autor, resumo: [...], testes: "155 de 155", status: "sucesso", link }`.
4. **Nunca derruba o Actions:** segredo vazio = pula; n8n fora do ar = só um aviso amarelo.

Para conferir o resumo no PC antes de enviar (não manda nada):
`ANTES=<commit anterior> DEPOIS=HEAD node .github/scripts/aviso-atualizacao.mjs`

**Escreva o CHANGELOG pensando no grupo:** a primeira frase de cada item vira uma linha no
WhatsApp. Frase curta, português simples, o que o sócio vai notar.

**Bolinha verde** = testes passaram e imagem publicada. **Vermelha** = abra a execução, copie o
erro (em "Annotations" ou no passo vermelho) e mande para o Claude do VS Code.

## A imagem

| Item | Valor |
|---|---|
| Nome | `ghcr.io/syndigitalbr-design/syn-painel-admin` |
| Etiquetas | `latest` (sempre a mais nova) e `sha-xxxxxxx` (uma por commit, para voltar versão) |
| Onde ver | GitHub → syndigitalbr-design → **Packages** → syn-painel-admin |
| Privada? | Sim. O Easypanel baixa com o usuário `syndigitalbr-design` + token `easypanel-ghcr` (read:packages) |
| Tamanho de memória | ~150–250 MB rodando; limite no Easypanel: 512 MB |

## O Dockerfile explicado (`frontend/painel-admin/Dockerfile`)

Monta em 3 etapas; só a última vai para o servidor (fica pequena e sem código-fonte):

1. **deps** (Node 24 Alpine): copia `package.json` e `package-lock.json` e roda `npm ci`.
2. **build**: copia o código, roda `npm run build` (gera o site em `.next/standalone`) e
   `npm run build:script` (gera `dist/criar-admin.mjs`, `dist/redefinir-senha.mjs` e `dist/conferir-banco.mjs`).
3. **run** (a imagem final):
   - `NODE_ENV=production`, `PORT=3000`, `HOSTNAME=0.0.0.0` já definidos;
   - cria o usuário `app` (o painel **não roda como administrador** do sistema);
   - copia só: o site pronto, os arquivos estáticos, a pasta `public`, as `migracoes` e os 3 scripts;
   - porta **3000**;
   - **HEALTHCHECK** a cada 30 s: `GET http://127.0.0.1:3000/api/saude` (espera 20 s no início);
   - comando: `node server.js`.

O `.dockerignore` impede que `.env`, `node_modules`, `.next` e o banco do PC entrem na imagem.

## Variáveis de ambiente (Easypanel → syn-central → Environment)

| Nome | Obrigatória? | Secreta? | Para que serve | Exemplo (sem valor real) |
|---|---|---|---|---|
| `DATABASE_URL` | sim | **sim** | Endereço do banco com usuário e senha | `postgres://syn:SENHA@agenciadeia_syn-central-db:5432/syn_central?sslmode=disable` |
| `APP_SECRET_KEY` | sim | **sim** | Chave que embaralha as chaves de API no banco (32 bytes em base64, 44 caracteres). **Guardar cópia** | `xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx=` |
| `SESSION_IDLE_MINUTES` | não (padrão 30) | não | Minutos sem uso até o login expirar | `30` |
| `EVOLUTION_URL` | não | não | Endereço da Evolution | `https://evolution.syngroup.online` |
| `N8N_WEBHOOK_WHATSAPP` | não | não | Webhook do n8n para instâncias novas | `https://webhook.syngroup.online/webhook/...` |
| `EVOLUTION_API_KEY`, `TELEGRAM_BOT_TOKEN`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `N8N_URL`, `N8N_API_KEY`, `EASYPANEL_URL`, `EASYPANEL_API_TOKEN` | não | as `_KEY`/`_TOKEN` sim | Melhor cadastrar em Configurações → APIs (cifradas, com verificação). Se puser aqui, a da tela vale mais | — |
| `PORT` | **sim, na prática** | não | Porta do painel. A imagem já define 3000, mas no Easypanel o painel só respondeu depois de colocar `PORT=3000` à mão (18/11/2026). **Não apagar** | `3000` |
| `HOSTNAME`, `NODE_ENV` | — | — | **Não preencher**: a imagem já define | — |

Gerar uma `APP_SECRET_KEY`:
`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

Se faltar `DATABASE_URL` ou a `APP_SECRET_KEY` estiver errada, o painel não liga e o log mostra
`Configuração inválida — <nome>: <problema>`.

No PC, as mesmas variáveis ficam no arquivo `frontend/painel-admin/.env` (que não vai para o git).
Modelo: `.env.example`.

## App no Easypanel (`syn-central`)

| Aba | Configuração |
|---|---|
| Source | Docker Image: `ghcr.io/syndigitalbr-design/syn-painel-admin:latest`, usuário `syndigitalbr-design`, senha = token `easypanel-ghcr` |
| Environment | variáveis da tabela acima |
| Domains | `admin.syngroup.online` → porta **3000**, HTTPS ligado |
| Resources | limite de memória 512 MB |

## Como fazer deploy (publicar uma versão nova)

1. Mudança no código → commit → `git push` para a `main` (o Claude do VS Code faz).
2. Esperar o Actions ficar **verde** (3 a 5 min).
3. Se o segredo `EASYPANEL_DEPLOY_URL` existir: o Easypanel atualiza sozinho.
   Se não: Easypanel → `syn-central` → **Deploy**.
4. Conferir `https://admin.syngroup.online/api/saude` → `{"ok":true}`.

**Ligar o deploy automático (uma vez):** Easypanel → syn-central → Deployments → copiar o
**Deploy Webhook** → GitHub → syn-central → Settings → Secrets and variables → Actions →
New repository secret → nome `EASYPANEL_DEPLOY_URL`, valor = o webhook (o Matheus cola).

## Como voltar para a versão anterior (rollback)

1. GitHub → Packages → syn-painel-admin: ache a etiqueta `sha-xxxxxxx` da versão que funcionava
   (ou veja o commit em GitHub → Commits; as 7 primeiras letras do commit são o `xxxxxxx`).
2. Easypanel → syn-central → **Source**: troque `:latest` por `:sha-xxxxxxx` → **Deploy**.
3. Conferiu que voltou? Avise o Claude do VS Code para corrigir o problema no código.
4. Depois da correção, volte o Source para `:latest`.

⚠️ Se a versão nova tinha uma migration de banco, voltar a imagem **não desfaz** o banco.
Normalmente não tem problema (a versão antiga ignora colunas novas). Em caso de dúvida,
fale com o Claude antes, e tenha um backup (ver [operacao.md](operacao.md)).

## Como ver os logs

- **Painel rodando:** Easypanel → `syn-central` → **Logs** (mensagens do painel ao vivo).
- **Banco:** Easypanel → `syn-central-db` → Logs.
- **Montagem da imagem:** GitHub → syn-central → **Actions** → a execução → clique no passo.
- **O que os usuários fizeram:** dentro do painel, tela **Auditoria**.

## Criar o primeiro acesso (dono) e trocar a senha do dono

Easypanel → `syn-central` → **Console** (terminal dentro do app, já abre em `/app`):

- Conferir o banco (pode rodar quantas vezes quiser): `node conferir-banco.mjs`
  → aplica as migrations que faltarem e mostra `Migrations: 6 de 6 aplicadas`, a lista de
  tabelas e os e-mails dos acessos já criados. Não mostra senhas nem segredos.
  (As migrations também rodam sozinhas em qualquer conexão ao banco; o `/api/saude` não conecta.)
- Criar o dono (uma vez só): `node criar-admin.mjs "Matheus" syndigital.br@gmail.com`
  → o Matheus digita a senha duas vezes (não aparece na tela, mínimo 10 caracteres).
- Trocar a senha de alguém (inclusive do dono): `node redefinir-senha.mjs email@exemplo.com`.

Os demais acessos são criados pelo dono dentro do painel (Configurações → Acessos).

**Se um desses scripts der erro**, ele mostra o motivo real do Postgres (`Banco recusou: ...`,
`Código do Postgres`, `Detalhe`) e uma linha **O que fazer**. Ele **nunca** imprime os valores
enviados ao banco (resumo da senha, segredos). Os mais comuns:

| Código | Quer dizer | O que fazer |
|---|---|---|
| `23505` | Já existe um acesso com esse e-mail | `node redefinir-senha.mjs email@exemplo.com` |
| `42P01` / `42703` | Falta tabela ou coluna (migrations não rodaram) | `node conferir-banco.mjs` |
| `28P01` | Usuário ou senha do banco errados | Conferir a `DATABASE_URL` |
| `ECONNREFUSED` / `ENOTFOUND` | Não achou o banco | O `syn-central-db` está ligado? Host da `DATABASE_URL` certo? |

## Acesso do n8n ao banco

O n8n entra no banco com um usuário só dele, o **`n8n_app`**, que só pode o que está no
[contrato](../specs/contrato-n8n.md): ler a configuração e gravar contatos, conversas e
mensagens. Não lê senhas, acessos, chaves nem Auditoria, e não apaga nada (isso é testado).

**Antes:** o deploy com a migration **0007** precisa estar no ar (Console do `syn-central` →
`node conferir-banco.mjs` → "Migrations: 8 de 8 aplicadas").

**Passo a passo (o Matheus digita a senha; ela não aparece na tela nem fica salva no histórico):**

1. Easypanel → projeto `agenciadeia` → serviço **`syn-central-db`** → **Console**.
2. Entre no banco:
   ```
   psql -U syn -d syn_central
   ```
   Se pedir senha: é a do usuário `syn` (Easypanel → `syn-central-db` → **Credentials**).
   O cursor muda para `syn_central=#`.
3. Crie o usuário (sem senha ainda):
   ```sql
   CREATE ROLE n8n_app LOGIN;
   ```
4. Defina a senha **digitando** (pede duas vezes, não aparece na tela):
   ```
   \password n8n_app
   ```
   Use uma senha forte nova e guarde no gerenciador de senhas. Ela vai só para a credencial do
   n8n (passo 8).
5. Dê só as permissões necessárias (copie e cole o bloco inteiro; é o `@permissoes` de
   [contrato-n8n.sql](../specs/contrato-n8n.sql)):
   ```sql
   GRANT USAGE ON SCHEMA public TO n8n_app;
   GRANT SELECT ON clinicas, clinica_whatsapp, clinica_telegram, clinica_ia, clinica_regras, recursos_controle TO n8n_app;
   GRANT UPDATE (ligada, modo_resposta, gasto_mes_centavos) ON clinica_ia TO n8n_app;
   GRANT INSERT ON custos_ia TO n8n_app;
   GRANT SELECT, INSERT ON contatos, conversas, mensagens TO n8n_app;
   GRANT UPDATE (nome) ON contatos TO n8n_app;
   GRANT UPDATE (status, transferida, encerrada_em) ON conversas TO n8n_app;
   GRANT UPDATE (origem) ON mensagens TO n8n_app;
   GRANT INSERT ON eventos TO n8n_app;
   GRANT SELECT, INSERT ON telegram_grupos TO n8n_app;
   GRANT UPDATE (titulo, situacao, visto_em) ON telegram_grupos TO n8n_app;
   ```
   Cada linha responde `GRANT`.
6. Confira (tem que dar certo a primeira e **erro** a segunda):
   ```sql
   SET ROLE n8n_app;
   SELECT nome, whatsapp_grupo_id FROM recursos_controle;   -- mostra "SYN | Teste IA"
   SELECT email FROM admins;                                 -- ERROR: permission denied (certo!)
   RESET ROLE;
   ```
7. Saia: `\q`.
8. No n8n (Claude do navegador): Credentials → New → **Postgres**: host
   `agenciadeia_syn-central-db`, porta `5432`, banco `syn_central`, usuário `n8n_app`, a senha
   do passo 4 (o Matheus cola), SSL **desligado**. Nome sugerido: **"SYN | Banco do painel"**.

Já existia um `n8n_app` de antes? Pule os passos 3 e 4 e rode o 5 (repetir `GRANT` não faz mal).
**Criado antes de 19/11/2026** (sem o modo de resposta)? Rode só:
`GRANT UPDATE (modo_resposta) ON clinica_ia TO n8n_app;`
Errou a senha? Repita o passo 4.

## VPS, Easypanel, domínios e Cloudflare

Os dados da infraestrutura (VPS, IP, serviços, subdomínios, SSL) ficam na seção 2 do
[SYN-CONTEXTO.md](../SYN-CONTEXTO.md#2-infraestrutura). Pontos que valem para o painel:

- `admin.syngroup.online`: registro A → IP da VPS. HTTPS do Let's Encrypt pelo Easypanel.
- SSL da Cloudflare em **Full (strict)** (se ficar em "Flexible" dá loop de redirecionamento).
- **Antes de usar de verdade:** nuvem **laranja** no registro `admin` + **Cloudflare Access**:
  Zero Trust → Access → Applications → Add → Self-hosted → domínio `admin.syngroup.online` →
  regra **Allow**, Emails = syndigital.br@gmail.com + o e-mail de cada pessoa com acesso.
  Teste numa aba anônima: deve pedir o e-mail e mandar um código antes do login do painel.
- Recomendado também proteger com Access o editor do n8n (`n8n.syngroup.online`) e o manager
  da Evolution (`evolution.syngroup.online`, caminho `manager`). **Nunca** proteger
  `webhook.syngroup.online` nem o resto da Evolution (o WhatsApp e o n8n precisam chegar neles).
