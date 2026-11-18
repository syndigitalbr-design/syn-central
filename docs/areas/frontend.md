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

## Estado atual (18/11/2026)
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
- 18/11 (2): cores da marca, Dashboard (dinheiro do mês, lucro 12 meses, despesas por tipo,
  clínicas, atendimento) + Lançamentos, mensalidade na clínica, Entrar com Google com foto e "Olá".
  Falta criar a chave do Google (infra/publicar-painel.md, Parte 4.1).
- Banco de teste do PC: é embutido e corrompe se o painel for derrubado à força. Se der erro
  500 com "CREATE SCHEMA", renomeie `.dados-locais`, rode `admin:criar` e `exemplo` de novo.

## Próximos passos
1. Publicar seguindo [infra/publicar-painel.md](../../infra/publicar-painel.md)
   (sócios: GitHub, Easypanel, Cloudflare; Claude: envio do código).
2. Testar no ar: vincular `syn-teste` a uma clínica de teste e enviar teste no Telegram.
3. Fase futura: acesso da clínica para ligar e desligar a IA.

## Pendências para outras áreas
- **/n8n:** adaptar os fluxos ao [contrato](../specs/contrato-n8n.md), lendo a config do banco do painel.
- **/infra:** publicação, Cloudflare Access e backup diário (passo a passo em infra/publicar-painel.md).
