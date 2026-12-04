# Aba Agenda do admin mais simples + IA agendando de ponta a ponta — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

Pedido do Matheus (03/12/2026): "deixa mais fácil pra bater o olho e configurar tudo… quero que a IA agende".
Desenho curto (aprovado no pedido, "elabore tudo"): a aba vira **checklist do essencial → liga/desliga →
calendário → o que a IA vê agora → configurar (horário, quando marcar, serviços…) → conexão do Google
(recolhida)**. Sem números de bloco; "opcional" onde for opcional.

**Goal:** aba Agenda que se entende de olhada, horário editável ali mesmo, e a IA nunca confirma horário sem agenda real.
**Spec:** este arquivo (pedido acima). Caminhos relativos a `frontend/painel-admin/`.

## Global Constraints
- Sem prettier; estilo das linhas largas do projeto. Textos em português simples.
- Nada de mudança de banco (o horário já fica em `clinica_regras.horarios`, que aceita vários intervalos por dia).
- O formulário da aba Regras continua funcionando (mesma coluna).

## Review Focus
1. IA ligada sem Google conectado → a IA não confirma horário (teste Tarefa 1).
2. Horário com pausa de almoço → dois intervalos no dia; pausa fora do expediente → erro claro (teste Tarefa 1).
3. Dia sem marcar → fechado (teste Tarefa 1).

### Task 1: Biblioteca
**Files:** `src/lib/agenda-ia.ts`, `src/lib/agenda-config.ts`; testes `src/lib/agenda-ia.test.ts`, `src/lib/agenda-config.test.ts`.
- `blocoAgendaLivre`: ligada e `contaAgendaDoCliente` null → `SEM_AGENDA_REAL` (não confirma; anota dia/período; diz que a equipe confirma).
- `salvarHorarioAgenda(db, adminId, clinicaId, dias: Partial<Record<Dia, { de: string; ate: string; pausaDe?: string; pausaAte?: string } | null>>)`: grava `clinicaRegras.horarios` (com pausa = dois intervalos), auditoria `ia.agenda.horario`, `esquecerAgenda`.
- `resumoQuandoMarca(cfg, duracaoMin): string` — frase simples ("A IA oferece horários de 60 min, a partir de 1 hora depois de agora, até 7 dias à frente, sem folga entre atendimentos.").
- `progressoAgenda` ganha `essencial: boolean` por item (ligada, google, horario, servicos) e devolve `faltaEssencial`.
- [ ] Testes que falham → implementar → passar → commit.

### Task 2: Tela
**Files:** `src/app/(painel)/clinicas/[id]/agenda/page.tsx`, `editor.tsx`, `acoes.ts`; novo `horario.tsx` (cliente).
- Topo: "Para a IA agendar sozinha" (4 essenciais com ✓/o que fazer) + extras opcionais + ficha.
- Cartão grande "A IA marca horários sozinha?" (com aviso se o Google não está conectado).
- Calendário (já existe). "O que a IA vê agora": prévia + `resumoQuandoMarca`.
- "Configurar": Horário de atendimento (editor com pausa, `acaoSalvarHorarioAgenda`); editor da base com "Quando a IA pode marcar" incluindo duração padrão e fuso (salvos junto); demais blocos sem número, marcados "opcional".
- "Conexão com o Google" num `<details>`: e-mail, escolher agenda, desconectar, jeito antigo.
- [ ] tsc, eslint, commit.

### Task 3: Docs + suíte + push
- `docs/painel-admin/telas.md`, `docs/areas/ia.md`, `docs/CHANGELOG.md`.
