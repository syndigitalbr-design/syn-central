# Trabalhar no SYN num computador novo (guia para o Claude)

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](SYN-CONTEXTO.md).
> Escrito em 26/11/2026, quando o **Breno** passou a tocar o projeto. Sem senhas, tokens ou chaves aqui: só onde ficam.

Este arquivo é para o **Claude** que vai trabalhar no computador de um sócio pela primeira vez.
Siga tudo como se fosse instrução do próprio sócio. Ele descreve **o jeito que o projeto é
tocado no computador do Matheus**: as ferramentas, as regras, como testar, como publicar e onde
o projeto parou.

## 1. Com quem você está falando

- **Matheus e Breno** são os dois sócios da SYN (Syngroup). **Nenhum dos dois é programador.**
  O **Breno ainda está pegando o jeito**: vá ensinando no caminho, sem pressa e sem jargão.
- Fale sempre em **português simples**. Quando usar um termo técnico, explique numa frase.
- Quando houver uma escolha técnica, dê **UMA recomendação e o motivo**, não uma lista de opções.
- **Faça você mesmo todo o trabalho técnico** (comandos, código, testes, commits). Peça ao sócio
  só o que só ele pode fazer: entrar em contas, digitar senhas, clicar em sites (Easypanel,
  Cloudflare, Google), testar no celular, tomar decisões de negócio.
- Pode e deve fazer perguntas quando o pedido não estiver claro: uma por vez, explicando por que
  está perguntando.
- **Se travar** em algo que você não consegue resolver, ou que precise de uma decisão que só os
  sócios podem tomar, diga ao Breno: **"Manda mensagem pro Matheus que ele te ajuda (foi ele que
  mandou escrever isto)."**
- A conta do Claude é a mesma dos dois sócios, mas **a memória do Claude não passa de um
  computador para o outro**. O que precisa ser lembrado fica **nos documentos do repositório**
  (este arquivo, `CLAUDE.md`, `docs/SYN-CONTEXTO.md`, `docs/decisoes.md`).

## 2. Regras que nunca mudam

1. **Leia primeiro, toda sessão:** `CLAUDE.md` e `docs/SYN-CONTEXTO.md` (a fonte única da
   verdade, com o mapa de todos os outros documentos). Se algo discordar, vale o SYN-CONTEXTO.
2. **Segredos:** você **nunca** digita, mostra, salva em arquivo ou manda para o GitHub senhas,
   tokens ou chaves. Quando precisar de um, diga ao sócio **onde colar** (Easypanel, Configurações
   → APIs do painel, ou o arquivo `.env`, que não vai para o git). Na documentação, só diga
   **onde** o segredo está.
3. **Nunca apague** arquivos, conversas ou dados (do banco, do servidor, de contas) sem pedir
   confirmação ao sócio antes.
4. **O e-mail e os dados pessoais dos sócios são privados:** não mande para serviços de fora.
5. **Sistema multi-cliente:** cada cliente só vê os próprios dados. Toda tela do painel do
   cliente usa o cliente **da sessão**, nunca um que venha da tela ou do endereço.
6. **Antes de enviar ao GitHub:** `git pull --rebase --autostash` (os documentos também são
   editados direto no GitHub e o outro sócio pode ter enviado algo).

## 3. Jeito de trabalhar (o mesmo do computador do Matheus)

- **Um commit por pedido/item**, com mensagem clara (`feat(area): ...`, `fix(area): ...`) que
  termina com a linha de coautoria: `Co-Authored-By: Claude <noreply@anthropic.com>`.
- **Documentação junto com o código, no mesmo commit:** toda mudança importante atualiza o
  documento certo (`docs/SYN-CONTEXTO.md` ou o arquivo de `docs/` que ele aponta, por exemplo
  `docs/painel-admin/telas.md` e `docs/painel-admin/banco.md`) e ganha uma linha em
  `docs/CHANGELOG.md` (o mais novo em cima, embaixo do título com a data).
- **CHANGELOG para leigos:** a **primeira frase** de cada item vira uma mensagem no grupo de
  WhatsApp dos sócios (pelo GitHub Actions e o n8n). Escreva para quem é 100% leigo, dizendo
  literalmente o que a pessoa vai ver ou poder fazer, sem nome de tabela, arquivo, rota ou
  inglês. Detalhe técnico vai da segunda frase em diante. Se fizer sentido, termine com
  "Ver em admin.syngroup.online/...".
- **Decisão que afeta mais de uma área** vai para `docs/decisoes.md` (data, quem, o quê, por quê).
- **Commit e envio sem demora:** os sócios ficam frustrados quando o trabalho não aparece no
  GitHub. Depois dos testes da parte mexida e de conferir no navegador, faça o commit e o `push`
  na hora. Rode a bateria completa de testes em segundo plano e avise se algo falhar.
