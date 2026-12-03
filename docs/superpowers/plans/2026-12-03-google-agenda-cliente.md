# Google Agenda conectado pelo cliente — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o cliente conecta o próprio Google Agenda no painel do cliente com um clique, e a IA passa a ler e marcar horários na conta dele; o admin vê o status, escolhe a agenda e o fuso.

**Architecture:** reaproveita `src/lib/integracoes/google.ts` e a tabela `google_contas` (uma linha por dono; o dono do cliente é `clinica:<clinicaId>`). As funções da agenda do cliente deixam de receber só o ID da agenda e passam a receber uma `ContaAgenda` (`{ dono, calendario }`), resolvida por `contaAgendaDoCliente`: conta do cliente se conectada; senão o jeito antigo (Google da SYN + ID colado). Fuso por cliente como deslocamento fixo em horas (o Brasil não tem horário de verão).

**Tech Stack:** Next.js (App Router, server actions), Drizzle ORM + Postgres (pglite nos testes), Vitest, Tailwind.

**Spec:** `docs/superpowers/specs/2026-12-03-google-agenda-cliente-design.md`

Todos os caminhos abaixo são relativos a `frontend/painel-admin/`, salvo os de `docs/`.

## Global Constraints

- Credencial: `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` lidas de Configurações → APIs (`lerChave`), como hoje. Nada de credencial por cliente nem variável de ambiente nova.
- Escopos do cliente: `openid`, `email`, `profile`, `https://www.googleapis.com/auth/calendar.events`, `https://www.googleapis.com/auth/calendar.calendarlist.readonly`.
- Autorização: `access_type=offline`, `prompt=consent select_account`.
- Endereço de retorno do cliente: `<base>/api/portal/google/retorno` (em produção `https://clientes.syngroup.online/api/portal/google/retorno`). O do admin não muda.
- Dono da conta do cliente em `google_contas.dono`: `clinica:<clinicaId>`.
- Status: `"conectado" | "revogado"`. Agenda padrão: `"primary"`. Fuso padrão: `"America/Sao_Paulo"`.
- Nunca registrar token em log, auditoria, tela ou mensagem de erro.
- Clientes que hoje usam a agenda compartilhada (Google da SYN + `clinica_ia.agenda_calendario`) continuam funcionando sem mexer em nada.
- Textos de tela em português simples. Toda mudança de banco só por migration nova (`npm run db:gerar` → `migracoes/0053_*.sql`).
- Ao final de cada tarefa: `npm run lint` e os testes da tarefa passando.

## Review Focus

1. **Cliente A não pode tocar na conta do cliente B.** O retorno do Google só grava na clínica da sessão atual, e só se o cookie de estado foi criado para essa mesma clínica (teste na Tarefa 4).
2. **Permissão cancelada pelo cliente direto no Google.** Na próxima leitura, `invalid_grant` marca `revogado`; a IA recebe `AGENDA_FORA` (não confirma horário) e as telas mostram "conecte de novo" (testes nas Tarefas 2 e 3).
3. **Cliente que desmarca a permissão de agenda na tela do Google.** A conexão é recusada com "Faltou marcar uma das permissões" e nada é gravado (teste na Tarefa 2).
4. **Cliente antigo, com agenda compartilhada e sem Google próprio.** A IA continua usando o Google da SYN com o ID colado (teste na Tarefa 3).
5. **Cliente conecta o Google quando já tinha ID colado.** A conta do cliente vence; desconectar volta para o ID colado (teste na Tarefa 3).

---

### Task 1: Banco — status e agenda escolhida na conexão, fuso do cliente

**Files:**
- Modify: `src/db/schema.ts` (`googleContas` ~linha 1038; `clinicaIa` ~linha 206)
- Create: `migracoes/0053_<nome gerado>.sql` (via `npm run db:gerar`)
- Modify: `docs/painel-admin/banco.md`, `docs/areas/banco.md`

**Interfaces:**
- Produces: `googleContas.status: text not null default 'conectado'`, `googleContas.calendario: text not null default 'primary'`, `clinicaIa.agendaFuso: text("agenda_fuso") not null default 'America/Sao_Paulo'`.

