# Projeto: SaaS de atendimento com IA pelo WhatsApp

Este arquivo é lido automaticamente pelo Claude em TODA conversa aberta nesta pasta.

## LEMBRETE PENDENTE (pedido do Breno, 26/11/2026)
Na **primeira resposta** da próxima conversa (com o Breno ou o Matheus), comece dizendo:
**"O Breno pediu para eu lembrar vocês:"** e liste as 8 melhorias do painel do cliente abaixo,
perguntando se começamos por elas. Depois que forem feitas (ou os sócios mandarem descartar),
apague esta seção no mesmo commit.
- **Tela de entrar:** (1) "Esqueci minha senha" discreto abaixo da senha (como a SYN cria os
  acessos, pode abrir o WhatsApp de suporte; perguntar o número); (2) olho para mostrar/ocultar
  a senha; (3) no computador, um resumo do que o cliente acompanha lá dentro (a tela já é
  dividida: marca + formulário).
- **Início:** (4) conta nova/sem histórico: esconder a variação (ex.: "↓ 100%" vermelho) até
  ter dados; (5) aviso do WhatsApp desconectado: "Clique aqui" ou botão "Conectar WhatsApp" no
  computador (hoje "Toque aqui"); (6) ordem dos avisos: WhatsApp é o passo 1; desconectado, o
  cartão da IA diz "Conecte o WhatsApp primeiro para ativar a IA"; (7) "Olá, [nome]!" no lugar
  de "Olá, bem-vindo de volta!"; (8) métricas de valor: "Horas economizadas" e "Atendimentos
  resolvidos sem humano".

## LEIA PRIMEIRO: docs/SYN-CONTEXTO.md
No começo de **toda** sessão, antes de qualquer outra coisa, leia `docs/SYN-CONTEXTO.md`.
Ele é a **fonte única da verdade** do projeto (infraestrutura, onde estão os segredos,
WhatsApp, Telegram, n8n, painel, roadmap) e tem o mapa de todos os outros documentos.
Se algo aqui ou em outro documento discordar dele, vale o SYN-CONTEXTO.
**Computador novo ou primeira vez aqui?** Leia também `docs/novo-computador.md` (ferramentas,
jeito de trabalhar, como testar e publicar, onde o projeto parou).

**Documentação junto com o código:** toda mudança importante no projeto atualiza, **no mesmo
commit**, o documento certo (`docs/SYN-CONTEXTO.md` ou um arquivo de `docs/` linkado por ele) e
ganha uma linha em `docs/CHANGELOG.md` (data, área, o que mudou, em português simples).
Nunca coloque senhas, tokens ou chaves na documentação: só diga onde estão.
Antes de enviar ao GitHub, rode `git pull` (o arquivo de contexto também é editado direto no GitHub).

## O que estamos construindo
SYN (Syngroup): atendente com IA no WhatsApp de cada clínica (odonto, estética,
fisio), no próprio número da clínica. A IA tira dúvidas, agenda, manda lembretes e
passa para humano. Cada atendimento gera relatório no Telegram. Nós controlamos tudo
por um painel admin. Plano completo: docs/planejamento.md.

## Quem trabalha aqui
- Dois sócios, Matheus e Breno, cada um com o seu Claude Pro, no mesmo projeto.
- Nenhum dos dois é programador experiente. Por isso:
  - Explique tudo em português simples, sem jargão (ou explique o jargão).
  - Quando houver uma escolha técnica, dê UMA recomendação e o motivo, não uma lista.
  - Faça o trabalho técnico você mesmo; peça aos sócios só o que só eles podem fazer
    (criar contas, pagar serviços, colar chaves, testar no celular).

## Infraestrutura (sem senhas aqui, nunca)
VPS Hostinger KVM 1 com Easypanel. Domínio na Cloudflare.
| Serviço | Endereço |
|---|---|
| Easypanel | painel.syngroup.online |
| n8n | n8n.syngroup.online |
| Evolution API (WhatsApp) | evolution.syngroup.online — instância de teste `syn-teste` |
| Webhooks | webhook.syngroup.online |
| Painel admin (a construir) | admin.syngroup.online |

## Stack
| Peça | Escolha | Status |
|---|---|---|
| Canal | Evolution API (não oficial); migrar p/ oficial ao crescer | definido |
| Orquestração | n8n self-hosted na VPS | definido |
| IA | Peça trocável; Claude × GPT por teste cego | a decidir |
| Banco | Postgres da VPS (banco próprio do painel, separado do n8n) | definido |
| Relatórios | Bot do Telegram → grupo interno + grupo da clínica | definido |
| Painel admin | Next.js + Tailwind + shadcn/ui, build no GitHub, roda no Easypanel | definido |
| Agenda | Google Agenda (conta SYN, compartilhada com a clínica) | definido |

Regras de arquitetura: o banco manda e o n8n obedece (config de cada clínica no
Postgres); IA trocável; agendas/CRMs entram por conectores; uma chave de IA da SYN
só no servidor. Detalhes em docs/planejamento.md.

Atenção: a assinatura Claude Pro serve para NÓS construirmos o sistema. O produto
em funcionamento usa a API da IA, que é cobrada à parte, por uso.

## Mapa das áreas (cada uma tem sua própria conversa)
| Comando | Área | Pasta onde mexe | Documento da área |
|---|---|---|---|
| /planejamento | Produto, roadmap, prioridades, divisão de tarefas | docs/ | docs/areas/planejamento.md |
| /melhorias | Caixa de ideias e sugestões | docs/ | docs/areas/melhorias.md |
| /whatsapp | Conexão com o WhatsApp | infra/, n8n/ (só o nó do WhatsApp) | docs/areas/whatsapp.md |
| /ia | Cérebro do atendente: prompts, tom, conhecimento | ia/ | docs/areas/ia.md |
| /n8n | Fluxos de automação | n8n/ | docs/areas/n8n.md |
| /banco | Estrutura do banco de dados | banco/ | docs/areas/banco.md |
| /relatorios | Relatórios no Telegram | n8n/ (fluxo de relatório) | docs/areas/relatorios.md |
| /frontend | Painel web do cliente e do admin | frontend/ | docs/areas/frontend.md |
| /bi | Métricas e dashboards | bi/ | docs/areas/bi.md |
| /infra | Servidor, deploy, segurança, custos | infra/ | docs/areas/infra.md |

## Regras para não dar conflito
1. Cada conversa fica na SUA área. Se o assunto for de outra área, anote em
   "Pendências para outras áreas" no documento da área certa e avise o sócio.
2. Toda decisão que afeta mais de uma área vai para docs/decisoes.md
   (data, quem decidiu, o quê, por quê). Decisão registrada lá vale para todos.
3. O banco de dados é o "contrato" entre as áreas. Só a conversa /banco muda a
   estrutura das tabelas. As outras pedem a mudança.
4. Ao terminar uma sessão, atualize a seção "Estado atual" e "Próximos passos" do
   documento da área, e salve no git (commit) com uma mensagem clara.
5. Sistema multi-cliente desde o início: cada empresa só pode ver os próprios dados.
6. NUNCA coloque senhas, tokens ou chaves de API em arquivos do projeto. Use o
   arquivo .env (que não vai para o git).
7. Nunca apague arquivos, conversas ou dados sem pedir confirmação aos sócios.
