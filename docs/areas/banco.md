# Banco de dados

## Objetivo
Ser a fonte única dos dados, organizada para muitos clientes ao mesmo tempo.

## O que é desta área
- Tabelas: empresas, usuários, contatos, conversas, mensagens, relatórios etc.
- Separação de dados por empresa (multi-cliente, segurança por linha)
- Scripts de criação/alteração das tabelas na pasta banco/
- Documentar aqui cada tabela e o que ela guarda (as outras áreas leem daqui)

## O que NÃO é desta área
- Telas e gráficos (são do /frontend e /bi)

## Estado atual (18/11/2026)
O banco do painel admin foi criado pela conversa /frontend, a pedido do Matheus.
- Estrutura: `frontend/painel-admin/src/db/schema.ts`.
- Migrações (o SQL que cria e altera as tabelas): `frontend/painel-admin/migracoes/`. O painel aplica sozinho ao ligar.
- Tabelas: admins, sessoes, clinicas (+ mensalidade), clinica_whatsapp, clinica_telegram,
  clinica_ia, clinica_regras, contatos, conversas, mensagens, eventos, auditoria,
  custos_ia (custo de cada resposta da IA) e lancamentos (receitas e despesas da SYN).
- clinica_whatsapp guarda também foto, número e nome do perfil do WhatsApp conectado
  (atualizados sozinhos pela Evolution a cada 6 h; migração 0003).
- `contatos.email` (migração 0055, 04/12/2026): o e-mail que a pessoa deu à IA ao marcar (vai como convite no Google).
- Limites dos planos (04/12/2026, sem migração): `eventos.tipo` ganhou `limite_plano` (a IA barrou uma pessoa pelo limite;
  dados: motivo, usados, limite, plano). Os números ficam em `preferencias` (chave `limites.planos` e `limites.cliente:<id>`).
- O que o n8n lê e grava está em [docs/specs/contrato-n8n.md](../specs/contrato-n8n.md).

## Próximos passos
- Revisar a estrutura numa conversa /banco antes de ter clínicas reais (índices, retenção de mensagens, LGPD).

## Pendências para outras áreas
- (nenhuma)