- [ ] **Step 1:** Adicionar as três colunas em `src/db/schema.ts`, com comentário de uma linha cada (data 03/12/2026), no estilo das colunas vizinhas.
- [ ] **Step 2:** Rodar `npm run db:gerar`. Esperado: novo arquivo `migracoes/0053_*.sql` com dois `ALTER TABLE "google_contas" ADD COLUMN` e um `ALTER TABLE "clinica_ia" ADD COLUMN`, nada mais.
- [ ] **Step 3:** Rodar `npx vitest run src/lib/integracoes/google.test.ts src/lib/agenda-ia.test.ts`. Esperado: PASS (as migrations sobem no pglite).
- [ ] **Step 4:** Registrar a migration 0053 em `docs/painel-admin/banco.md` (lista de migrations) e uma linha em `docs/areas/banco.md`.
- [ ] **Step 5:** Commit `feat(banco): conexão Google por cliente (status, agenda escolhida) e fuso da agenda — migration 0053`.

### Task 2: Integração Google — conta do cliente

**Files:**
- Modify: `src/lib/integracoes/google.ts`
- Test: `src/lib/integracoes/google.test.ts` (usar `_trocarFetchGoogle`, como os testes existentes)

**Interfaces:**
- Consumes: colunas da Tarefa 1.
- Produces:
  - `type ParaQuem = "syn" | "pessoa" | "cliente"`; `ESCOPOS.cliente` (Global Constraints).
  - `export type ContaAgenda = { dono: string; calendario: string }`
  - `export const donoCliente = (clinicaId: string) => \`clinica:${clinicaId}\``
  - `enderecoRetorno(base: string, para: ParaQuem = "syn"): string`: para `cliente` → `/api/portal/google/retorno`; os outros continuam `/api/google/retorno`.
  - `urlAutorizacao(db, para, base, estado, email?)` usa `enderecoRetorno(base, para)`.
  - `conectarCliente(db: Db, clinicaId: string, codigo: string, base: string): Promise<{ email: string }>`: troca o código, confere os escopos, grava/atualiza a linha `donoCliente(clinicaId)` com `status: "conectado"`, `calendario: "primary"`, e registra auditoria (`adminId: null`, `acao: "google.conectar.cliente"`, `alvo: clinicaId`). Reaproveitar o miolo de `conectarComCodigo` (extrair a troca do código + leitura do e-mail para uma função interna comum).
  - `conexaoCliente(db: Db, clinicaId: string): Promise<{ email: string; status: "conectado" | "revogado"; calendario: string; conectadoEm: Date } | null>`
  - `desconectarCliente(db: Db, clinicaId: string, adminId: string | null): Promise<void>`: revoga no Google (erro na revogação não impede apagar), apaga a linha, limpa o cache de token, registra auditoria `google.desconectar.cliente`.
  - `escolherAgendaCliente(db: Db, adminId: string, clinicaId: string, calendario: string): Promise<void>`: valida (sem espaços, até 300 letras), grava `calendario`.
  - `listarAgendas(db: Db, dono: string): Promise<{ id: string; nome: string; principal: boolean }[]>`: `GET https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=writer`.
  - `ocupadosDaAgenda(db, conta: ContaAgenda, de, ate)`, `criarEventoNaAgenda(db, conta: ContaAgenda, e, fuso?: string)`, `moverEventoNaAgenda(db, conta: ContaAgenda, eventoId, e, fuso?: string)`, `apagarEventoNaAgenda(db, conta: ContaAgenda, eventoId)`: trocam `calendario: string` por `conta`, chamam `chamar(db, conta.dono, ...)` e usam `conta.calendario`. `fuso` (padrão `"America/Sao_Paulo"`) vai no `timeZone` do evento. Mensagem do 403/404: para `syn` a atual; para `clinica:` → "O Google do cliente não deixa usar essa agenda. Escolha outra agenda no admin ou conecte de novo."
  - `tokenDeAcesso`: linha com `status: "revogado"` → `ErroGoogle("A permissão do Google Agenda foi cancelada. Conecte de novo.")` sem chamar o Google; `invalid_grant` com dono `clinica:` → grava `status: "revogado"` antes de lançar o erro. Dono `clinica:` sem linha → "O Google Agenda deste cliente não está conectado."
  - `chamar`: status 429 → `ErroGoogle("O Google pediu para esperar um pouco (limite de uso). Tente de novo em alguns minutos.", 429)`.

