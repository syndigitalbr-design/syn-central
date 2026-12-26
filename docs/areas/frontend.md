# Frontend (painel web)

## Objetivo
Criar o site/painel onde as empresas e nós administramos o sistema.

## O que é desta área
- Login e conta da empresa
- Telas: conversas, configurações do atendente, conexão do WhatsApp, planos
- Painel do admin (nós) para ver todos os clientes
- Visual e experiência de uso (usar a skill frontend-design)

## O que NÃO é desta área
- Cálculo das métricas (é do /bi)
- Estrutura do banco (é do /banco)

## Estado atual (03/12/2026)
- **Fluidez do painel (26/12/2026):** use `LinkRapido` (`src/components/link-rapido.tsx`) nos links de menu e de abas: carrega a tela antes do clique e guarda por 30 s (`staleTimes` no `next.config.ts`). Telas que marcam algo como lido ao abrir, ou pesadas, ficam na lista `SO_NO_CLIQUE`. Barrinha e entrada da tela: `fluidez.tsx`. Animação nova: só `transform` e `opacity`.
- **Rolagem suave (26/12/2026):** `src/components/rolagem-suave.tsx` (contas em `src/lib/rolagem.ts`) faz a roda do mouse deslizar no admin. Mais seco ou mais solto: `DESLIZE_MS`. Touchpad, toque, teclado e Mac ficam com o navegador. Animação que não para nunca só pode usar `transform` e `opacity`: a bolinha verde usava `box-shadow` e repintava a tela 75 vezes por segundo.
- **Senha certa leve (26/12/2026):** o ✓ é pintado num canvas do tamanho do cartão, o painel só é montado com o ✓ parado e a abertura usa só `transform`. Medido com o processador 4 vezes mais lento: a maior pausa durante o desenho caiu de cerca de 0,3 s para 0,03 s. Não voltar a usar SVG nem `clip-path` na tela inteira ali.
- **Login animado (26/12/2026):** a tela `/entrar` do admin tem a animação da linha elástica (digitar, errar, acertar, preenchimento automático). Código em `src/app/entrar/animacao/`; como funciona em [telas.md](../painel-admin/telas.md#entrar--login). Falta conferir com senha salva de verdade no Chrome, no Edge, no Android e no iPhone. O login do painel do cliente continua sem animação.
- **Google Agenda do próprio cliente:** botão "Conectar Google Agenda" no painel do cliente
  (Configurações → WhatsApp e canais); no admin, aba Agenda mostra a conexão, escolhe a agenda, o fuso e
  desconecta. Detalhes em [painel-admin/google-agenda-cliente.md](../painel-admin/google-agenda-cliente.md).
Painel admin, painel do cliente e site **no ar** e atualizados a cada envio ao GitHub. O que mudou
na madrugada de 02 para 03/12 (detalhes em [CHANGELOG.md](../CHANGELOG.md), dia 03/12/2026):
- Contratos (aba própria, cifrados, cliente preenche e devolve assinado), livro de gastos da IA
  (`gastos_ia`, nunca apagado), simulador fiel ao WhatsApp, diagnóstico de áudio, um login por cliente.
- Telegram saiu do painel. Busca inteligente (nichos, subnichos, clientes).
- Aparência livre (10 lugares, sinais verde/vermelho, vale nos dois temas, sem "Minhas cores N").
- Operação: agenda 0h-24h, reuniões com histórico e horas, prospecção colando números, follow-ups com
  grupos e filtros, metas prontas de um clique, pipeline mais limpo, relatórios coloridos.
- Dashboard novo (verde = bom, vermelho = ruim). Configurações → Painel do cliente edita o plano de
  cada cliente com busca. Conversas cabem na tela.
- Painel do cliente: Início mais vivo, escuro azul-marinho, Minha IA padronizada, conversas com mais
  informações, CRM colorido, relatórios com mais dados.
- Site: sem balões, sem "cravar" a rolagem, planos com cara de plano, teste grátis e rodapé escuros.
- Tarde de 03/12: aba Agenda com base completa (`clinica_agenda`, `src/lib/agenda-config.ts`, ficha
  para o cliente), dólar ao vivo (`/api/dolar`, 10 s) e 100 frases de filósofos no Início
  (`src/lib/frases-sabias.ts`), campos sem borda amarela, "Por cliente" em cartões, Cadências fora
  do menu, site com 5 conversas no topo, "Como funciona" com celular fixo, contato novo.
- Áudio da IA continua com a OpenAI (Whisper): a API do Claude não recebe áudio (só texto, imagem e PDF).

**Lembrar onde parou (09/12/2026; desde 10/12/2026 só com trabalho pela metade):** ao voltar para uma seção pelo menu, vai para a tela principal dela; só volta para a última tela guardada se ela for de criar algo (`…/nova`, `…/novo`) ou tiver rascunho não salvo (`syn-rascunho:<tela>|…`), em `trabalhoPelaMetade`. Antes: o menu (`components/navegacao.tsx`) guarda no navegador a última tela de cada seção (`syn-ultima:<seção>`, com a busca da URL) e o link leva para lá; clicar na seção em que já se está leva ao começo. Todo `Formulario` guarda rascunho do que foi digitado (`components/rascunho.ts`, chave `syn-rascunho:<tela>|<campos>|<posição>`, 7 dias; nunca senha, arquivo ou campo escondido; some ao salvar com sucesso ou em "Descartar"; `semRascunho` desliga). Editores que não usam `Formulario` (estado próprio) ainda não guardam rascunho.

## Histórico: estado em 18/11/2026
Painel admin **pronto no código**, ainda não publicado. Pasta `frontend/painel-admin`.
As 12 tarefas do plano (docs/superpowers/plans/2026-11-17-painel-admin.md) estão feitas,
com 79 testes passando e o build de produção testado.
- Login com senha + código de 2 etapas, bloqueio após 5 erros, sessão expira em 30 min.
- Clínicas: lista com sinais (WhatsApp, Telegram, IA), cadastro e abas Visão geral,
  WhatsApp (QR Code, vincular canal existente, desconectar), Telegram (chat ID, teste),
  IA (ligar/desligar, prompt, modelo, limite de gasto), Regras (horários, pausa humana,
  números ignorados), Conversas e Números.
- Servidor (saúde dos 5 serviços) e Auditoria (tudo que foi feito, inclusive falhas).
- Testado no navegador com chaves falsas. WhatsApp e Telegram reais só depois de publicar.
- Visual novo (18/11): **SYN Central**, estilo "cartoon", tema claro/escuro, hover em tudo,
  Servidor atualizando ao vivo a cada 1 s (pausa com a aba escondida; não renova o login).
- 18/11 (3): login só e-mail + senha (sem Google, sem app autenticador); tema escuro padrão
  (#111827 + roxo #211D3A); "Olá" com foto no topo do menu; Configurações (foto, nome, senha,
  tema); Dashboard com filtros de período (atalhos e datas), agrupar por dia/semana/mês, gráfico
  interativo (barras/linhas/área, comparação com período anterior), cartões com variação.
  Servidor com linha de 1 minuto (tamanho fixo). Rodar no PC: `npm run painel` (modo rápido);
  desligar: `npm run painel:desligar` (fecha o banco sem estragar).
- Banco de teste do PC (18/11, corrigido): roda na memória e salva cópia em `.dados-locais.tar`
  quando algo muda (no máx. a cada 10 s); aguenta queda à força. Antes, gravando direto na pasta,
  corrompia. Se algum dia der erro
  500 com "CREATE SCHEMA", renomeie `.dados-locais`, rode `admin:criar` e `exemplo` de novo.

## Próximos passos
1. Publicar seguindo [infra/publicar-painel.md](../../infra/publicar-painel.md)
   (sócios: GitHub, Easypanel, Cloudflare; Claude: envio do código).
2. Testar no ar: vincular `syn-teste` a uma clínica de teste e enviar teste no Telegram.
3. Fase futura: acesso da clínica para ligar e desligar a IA.

## Pendências para outras áreas
- **/n8n:** adaptar os fluxos ao [contrato](../specs/contrato-n8n.md), lendo a config do banco do painel.
- **/infra:** publicação, Cloudflare Access e backup diário (passo a passo em infra/publicar-painel.md).
