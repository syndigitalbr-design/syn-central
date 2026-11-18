# Painel admin SYN

A central de controle da SYN: clínicas, WhatsApp (Evolution), Telegram, IA, regras,
conversas, números, saúde do servidor e auditoria. Só para Matheus e Breno.

- Desenho: [docs/specs/2026-11-17-painel-admin.md](../../docs/specs/2026-11-17-painel-admin.md)
- Contrato com o n8n: [docs/specs/contrato-n8n.md](../../docs/specs/contrato-n8n.md)
- Como publicar: [infra/publicar-painel.md](../../infra/publicar-painel.md)

## Abrir no seu PC (para testar)

No VS Code: **Terminal → Novo Terminal** e rode:

```
cd frontend/painel-admin
npm install
npm run dev
```

Abra http://localhost:3000. O banco de teste fica na pasta `.dados-locais`, só no seu PC.

Na primeira vez, copie `.env.example` para `.env` e crie um acesso de teste:

```
npm run admin:criar -- "Seu nome" seu@email.com
```

Escaneie o QR Code com o app autenticador do celular.

Com as chaves falsas do `.env`, as telas do WhatsApp e do Telegram mostram erro.
Isso é esperado: elas só funcionam com as chaves reais, no servidor.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Liga o painel no PC |
| `npm test` | Roda os testes automáticos |
| `npm run build` | Monta a versão de produção |
| `npm run admin:criar -- "Nome" email` | Cria um acesso (senha + código de 2 etapas) |
| `npm run exemplo` | Põe uma clínica de exemplo com conversas no banco de teste do PC (com o painel desligado) |
| `npm run db:gerar` | Gera migração depois de mudar `src/db/schema.ts` (só a área /banco) |

## Onde está cada coisa

| Pasta | O quê |
|---|---|
| `src/app/entrar` | Tela de login (senha, depois código) |
| `src/app/(painel)` | Telas com login: clínicas e abas, servidor, auditoria |
| `src/lib` | Regras de negócio (cada uma com seu `.test.ts`) |
| `src/lib/integracoes` | Conversa com Evolution e Telegram (só pelo servidor) |
| `src/lib/auth` | Login, sessão, bloqueio por tentativas |
| `src/db` | Estrutura do banco; `migracoes/` tem o SQL gerado |
| `scripts/criar-admin.ts` | Script de criar acesso |