- [ ] **Step 1: Testes que falham** em `google.test.ts`:
  - `"cliente: endereço de autorização com escopos de agenda e retorno do portal"`: `urlAutorizacao(db, "cliente", "https://clientes.syngroup.online", "x")` → `redirect_uri === "https://clientes.syngroup.online/api/portal/google/retorno"`, `scope` contém `calendar.events` e `calendar.calendarlist.readonly`, `access_type === "offline"`.
  - `"cliente: conectar grava a conta da clínica, cifrada, com primary e conectado"`: depois de `conectarCliente`, a linha `dono === "clinica:<id>"` tem `status "conectado"`, `calendario "primary"`, e `refreshTokenCifrado` diferente do token recebido.
  - `"cliente: sem a permissão de agenda marcada, recusa e não grava"`: fetch falso devolve `scope: "openid email"` → lança com "Faltou marcar"; nenhuma linha.
  - `"cliente: invalid_grant marca revogado e a próxima chamada nem vai ao Google"`: o segundo `ocupadosDaAgenda` lança "foi cancelada" e o fetch falso foi chamado só na primeira vez.
  - `"cliente: desconectar apaga mesmo se a revogação falhar"`.
  - `"429 vira mensagem de limite de uso"`.
  - `"listarAgendas devolve id, nome e principal"`.
- [ ] **Step 2:** `npx vitest run src/lib/integracoes/google.test.ts` → FAIL (funções não existem).
- [ ] **Step 3:** Implementar as interfaces acima.
- [ ] **Step 4:** Ajustar quem chama as funções com a assinatura antiga só o bastante para compilar, passando `{ dono: "syn", calendario }` (a Tarefa 3 troca pela resolução certa). Rodar `npx tsc --noEmit` → sem erros.
- [ ] **Step 5:** `npx vitest run src/lib/integracoes/google.test.ts src/lib/agenda-ia.test.ts src/lib/agenda-contato.test.ts` → PASS.
- [ ] **Step 6:** Commit `feat(google): conta Google por cliente (conectar, revogado, desconectar, listar agendas)`.

### Task 3: Qual conta a IA usa

**Files:**
- Create: `src/lib/agenda-conta.ts`
- Test: `src/lib/agenda-conta.test.ts`
- Modify: `src/lib/agenda-ia.ts` (`LerAgenda`, `blocoAgendaLivre`, `previaAgenda`), `src/lib/ia-atendente.ts` (~linhas 60-70, 664, 699-750), `src/lib/agenda-contato.ts` (`GoogleAgenda`, ~linhas 180-300)
- Modify tests: `src/lib/agenda-ia.test.ts`, `src/lib/agenda-contato.test.ts`, testes de `ia-atendente` que passam `calendario`

**Interfaces:**
- Consumes: `ContaAgenda`, `donoCliente`, `conexaoCliente` (Tarefa 2).
- Produces:
  - `contaAgendaDoCliente(db: Db, clinicaId: string): Promise<ContaAgenda | null>`: se existe linha `donoCliente(clinicaId)` (qualquer status) → `{ dono: donoCliente(id), calendario: linha.calendario }`; senão, se `clinicaIa.agendaCalendario.trim()` → `{ dono: "syn", calendario }`; senão `null`.
  - `type LerAgenda = (db: Db, conta: ContaAgenda, de: Date, ate: Date) => Promise<Intervalo[]>`.
  - `blocoAgendaLivre`: `""` se `!agendaLigada` ou conta `null`; erro na leitura → `AGENDA_FORA` (como hoje). O cache por clínica continua.
  - `previaAgenda`: usa a conta; sem conta → "Nenhuma agenda ligada ainda.".
  - `GoogleAgenda.mover/apagar` e `CriarEvento` recebem `conta: ContaAgenda` no lugar de `calendario: string`; em `ia-atendente`, o `p.agenda` passa a carregar `conta: ContaAgenda | null` resolvida por `contaAgendaDoCliente` quando `agendaLigada`.

- [ ] **Step 1: Testes que falham** em `agenda-conta.test.ts`:
  - `"sem Google do cliente e sem ID colado → null"`.
  - `"só ID colado → conta da SYN com esse ID"` (Review Focus 4).
  - `"Google do cliente conectado vence o ID colado"` e `"depois de desconectar volta para o ID colado"` (Review Focus 5).
  - `"Google do cliente revogado continua sendo a conta (a leitura falha e a IA não confirma)"`.
  - Em `agenda-ia.test.ts`: `"conta revogada → bloco AGENDA_FORA"` (com `LerAgenda` falso que lança `ErroGoogle`) (Review Focus 2).