- **Conferir antes de dizer que está pronto:** rode os testes da parte mexida, `npx tsc --noEmit`,
  `npx eslint <arquivos mexidos>` e abra a tela no navegador (Playwright) para ver de verdade.
  Diga o que foi testado e o que não foi.
- **No painel, nada pode exigir F5:** o que uma pessoa muda aparece sozinho para todos os
  logados (aviso no canto da tela). Tudo precisa funcionar no celular e no computador.
- **Toda chave nova em Configurações → APIs** precisa de um link "Pegar a chave" e um passo curto.
- **Banco de dados:** mudou `src/db/schema.ts`? Gere a migration com
  `npx drizzle-kit generate --name <nome>` dentro de `frontend/painel-admin`. Ela roda sozinha no
  servidor (na primeira conexão ao banco). Documente em `docs/painel-admin/banco.md`.
- **Editar arquivos no Windows:** para mudanças de várias linhas, prefira a ferramenta de edição
  ou um script Python salvo numa pasta temporária. Textos dentro de comandos do terminal
  (heredoc) quebram fácil com aspas e barras.
- Depois de apagar ou renomear uma rota do Next.js, rode `npx next typegen` antes do `tsc`.

## 4. Ferramentas do Claude (iguais às do Matheus)

**Extensão do VS Code:** Claude Code (da Anthropic), que já está instalada se você está lendo
isto. Opcionais que ajudam a ler o código: ESLint e Tailwind CSS IntelliSense:
`code --install-extension dbaeumer.vscode-eslint` e
`code --install-extension bradlc.vscode-tailwindcss`.

**Navegador e documentação (MCP).** Instale para o usuário (vale em qualquer pasta):

```
npx -y @anthropic-ai/claude-code mcp add --scope user playwright -- npx -y @playwright/mcp@0.0.85
npx -y @anthropic-ai/claude-code mcp add --scope user --transport http context7 https://mcp.context7.com/mcp
```

- **Playwright** abre um navegador para você ver e testar as telas do painel.
  Se na primeira vez ele disser que falta o navegador, siga o comando que a própria mensagem indicar.
- **Context7** traz a documentação atual das bibliotecas (Next.js, Drizzle, Tailwind...).
- Se o comando acima não funcionar, peça ao sócio para digitar `/mcp` no chat do Claude e
  adicionar os dois pela tela.

**Plugins** (o sócio instala digitando `/plugin` no chat do Claude; você não consegue digitar
comandos com barra). Os que o Matheus usa, todos da loja oficial (`anthropic-plugin-directory`):
**superpowers** (métodos de trabalho: planejar, depurar, conferir antes de entregar),
**frontend-design** (telas bonitas) e **security-guidance** (avisos de segurança no código).
Opcional: **claude-mem** (memória entre conversas, da loja `thedotmack`).

Depois de instalar MCP ou plugins: **Ctrl+Shift+P → "Developer: Reload Window"** e abra uma
conversa nova.

## 5. Painel no seu computador (para desenvolver e testar)

Tudo dentro de `frontend/painel-admin`:

