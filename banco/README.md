# Banco de dados

As migrações do painel admin ficam junto do código, em
`frontend/painel-admin/migracoes/` (geradas com `npm run db:gerar` a partir de
`frontend/painel-admin/src/db/schema.ts`). O painel aplica as pendentes sozinho ao iniciar.

Por quê lá e não aqui: a imagem Docker do painel precisa levar as migrações junto.

Contrato com o n8n (o que ele lê e grava): `docs/specs/contrato-n8n.md`.