- [ ] **Step 2:** `npx vitest run src/lib/agenda-conta.test.ts src/lib/agenda-ia.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `agenda-conta.ts` e trocar `calendario` por `conta` em `agenda-ia.ts`, `ia-atendente.ts`, `agenda-contato.ts` (e nos testes deles).
- [ ] **Step 4:** `npx tsc --noEmit` e `npx vitest run src/lib` → tudo PASS.
- [ ] **Step 5:** Commit `feat(ia): a IA usa o Google Agenda do próprio cliente quando conectado`.

### Task 4: Rotas do painel do cliente (conectar e voltar do Google)

**Files:**
- Create: `src/app/api/portal/google/conectar/route.ts`, `src/app/api/portal/google/retorno/route.ts`
- Create: `src/lib/cliente/google-estado.ts`
- Test: `src/lib/cliente/google-estado.test.ts`

**Interfaces:**
- Consumes: `urlAutorizacao(db, "cliente", ...)`, `conectarCliente` (Tarefa 2); `clienteAtual()` de `src/lib/cliente/sessao.ts`; `basePublica` de `src/app/api/google/base.ts`.
- Produces:
  - `COOKIE_ESTADO_CLIENTE = "syn_google_estado_cliente"` (httpOnly, sameSite lax, secure em https, `path: "/api/portal/google"`, `maxAge: 600`).
  - `novoEstadoCliente(clinicaId: string): string` → `\`${clinicaId}.${randomBytes(24).toString("hex")}\``.
  - `conferirEstadoCliente(esperado: string | undefined, recebido: string | null, clinicaIdDaSessao: string): string | null` → `null` se ok; senão a mensagem "A conexão demorou ou veio de outra aba. Tente de novo." Ok só se `esperado === recebido` e `esperado` começa com `clinicaIdDaSessao + "."`.
  - `conectar`: sem cliente logado → `/entrar`; grava o cookie e redireciona para o Google; `ErroGoogle` → volta com erro.
  - `retorno`: confere o estado, trata `error=access_denied` ("Você cancelou a conexão no Google."), chama `conectarCliente(db, cliente.clinicaId, code, base)`; volta para `/configuracoes?aba=integracoes&google=ok` ou `&google=erro&motivo=<texto>`. Apaga o cookie sempre.
  - O proxy já deixa passar `/api/portal/*` no endereço `clientes.` (`src/proxy.ts:83`); conferir que `/api/portal/google/*` não está em lista de bloqueio.

- [ ] **Step 1: Testes que falham** em `google-estado.test.ts`:
  - `"estado certo da mesma clínica passa"`.
  - `"estado de outra clínica é recusado"` (Review Focus 1: cookie `A.xxx`, sessão `B`, recebido `A.xxx` → mensagem).
  - `"sem cookie ou estado diferente é recusado"`.
