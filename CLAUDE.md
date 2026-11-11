# Projeto: SaaS de atendimento com IA pelo WhatsApp

Este arquivo é lido automaticamente pelo Claude em TODA conversa aberta nesta pasta.

## O que estamos construindo
Um SaaS que coloca um atendente com IA no WhatsApp de qualquer empresa.
A IA responde os clientes da empresa, cada conversa fica registrada, um relatório
de cada atendimento cai num grupo do Telegram, e o cliente tem um painel com
métricas (BI).

## Quem trabalha aqui
- Dois sócios, cada um com o seu Claude Pro, trabalhando no mesmo projeto.
- Nenhum dos dois é programador experiente. Por isso:
  - Explique tudo em português simples, sem jargão (ou explique o jargão).
  - Quando houver uma escolha técnica, dê UMA recomendação e o motivo, não uma lista.
  - Faça o trabalho técnico você mesmo; peça aos sócios só o que só eles podem fazer
    (criar contas, pagar serviços, colar chaves, testar no celular).

## Stack proposta (confirmar em /planejamento antes de construir)
| Peça | Proposta | Status |
|---|---|---|
| Canal | WhatsApp (API oficial da Meta ou provedor não oficial) | a decidir em /whatsapp |
| Orquestração | n8n (self-hosted em servidor próprio) | definido pelos sócios |
| IA | API da Anthropic (Claude) | definido pelos sócios |
| Banco de dados | Supabase (Postgres) | proposta |
| Relatórios | Bot do Telegram enviando para grupo | definido pelos sócios |
| Painel / BI | Frontend web (ex.: Next.js) | proposta |

Atenção: a assinatura Claude Pro serve para NÓS construirmos o sistema. O produto
em funcionamento usa a API da Anthropic, que é cobrada à parte, por uso.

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