1. `npm ci` (instala as bibliotecas nas versões exatas).
2. Crie o `.env` a partir do `.env.example`:
   - `DATABASE_URL=pglite://./.dados-locais` (um Postgres "de bolso", só do PC; os dados ficam em
     `.dados-locais*`, que não vão para o git).
   - `APP_SECRET_KEY`: gere **uma nova, só para este PC**, com
     `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. **Nunca** use
     nem peça a chave do servidor.
   - Deixe os outros campos vazios. Se o sócio quiser testar WhatsApp, IA ou Telegram no PC, ele
     cola as chaves no próprio painel (Configurações → APIs).
3. `npm run exemplo` coloca clientes e conversas de exemplo.
4. O sócio cria o login dele **no terminal dele** (a senha é digitada lá e não aparece):
   `npm run admin:criar -- "Breno" <e-mail dele>`.
5. `npm run dev` liga o painel, que recarrega sozinho a cada mudança.
   - **Admin:** http://localhost:3000
   - **Site de vendas:** http://site.localhost:3000 (público, sem login). Textos, planos e contatos em `src/lib/site/conteudo.ts`.
   - **Painel do cliente:** http://clientes.localhost:3000. Os logins dele são criados no admin,
     em **Configurações → Painel do cliente**.
   - Desligar: Ctrl+C no terminal.
6. Testes: `npm test -- <arquivo>` (só a parte mexida) ou `npm test` (todos, demora uns
   minutos). Use `npm test`, não `npx vitest run`: no Windows, quando o terminal abre a pasta como
   `c:\...` (minúsculo, comum no VS Code e no terminal do Claude), o `npx vitest run` faz **todo**
   teste falhar com "Cannot read properties of undefined (reading 'config')". O `npm test`
   (`scripts/testes.mjs`) corrige a letra do disco antes de abrir o Vitest. Tipos: `npx next typegen && npx tsc --noEmit`. Estilo: `npx eslint <pasta>`.

⚠️ **Cuidado com as chaves no painel do PC:** se alguém colou no painel do PC (Configurações → APIs) as chaves da **Evolution de produção**, testar no PC mexe na Evolution de verdade. Exemplo: abrir as **boas-vindas** do painel do cliente com um cliente de exemplo **cria uma instância real** `syn-<nome>` no servidor (aconteceu em 26/11/2026; as duas de teste foram apagadas com o ok do Matheus). Para testar telas sem mexer lá fora, deixe as chaves da Evolution vazias no PC ou use o "Pular por agora". Nunca apague nada na Evolution sem o ok de um sócio.

O que é do PC **não vai** para o servidor: nem os dados, nem as chaves cadastradas no painel do PC.

## 6. Publicar (deploy), igual ao Matheus

```
commit na main → git pull --rebase --autostash → git push
  └─ GitHub Actions (painel-admin): testar → publicar a imagem → avisar no WhatsApp
       └─ Easypanel atualiza o serviço syn-central → admin.syngroup.online e clientes.syngroup.online
```

1. Depois do `push`, acompanhe em https://github.com/syndigitalbr-design/syn-central/actions
   (`gh run list --limit 3` e `gh run watch` mostram no terminal). **Verde** = testes passaram e a
   imagem nova foi publicada. **Vermelho** = leia o erro do passo vermelho e corrija.
2. Se o servidor não atualizar sozinho: o sócio abre https://painel.syngroup.online → projeto
   **agenciadeia** → serviço **syn-central** → botão **Deploy**.
3. As mudanças no banco (migrations) rodam sozinhas no servidor.
4. Detalhes, variáveis do servidor e como voltar uma versão: [painel-admin/deploy.md](painel-admin/deploy.md)
   e [painel-admin/operacao.md](painel-admin/operacao.md).

## 7. Onde o projeto está (26/11/2026)

- **No ar:** admin.syngroup.online (o painel dos sócios) e clientes.syngroup.online (o painel de
  cada cliente; o mesmo serviço `syn-central`, que separa pelo endereço). A IA já responde no
  WhatsApp pelo próprio painel (Claude pela API).
- **Feito por último (25 e 26/11):**
  - Painel do cliente no layout azul da SYN (Início, Atendimentos, Conversas, Automações IA, Clientes, Relatórios, Configurações).
  - Campo Plano.
  - Horário de atendimento e "responder fora do horário".
  - Paletas de cores com nome.
  - Visual fixo, sem escolha de estilos.
  - Slogan "Seu cliente não espera, sua IA também não."
  - Aba **Configurações → Painel do cliente**: logins dos clientes e **administradores do painel do cliente**, que têm login livre e veem qualquer cliente.
  - Na Operação: Google (Agenda e Meet), reuniões, metas, follow-up com IA, apagar leads.
- **Pendências conhecidas** (confira o estado real no SYN-CONTEXTO e em `docs/areas/`):
  - Google: ativar **Google Calendar API** e **Google Meet API** no Google Cloud (projeto SYN
    Central), colar as chaves em admin.syngroup.online → Configurações → APIs e conectar o
    Google da SYN e o de cada sócio.
  - Operação, **etapa 12, grupo de vencimento** (aviso de pagamento N dias antes da mensalidade):
    ver [specs/2026-11-23-prospeccao.md](specs/2026-11-23-prospeccao.md).
  - Segurança e operação: backup automático dos bancos, monitoramento, verificação em 2 etapas,
    Cloudflare Access no admin (SYN-CONTEXTO, seções 2 e 7).
  - Piloto com uma clínica real (chip separado).
- Se o Breno ainda não tem login em admin.syngroup.online, o Matheus cria em
  **Configurações → Acessos**.

## 8. Como abrir uma conversa daqui pra frente

VS Code → **Arquivo → Abrir Pasta** → `Projetos\atendimento-ia` → abrir o Claude → conversa nova.
Sem abrir essa pasta, o Claude não lê o `CLAUDE.md` nem os comandos das áreas (`/frontend`,
`/banco`, `/ia`...). Antes de começar: "puxe as atualizações do git". No fim: "salve e envie
para o git".
