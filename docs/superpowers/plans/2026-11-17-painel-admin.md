# Painel Admin SYN — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Painel admin (Matheus e Breno) para gerenciar clínicas, WhatsApp (Evolution), Telegram, IA, regras, conversas e números, publicado em `admin.syngroup.online`.

**Architecture:** Next.js (App Router) com toda a lógica no servidor (Server Actions + route handlers). Postgres via Drizzle; em testes/dev local usa PGlite (Postgres embutido). Chaves globais em variáveis de ambiente; o navegador nunca fala com Evolution/Telegram/n8n. Build da imagem Docker no GitHub Actions; Easypanel só roda.

**Tech Stack:** Next.js 16.4.6, React, TypeScript, Tailwind + shadcn/ui, Drizzle ORM 0.45.4 / drizzle-kit 0.31.11, pg 8.23.1, @electric-sql/pglite 0.5.16, zod 4.6.7, vitest 5.1.0, Playwright (e2e).

**Spec:** `docs/specs/2026-11-17-painel-admin.md`

## Global Constraints
- Código em `frontend/painel-admin/`. Textos da interface em português do Brasil.
- Nenhum segredo em arquivo versionado; `.env.example` lista os nomes, `.env` fica fora do git.
- Variáveis: `DATABASE_URL`, `APP_SECRET_KEY` (32 bytes base64, AES-256-GCM), `EVOLUTION_URL`, `EVOLUTION_API_KEY`, `TELEGRAM_BOT_TOKEN`, `SESSION_IDLE_MINUTES` (padrão 30).
- Sem dependências nativas (Node 26 no PC não tem binários prontos): hash de senha com `crypto.scrypt`, TOTP e AES com `node:crypto`.
- Login: senha + TOTP (RFC 6238, 6 dígitos, passo 30 s, janela ±1). 5 senhas erradas → bloqueio 15 min. Sessão expira após `SESSION_IDLE_MINUTES` sem uso.
- Cookie de sessão: `httpOnly`, `sameSite=strict`, `secure` em produção; no banco só o hash SHA-256 do token.
- Toda ação que altera dados grava em `auditoria` (inclusive falhas).
- Só 2 admins, criados por script (`npm run admin:criar`), sem tela de cadastro.
- Chamadas externas (Evolution, Telegram) com timeout de 10 s; erro vira mensagem na tela, nunca tela quebrada.

## Review Focus
1. Evolution fora do ar / timeout → aba WhatsApp mostra "Evolution indisponível" e status vermelho (teste no Task 7).
2. Nome de clínica com acento/espaço/duplicado → nome de instância Evolution vira slug único `syn-<slug>` (teste no Task 6).
3. Chat ID do Telegram negativo (`-100…`) aceito; texto não numérico rejeitado (teste no Task 8).
4. Números ignorados em formatos variados (`(11) 9 9999-9999`, `+55…`) normalizados para só dígitos com DDI 55 (teste no Task 9).
5. Código TOTP reaproveitado na mesma janela é rejeitado (anti-replay) (teste no Task 4).

---

### Task 1: Base do projeto
**Files:** Create `frontend/painel-admin/` (create-next-app, TS, Tailwind, App Router, `src/`), `vitest.config.ts`, `.env.example`, `src/lib/env.ts`; atalho na Área de Trabalho.
**Interfaces:** Produces `env` (objeto validado por zod com as variáveis da Global Constraints; em teste aceita valores fake).
- [ ] Scaffold com create-next-app; adicionar vitest; `npm test` roda.
- [ ] Teste `env.test.ts`: falta `APP_SECRET_KEY` → lança erro com o nome da variável.
- [ ] Implementar `src/lib/env.ts`; teste passa; `npm run build` passa.
- [ ] Commit.

