# Agenda do cliente com visual de calendário — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** calendário (dia/semana/mês) com os eventos do Google do cliente no admin e no portal, com criar/mover/editar/apagar; a IA confere no Google os horários que marcou.

**Architecture:** `lib/integracoes/google.ts` ganha leitura completa de eventos e leitura de um evento. `lib/agenda-cliente.ts` (novo) junta eventos do Google + quem a IA marcou e faz criar/mover/editar/apagar, refletindo no registro (`eventos`) e no lembrete. `components/agenda/calendario-google.tsx` (novo, client) desenha o calendário no visual da grade da Operação. Admin e portal só montam a página e as ações.

**Tech Stack:** Next.js App Router, Drizzle + pglite nos testes, Vitest, Tailwind.

**Spec:** `docs/superpowers/specs/2026-12-03-agenda-do-cliente-visual-design.md`

Caminhos relativos a `frontend/painel-admin/`.

## Global Constraints
- Toda ação do portal usa `exigirCliente()` → `c.clinicaId`; nunca um id vindo do navegador para escolher a clínica.
- Ações do admin: `exigirEscrita` + `tentar`; ações mandam `avisarTelaMudou()`.
- Nada de token em log/tela. Textos em português simples. Sem prettier.
- A grade da Operação (`operacao/agenda/grade.tsx`) não muda.

## Review Focus
1. Evento do Google apagado à mão → o horário da IA vira cancelado e o lembrete sai da fila (teste Tarefa 2).
2. Evento movido à mão no Google → registro e lembrete vão para o novo horário (teste Tarefa 2).
3. Google fora do ar ao conferir → nada muda no registro (teste Tarefa 2).
4. Ação do portal sobre evento que não é da agenda do cliente → o Google responde 404 e a tela mostra o erro (a conta usada é sempre a da sessão).
5. Cliente sem conexão → calendário não aparece; aparece o convite para conectar.

---

### Task 1: Google — ler eventos completos e um evento
**Files:** Modify `src/lib/integracoes/google.ts`; Test `src/lib/integracoes/google.test.ts`
**Produces:**
- `type EventoDaAgenda = { id: string; titulo: string; descricao: string; inicio: Date; fim: Date; diaInteiro: boolean; link: string | null }`
- `eventosDaAgenda(db, conta: ContaAgenda, de: Date, ate: Date): Promise<EventoDaAgenda[]>` (sem cancelados; dia inteiro começa 0h de Brasília)
- `lerEventoDaAgenda(db, conta, id): Promise<EventoDaAgenda | null>` (404/410 ou status cancelled → null)
- `moverEventoNaAgenda` passa a aceitar `descricao?`.
- [ ] Testes: "eventosDaAgenda lê título, descrição, dia inteiro e ignora cancelados"; "lerEventoDaAgenda: 404 → null; cancelado → null". Ver falhar, implementar, passar, commit.

### Task 2: Agenda do cliente — eventos + IA + refletir no registro
**Files:** Create `src/lib/agenda-cliente.ts`, Test `src/lib/agenda-cliente.test.ts`; Modify `src/lib/ia-atendente.ts` (antes de `horariosDoContato`).
**Consumes:** Task 1; `contaAgendaDoCliente`; `agendarLembrete`/`cancelarLembrete`.
**Produces:**
- `type EventoCliente = EventoDaAgenda & { ia: { contato: string; servico: string } | null }`
- `eventosDoCliente(db, clinicaId, de, ate, google?)` → `{ conta: ContaAgenda | null; eventos: EventoCliente[] }`
- `criarNaAgenda(db, clinicaId, d: {titulo, descricao, inicio, fim})`, `mudarNaAgenda(db, clinicaId, id, d: {titulo?, descricao?, inicio, fim}, agora)`, `apagarDaAgenda(db, clinicaId, id, agora)`: usam a conta do cliente (erro claro sem conta) e chamam `refletirNoRegistro`.
- `refletirNoRegistro(db, clinicaId, googleEvento, novo: { inicio: Date } | null, agora, motivo)`: acha o agendamento (`eventos.dados.googleEvento`), muda `inicio/quando` (+ novo lembrete) ou marca `cancelado` (+ cancela lembrete).
- `conferirHorariosNoGoogle(db, clinicaId, contatoId, agora, google?)`: para cada horário futuro com `googleEvento`, lê no Google; null → cancelado ("apagado direto na agenda"); início diferente → move. Erro do Google → não mexe.
- [ ] Testes: "eventosDoCliente marca os da IA com o contato"; "apagado no Google → cancelado e lembrete cancelado"; "movido no Google → registro no horário novo"; "Google fora → nada muda"; "apagarDaAgenda de um horário da IA cancela o registro". Ver falhar, implementar, passar, chamar `conferirHorariosNoGoogle` na IA, commit.

### Task 3: Calendário (componente) + admin
**Files:** Create `src/components/agenda/calendario-google.tsx`, `src/components/agenda/barra.tsx`; Modify `src/app/(painel)/clinicas/[id]/agenda/page.tsx` e `acoes.ts`.
**Produces:** `CalendarioGoogle({ vista, dias, mesRef, hoje, agora, eventos, acoes: { criar, mudar, apagar } })`; `BarraAgenda({ titulo, urls })`. Ações admin `acaoCriarEventoCliente(clinicaId, d)`, `acaoMudarEventoCliente(clinicaId, id, d)`, `acaoApagarEventoCliente(clinicaId, id)`.
- Admin: no topo, cartão de status (conectado/verificado + desconectar, ou "o cliente conecta no painel dele"); calendário quando há conta; campo de ID antigo só aparece se já houver ID colado.
- [ ] `npx tsc --noEmit`, `npx eslint` nos arquivos, commit.

### Task 4: Portal — Agenda
**Files:** Create `src/app/portal/(painel)/agenda/page.tsx`, `acoes.ts`; Modify `menu.tsx`.
- Sem conta: cartão "Conectar Google Agenda" (link `/api/portal/google/conectar`). Com conta: mesmo calendário e barra.
- [ ] tsc, eslint, `src/app/telas-protegidas.test.ts`, commit.

### Task 5: Docs + suíte
- `docs/painel-admin/telas.md`, `docs/painel-admin/google-agenda-cliente.md`, `docs/areas/ia.md`, `docs/CHANGELOG.md`. Suíte completa, pull, push.
