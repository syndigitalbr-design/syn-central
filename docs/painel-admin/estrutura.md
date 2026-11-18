# Painel admin: tecnologias, versões e pastas

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).
> Sem senhas, tokens ou chaves aqui.

O painel admin (nome na tela: **SYN Central**) é um site só para os sócios. Ele fica em
`frontend/painel-admin/` dentro do repositório `syndigitalbr-design/syn-central`.

## Tecnologias (e para que serve cada uma)

| Peça | Versão | Para que serve |
|---|---|---|
| Node.js | 24 (na imagem Docker e no GitHub Actions) | O "motor" que roda o site no servidor |
| Next.js | 16.4.6 | O framework do site: telas, rotas e ações dos formulários |
| React | 19.3.0 | Monta as telas |
| Tailwind CSS | 4.3.3 | As cores e o visual (classes de estilo) |
| lucide-react | 1.74.0 | Os ícones |
| Drizzle ORM | 0.45.4 | Conversa com o banco de dados e roda as migrations |
| drizzle-kit | 0.31.11 | Gera os arquivos de migration quando o banco muda |
| pg | 8.23.1 | Conexão com o Postgres de verdade (no servidor) |
| PGlite | 0.5.16 | Um Postgres "de bolso" usado só no PC e nos testes |
| zod | 4.6.7 | Confere se os dados dos formulários e do `.env` estão certos |
| @anthropic-ai/sdk | 1.10.0 | Só para conferir se a chave da Anthropic (Claude) é válida |
| Vitest | 5.1.0 | Roda os testes automáticos (140 hoje) |
| TypeScript | 5 | Confere erros no código antes de rodar |

Configurações importantes em `next.config.ts`:
- `output: "standalone"`: o build gera uma pasta enxuta que roda sozinha no Docker.
- `devIndicators: false`: esconde o botão "N" do Next.
- Não usamos o cache de páginas do Next: tudo depende do login e é montado na hora.

## Pastas

```
frontend/painel-admin/
├── Dockerfile              receita da imagem Docker (ver deploy.md)
├── drizzle.config.ts       onde ficam schema e migrations
├── migracoes/              migrations SQL do banco (0000 a 0005) — ver banco.md
├── public/                 arquivos estáticos (vazia por enquanto, tem um .gitkeep)
├── scripts/
│   ├── criar-admin.ts      cria um acesso pelo terminal (vira criar-admin.mjs na imagem)
│   ├── redefinir-senha.ts  troca a senha de alguém pelo terminal (redefinir-senha.mjs)
│   ├── exemplo.ts          enche o banco do PC com dados de exemplo
│   └── sondar-easypanel.ts mostra o formato das respostas do Easypanel (só para desenvolver)
└── src/
    ├── proxy.ts            "porteiro": sem cookie de login, manda para /entrar
    ├── app/                telas e rotas (ver telas.md e rotas-api.md)
    │   ├── entrar/         tela de login
    │   ├── (painel)/       todas as telas que exigem login
    │   └── api/            rotas de API (saude, servidor, servidor/uso, presenca, ao-vivo, local/desligar)
    ├── components/         peças de tela reaproveitadas (botões, abas, gaveta do celular…)
    ├── db/
    │   ├── schema.ts       a definição de TODAS as tabelas (fonte da verdade do banco)
    │   ├── index.ts        abre o banco e roda as migrations
    │   └── teste.ts        banco em memória para os testes
    └── lib/                as regras do sistema (sem tela)
        ├── auth/           login, sessão, dono e acessos, quem está online
        ├── seguranca/      criptografia (cripto.ts), senha (senha.ts), totp.ts (não usado)
        ├── integracoes/    Evolution, Telegram, Easypanel, chaves de API e verificação
        ├── clinicas.ts, whatsapp.ts, telegram.ts, ia.ts, regras.ts
        ├── conversas.ts, metricas.ts
        ├── crm.ts, financeiro.ts, periodo.ts
        ├── cores.ts, tema.ts   cores do painel
        ├── saude.ts            lista de serviços da SYN e teste "está no ar?"
        ├── ao-vivo.ts          avisos ao vivo: repassa cada mudança para todas as telas abertas
        ├── acoes.ts            catálogo das ações: frase e cor de cada aviso (ação nova → acrescente aqui)
        ├── auditoria.ts        grava o histórico de ações
        └── env.ts              lê e confere as variáveis de ambiente
```

Cada arquivo de regra tem um arquivo de teste ao lado (`*.test.ts`).

## Comandos (rodar dentro de `frontend/painel-admin`)

| Comando | O que faz |
|---|---|
| `npm run painel` | Monta e liga o painel no PC em http://localhost:3000 (usa o banco do PC) |
| `npm run painel:desligar` | Desliga o painel do PC salvando o banco direitinho |
| `npm run dev` | Modo de desenvolvimento (recarrega sozinho a cada mudança) |
| `npm test` | Roda os 140 testes |
| `npx next typegen && npx tsc --noEmit` | Confere erros de tipo |
| `npm run lint` | Confere o estilo do código |
| `npm run db:gerar` | Gera uma migration nova depois de mudar `src/db/schema.ts` |
| `npm run admin:criar -- "Nome" email` | Cria um acesso no banco do PC |
| `npm run admin:senha -- email` | Troca a senha de alguém no banco do PC |
| `npm run exemplo` | Coloca dados de exemplo no banco do PC |

## Banco no PC (só para desenvolver)

No PC o painel usa o PGlite, um Postgres que roda dentro do próprio Node, configurado no
`.env` com `DATABASE_URL=pglite://./.dados-locais`. Os dados ficam em `.dados-locais.tar`
(cópia salva a cada mudança, no máximo uma vez a cada 10 segundos). Esse arquivo e o `.env`
**não vão para o git**. Sempre desligue com `npm run painel:desligar` para não perder nada.