### Task 2: Criptografia e senhas
**Files:** `src/lib/seguranca/cripto.ts`, `senha.ts`, `totp.ts` + testes.
**Interfaces:** Produces `cifrar(texto: string): string`, `decifrar(cifra: string): string` (formato `v1:<iv>:<tag>:<dados>` base64); `hashSenha(s: string): Promise<string>`, `verificarSenha(s: string, hash: string): Promise<boolean>`; `gerarSegredoTotp(): string` (base32), `codigoTotp(segredo: string, quando: number): string`, `verificarTotp(segredo: string, codigo: string, agora: number): number | null` (retorna o contador aceito), `urlOtpauth(segredo: string, conta: string): string`.
- [ ] Testes: ida e volta de cifra; cifra adulterada lança erro; senha certa/errada; TOTP com vetores do RFC 6238 (segredo ASCII `12345678901234567890`, T=59 → `287082`, T=1111111109 → `081804`); janela ±1 aceita, ±2 rejeita.
- [ ] Implementar; testes passam; commit.

### Task 3: Banco
**Files:** `src/db/schema.ts`, `src/db/index.ts`, `drizzle.config.ts`, `banco/` (migrações geradas), `src/db/teste.ts`.
**Interfaces:** Produces `db` (Drizzle; `pg` se `DATABASE_URL` começa com `postgres`, PGlite se `pglite://<pasta>` ou memória em teste), `criarDbTeste(): Promise<Db>` (PGlite em memória com migrações aplicadas). Tabelas da spec: `admins` (id, nome, email único, senha_hash, totp_segredo_cifrado, ultimo_totp_contador, falhas_login, bloqueado_ate), `sessoes` (id, admin_id, token_hash, criada_em, ultimo_uso), `clinicas` (id, nome, slug único, nicho, responsavel, telefone, status, criada_em), `clinica_whatsapp` (clinica_id pk, instancia único, status, atualizado_em), `clinica_telegram` (clinica_id pk, chat_id text, link), `clinica_ia` (clinica_id pk, ligada bool, prompt text, modelo, limite_mensal_centavos, gasto_mes_centavos), `clinica_regras` (clinica_id pk, horarios jsonb, numeros_ignorados text[], pausa_humana_minutos int padrão 120), `contatos`, `conversas`, `mensagens`, `eventos`, `auditoria` (id, admin_id, acao, alvo, antes jsonb, depois jsonb, sucesso bool, criado_em).
- [ ] Teste: `criarDbTeste()` cria clínica e lê de volta; `slug` duplicado lança erro.
- [ ] Implementar schema + gerar migração; testes passam; commit.

### Task 4: Autenticação
**Files:** `src/lib/auth/*.ts`, `src/middleware.ts`, `scripts/criar-admin.ts`, `src/lib/auditoria.ts`.
**Interfaces:** Consumes Task 2/3. Produces `registrarAuditoria(db, { adminId, acao, alvo, antes?, depois?, sucesso })`; `entrarComSenha(db, email, senha, agora) → { ok: true, pendente2fa: string } | { ok: false, motivo: 'invalido' | 'bloqueado' }`; `confirmar2fa(db, pendente, codigo, agora) → { ok: true, token } | { ok: false }`; `sessaoAtual(db, token, agora) → Admin | null`; `sair(db, token)`.
- [ ] Testes: login certo + TOTP certo cria sessão; 5 senhas erradas → `bloqueado` por 15 min e volta após; TOTP reutilizado rejeitado; sessão ociosa > `SESSION_IDLE_MINUTES` expira; toda tentativa grava auditoria.
- [ ] Implementar; middleware redireciona não logado para `/entrar`; script `admin:criar` imprime a URL otpauth para cadastrar no app autenticador; commit.

### Task 5: Visual base (usar skill frontend-design)
**Files:** `src/app/(painel)/layout.tsx` (barra lateral: Servidor, Clínicas, Auditoria, Sair), `src/app/entrar/page.tsx` (senha → código), componentes shadcn.
- [ ] Playwright: sem login abre `/clinicas` → vai para `/entrar`; login completo chega em `/clinicas`.
- [ ] Implementar; commit.

