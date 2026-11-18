# Fluxos n8n

## Objetivo
Montar e manter os fluxos que fazem o sistema funcionar.

## O que é desta área
- Fluxo principal: recebe mensagem → identifica empresa → chama IA → responde → salva
- Fluxos auxiliares (erros, reprocessamento, avisos)
- Guardar o export (JSON) de cada fluxo em n8n/workflows, com nome claro
- Tratamento de erros e alertas

## O que NÃO é desta área
- Texto dos prompts (é do /ia)
- Estrutura das tabelas (é do /banco)
- Conteúdo do relatório do Telegram (é do /relatorios)

## Estado atual
Fluxos WF 01, 01b e 02 rodando no servidor (grupo de teste → relatório no Telegram, IA desligada).
Os exports ainda não estão em n8n/workflows.

## Próximos passos
- **Pedido do /frontend (18/11):** adaptar o fluxo principal ao contrato
  [docs/specs/contrato-n8n.md](../specs/contrato-n8n.md): ler a config da clínica pelo nome da
  instância no banco do painel e gravar contatos, conversas, mensagens e eventos lá.
  Isso só faz sentido depois que o painel estiver publicado com o banco de produção.
- Exportar os fluxos atuais para n8n/workflows (ou ligar o n8n MCP).

## Pendências para outras áreas
- (nenhuma)