- [ ] **Step 2:** `npx vitest run src/lib/cliente/google-estado.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `google-estado.ts` e as duas rotas.
- [ ] **Step 4:** Teste → PASS; `npx tsc --noEmit` sem erros; `npx vitest run src/app/telas-protegidas.test.ts` → PASS (se esse teste lista rotas, incluir as novas como protegidas por login do cliente).
- [ ] **Step 5:** Commit `feat(portal): rotas para o cliente conectar o Google Agenda`.

### Task 5: Painel do cliente — cartão "Google Agenda"

**Files:**
- Modify: `src/app/portal/(painel)/configuracoes/page.tsx` (aba `integracoes`, ~linha 335), `src/app/portal/(painel)/configuracoes/acoes.ts`

**Interfaces:**
- Consumes: `conexaoCliente`, `desconectarCliente` (Tarefa 2).
- Produces: `acaoDesconectarGoogle(): Promise<...>` em `acoes.ts`, no padrão das ações vizinhas (`exigirCliente`, `revalidatePath`).

- [ ] **Step 1:** Na aba "WhatsApp e canais", novo `<section className="cartao p-4">` no mesmo formato do WhatsApp, com ícone `CalendarCheck`, título "Google Agenda" e:
  - sem conexão: "A IA marca os horários direto na sua agenda." + link-botão "Conectar Google Agenda" para `/api/portal/google/conectar`;
  - conectado: "Conectado como {email}" + botão "Desconectar" (com confirmação "A IA vai parar de marcar na sua agenda. Desconectar?");
  - revogado: "A permissão foi cancelada no Google. Conecte de novo." + "Conectar Google Agenda".
  - Aviso no topo da aba quando `?google=ok` ("Google Agenda conectado.") ou `?google=erro` (mostrar `motivo`).
- [ ] **Step 2:** Implementar `acaoDesconectarGoogle` chamando `desconectarCliente(db, cliente.clinicaId, null)`.
- [ ] **Step 3:** `npm run lint` e `npx tsc --noEmit` sem erros.
- [ ] **Step 4:** Ver a tela no PC (`npm run dev`, `clientes.localhost:3000/configuracoes?aba=integracoes`) com Playwright: os três estados (forçar `revogado` direto no banco local) e o aviso de erro. Sem a chave do Google no PC, "Conectar" deve voltar com "Falta o ID e a chave secreta do Google em Configurações → APIs."
- [ ] **Step 5:** Commit `feat(portal): botão Conectar Google Agenda no painel do cliente`.

### Task 6: Admin — status, escolha da agenda e desconectar

**Files:**
- Modify: `src/app/(painel)/clinicas/[id]/agenda/page.tsx` (bloco do ID da agenda, ~linhas 170-220) e as ações dessa pasta (`acoes.ts` ou onde está `acaoDefinirAgenda`)

**Interfaces:**
- Consumes: `conexaoCliente`, `listarAgendas`, `escolherAgendaCliente`, `desconectarCliente`, `donoCliente` (Tarefa 2); `previaAgenda` (Tarefa 3).
- Produces: ações `acaoEscolherAgendaCliente(clinicaId, formData)` e `acaoDesconectarGoogleCliente(clinicaId)`, exigindo admin que não seja só leitura (mesmo padrão das ações vizinhas).

- [ ] **Step 1:** Cartão "Google Agenda do cliente" acima do campo de ID:
  - conectado: "Conectado como {email} desde {data}", seletor com `listarAgendas(db, donoCliente(id))` (marcar a principal como "(principal)"), botão "Usar esta agenda", botão "Desconectar". Se `listarAgendas` falhar, mostrar a mensagem do erro no lugar do seletor;
  - revogado: faixa amarela "O cliente cancelou a permissão no Google. Peça para ele conectar de novo no painel dele (Configurações → WhatsApp e canais).";
  - sem conexão: "O cliente ainda não conectou o Google dele. Ele conecta em clientes.syngroup.online → Configurações → WhatsApp e canais. Enquanto isso, dá para usar uma agenda compartilhada com o Google da SYN:" e o campo de ID antigo logo abaixo (com conexão, o campo antigo fica escondido).
- [ ] **Step 2:** A prévia dos horários livres continua no mesmo lugar e passa a refletir a conta resolvida (Tarefa 3).
- [ ] **Step 3:** `npm run lint`, `npx tsc --noEmit`; ver a tela no PC com Playwright nos três estados.
- [ ] **Step 4:** Commit `feat(admin): status e escolha da agenda do Google do cliente`.

### Task 7: Fuso horário por cliente

**Files:**
- Modify: `src/lib/agenda-ia.ts` (`FUSO_MS`, `blocoAgora`, `horariosLivres`, `livresComConfig`, `lerInicio`, `quandoLegivel`), `src/lib/agenda-contato.ts`, `src/lib/ia-atendente.ts`, `src/lib/ia-contexto.ts:353`, `src/lib/agenda-config.ts` (ler/salvar `agendaFuso`), tela `src/app/(painel)/clinicas/[id]/agenda/page.tsx`
- Test: `src/lib/agenda-ia.test.ts`

**Interfaces:**
- Produces:
  - `FUSOS_BR: Record<string, { nome: string; horas: number }>` em `agenda-ia.ts`: `America/Noronha` (−2, "Fernando de Noronha"), `America/Sao_Paulo` (−3, "Brasília (maioria dos estados)"), `America/Manaus` (−4, "Amazonas, Roraima, Rondônia, Mato Grosso, Mato Grosso do Sul"), `America/Rio_Branco` (−5, "Acre e oeste do Amazonas").
  - `fusoMs(fuso: string): number` → `-FUSOS_BR[fuso].horas * 3600_000` (São Paulo = `3 * 3600_000`, igual ao `FUSO_MS` atual); fuso desconhecido → São Paulo.
  - `blocoAgora(agora, fuso?)`, `lerInicio(texto, fuso?)`, `quandoLegivel(d, fuso?)`, `horariosLivres({..., fuso?})`, `livresComConfig(..., fuso?)`: parâmetro opcional, padrão `"America/Sao_Paulo"` (comportamento atual idêntico).
  - `lerConfigAgenda` devolve também `fuso: string` (de `clinicaIa.agendaFuso`); a IA, os eventos do Google (`timeZone`), o lembrete e a prévia usam esse fuso.
  - Tela: seletor "Fuso horário" na aba Agenda do admin, salvo junto das regras.

- [ ] **Step 1: Testes que falham** em `agenda-ia.test.ts`:
  - `"fuso padrão mantém os horários de hoje"`: mesmo resultado de `horariosLivres` com e sem `fuso: "America/Sao_Paulo"`.
  - `"Manaus: atendimento das 9h às 18h locais vira 13h às 22h UTC"`: primeiro livre de um dia útil = `T13:00:00.000Z`.
  - `"lerInicio em Manaus: '2026-12-10 09:00' → 2026-12-10T13:00:00Z"`.
  - `"fuso desconhecido cai em São Paulo"`.
- [ ] **Step 2:** `npx vitest run src/lib/agenda-ia.test.ts` → FAIL.
- [ ] **Step 3:** Implementar e passar o fuso do cliente em todos os pontos listados.
- [ ] **Step 4:** `npx tsc --noEmit`, `npm test` → tudo PASS.
- [ ] **Step 5:** Commit `feat(agenda): fuso horário por cliente`.

### Task 8: Documentação e guia do Google Cloud

**Files:**
- Create: `docs/painel-admin/google-agenda-cliente.md`
- Modify: `docs/SYN-CONTEXTO.md` (linha "Google (Agenda e Meet)" do quadro de serviços: segundo endereço de retorno e escopos), `docs/areas/ia.md` ("Agenda real"), `docs/areas/frontend.md` (estado atual), `docs/CHANGELOG.md`
- Modify: `docs/superpowers/specs/2026-12-03-google-agenda-cliente-design.md` (trocar "state assinado (HMAC)" por "estado aleatório amarrado à clínica da sessão em cookie httpOnly de 10 min", que é o que foi feito)

- [ ] **Step 1:** Escrever `google-agenda-cliente.md` em português simples, com:
  1. Como funciona (cliente conecta → IA usa a conta dele; sem conexão → jeito antigo).
  2. Onde ficam as chaves (Configurações → APIs; nenhuma variável nova).
  3. Passo a passo único no Google Cloud (projeto **SYN Central**, que já existe): ativar Google Calendar API; Tela de consentimento OAuth (nome "SYN", e-mail de suporte, logo, domínio autorizado `syngroup.online`, página inicial `https://syngroup.online`, privacidade `https://syngroup.online/privacidade`, termos `https://syngroup.online/termos`, escopos `calendar.events` e `calendar.calendarlist.readonly`); na credencial Web existente, adicionar o retorno `https://clientes.syngroup.online/api/portal/google/retorno` (manter o do admin); usuários de teste (só enquanto estiver em Teste); **publicar o app** (sair de "Teste": em Teste a conexão cai a cada 7 dias).
  4. Verificação do Google: por que (escopos de agenda são "sensíveis": sem verificação aparece "o Google não verificou este app" e há limite de 100 usuários); o que pedem (domínio verificado no Google Search Console, páginas de privacidade e termos no domínio que expliquem o uso dos dados do Google Agenda, vídeo mostrando a tela de permissão e o uso, justificativa de cada escopo); quanto tempo leva (alguns dias a poucas semanas); enquanto isso o cliente clica em "Avançado → Ir para SYN".
- [ ] **Step 2:** Atualizar os outros documentos e a linha do CHANGELOG (data 03/12/2026, área "Painel do cliente / IA").
- [ ] **Step 3:** Conferir se `/privacidade` menciona o uso do Google Agenda; se não, adicionar um parágrafo curto em `src/app/privacidade/page.tsx` (exigência da verificação).
- [ ] **Step 4:** `npm run lint` e `npm test` → PASS.
- [ ] **Step 5:** `git pull --rebase`, commit `docs: Google Agenda do cliente (guia do Google Cloud e verificação)`, push.