### Task 6: Clínicas
**Files:** `src/app/(painel)/clinicas/*`, `src/lib/clinicas.ts`.
**Interfaces:** Produces `gerarSlug(nome: string, existentes: string[]): string`, `criarClinica(db, adminId, dados)`, `listarClinicas(db)`, `obterClinica(db, id)`.
- [ ] Testes: `gerarSlug("Clínica São José", [])` → `clinica-sao-jose`; com existente → `clinica-sao-jose-2`; criar grava auditoria e cria linhas vazias de whatsapp/telegram/ia/regras.
- [ ] Implementar lista + "Nova clínica" + página com abas; commit.

### Task 7: WhatsApp (Evolution)
**Files:** `src/lib/integracoes/evolution.ts`, aba `whatsapp`.
**Interfaces:** Produces `evolution.criarInstancia(nome)`, `evolution.qrCode(nome) → { base64 } `, `evolution.status(nome) → 'conectado' | 'desconectado' | 'conectando'`, `evolution.desconectar(nome)`; todas com timeout 10 s e erro tipado `IntegracaoIndisponivel`.
- [ ] Testes (fetch simulado): status `open` → `conectado`; timeout → `IntegracaoIndisponivel`; header `apikey` enviado, nunca exposto ao cliente.
- [ ] Implementar aba: criar instância `syn-<slug>`, QR com atualização a cada 20 s até conectar, reconectar, desconectar (com confirmação); commit.

### Task 8: Telegram
**Files:** `src/lib/integracoes/telegram.ts`, aba `telegram`.
**Interfaces:** Produces `telegram.enviar(chatId: string, texto: string)`; `validarChatId(s: string): boolean` (aceita `^-?\d+$`).
- [ ] Testes: `-1001234567890` válido, `abc` inválido; erro da API vira mensagem amigável.
- [ ] Implementar aba (salvar chat ID/link, "enviar teste", "abrir grupo"); commit.

### Task 9: IA e Regras
**Files:** abas `ia` e `regras`, `src/lib/regras.ts`.
**Interfaces:** Produces `normalizarNumero(s: string): string | null` (só dígitos, adiciona 55 se tiver 10–11 dígitos).
- [ ] Testes: `(11) 9 9999-9999` → `5511999999999`; `+55 11 99999-9999` → `5511999999999`; `123` → `null`; salvar IA grava auditoria com antes/depois.
- [ ] Implementar (ligar/desligar, prompt, modelo, limite mensal em R$; horários por dia, números ignorados, pausa humana); commit.
- [ ] Escrever `docs/specs/contrato-n8n.md`: SQL que o n8n usa para ler config por `instancia` e gravar contatos/conversas/mensagens/eventos (pendência para a área `/n8n`).

### Task 10: Conversas e Números
**Files:** abas `conversas` e `numeros`, `src/lib/metricas.ts`.
**Interfaces:** Produces `metricasClinica(db, clinicaId, de: Date, ate: Date) → { recebidas, respondidas, leads, transferencias }`.
- [ ] Testes com dados semeados: contagens corretas por período; conversa listada com mensagens em ordem.
- [ ] Implementar; commit.

### Task 11: Servidor e Auditoria
**Files:** `src/app/(painel)/servidor/page.tsx`, `src/app/(painel)/auditoria/page.tsx`, `src/lib/saude.ts`.
**Interfaces:** Produces `checarServicos() → { nome, url, ok, ms }[]` para painel, n8n, Evolution, webhook (timeout 5 s).
- [ ] Testes: serviço que responde → ok; timeout → não ok.
- [ ] Implementar telas; commit.

### Task 12: Publicação
**Files:** `frontend/painel-admin/Dockerfile` (Next standalone), `.github/workflows/painel-admin.yml` (build e push para GHCR), `infra/publicar-painel.md` (Easypanel, Cloudflare Access, banco/usuário do painel, backup diário).
- [ ] `docker build` local opcional; workflow válido; documento com passo a passo para os sócios; commit.
