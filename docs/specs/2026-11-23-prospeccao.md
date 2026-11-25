# Plano: Operação vira a central de prospecção e follow-up

> **Pedido do Matheus em 23/11/2026, plano aprovado.** Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).
> Banco: [painel-admin/banco.md](../painel-admin/banco.md#prospecção-0014-crm_interacoes-crm_tarefas-crm_cadencias-crm_lead_cadencias-crm_templates).

## Ideia
A tela `/operacao` deixa de ser só um quadro de vendas e vira o lugar onde a SYN prospecta e faz
follow-up: abas **Hoje | Pipeline | Prospecção | Follow-ups | Agenda | Cadências | Relatórios**,
chips finos de números, filtros numa linha, drawer do lead à direita, regras automáticas
(nenhum lead ativo sem próximo passo; resposta pausa a cadência; "agendou" cria reunião).
Mantém o visual atual e o quadro de arrastar (funciona no celular).

## Decisões
- O lead continua na tabela `crm_contatos` (não quebra "Virou cliente" nem o vínculo com o cliente).
- Responsável do lead = um acesso do painel.
- Botões "Abrir WhatsApp / Instagram / LinkedIn" abrem o app com o texto do modelo; **nada é enviado
  sozinho** (risco de bloqueio do número).
- Google Agenda: só um ponto de integração preparado (campo `google_evento_id` e função vazia), sem ligar.

## Etapas (um commit cada; ao fim de cada uma, como testar)
| # | Etapa | Situação |
|---|---|---|
| 1 | Banco + migration 0014 (reversível) | ✅ 23/11/2026 |
| 2 | Layout (chips, abas, filtros) + Pipeline (colunas de 260 px, total em R$, vista em tabela) + selo de atrasados no menu | ✅ 25/11/2026 |
| 3 | Drawer do lead + registrar interação com próximo passo obrigatório + atalhos N, /, R | ✅ 25/11/2026 |
| 4 | Hoje (fila do dia, botões de 1 clique, meta diária) + Follow-ups (grupos e ações em lote) + Prospecção (tabela, CSV com duplicados, lote) | ✅ 25/11/2026 |
| 5 | Agenda (dia, semana, mês; criar arrastando) | ✅ 25/11/2026 |
| 6 | Cadências + modelos de mensagem | ✅ 25/11/2026 |
| 7 | Relatórios | ✅ 25/11/2026 |

## Bloco 8 de 24/11/2026: o que entra a mais (pedido do Matheus)
| # | Etapa | Situação |
|---|---|---|
| 8 | **Mineração de leads** (prospecção fria): busca e cadastro em lote, com a origem de cada lead (indicação, marketing, Instagram, Google, cold call…) e o canal do contato (ligação, WhatsApp, e-mail, visita). Cada contato vira uma interação com resultado | ✅ 25/11/2026 |
| 9 | **Google conectado**: cada sócio conecta o próprio Google uma vez (Configurações → Perfil). A agenda geral fica no Google da SYN (syndigital.br@gmail.com). Credencial OAuth criada pelo Matheus no Google Cloud e colada em Configurações → APIs | ✅ 25/11/2026 (falta colar a credencial no servidor e conectar as contas) |
| 10 | **Reuniões no Google Meet** (aba própria na Operação): na hora (gera o link) ou agendada (dia e hora). Quem cria é o dono, e o evento sai no Google de quem criou. Convidados recebem o link, e o Google manda o convite e o lembrete por e-mail. Dá para criar para qualquer lead ou cliente | ✅ 25/11/2026: a sala do Meet sai no Google de quem criou; o evento vai SEMPRE para o Google da SYN |
| 11 | **Agenda** (etapa 5) mostra as reuniões do Google junto com as tarefas | ✅ 25/11/2026: no modo "integrada ao Google", as tarefas vão para o Google da SYN (cria, atualiza, apaga) e os eventos criados direto no Google aparecem em cinza na Agenda |
| 12 | **Grupo de vencimento** (pedido de 25/11/2026): todo cliente ganha um grupo de aviso de pagamento. N dias antes da próxima mensalidade (N escolhido em Configurações), o grupo recebe o lembrete. Usa o dia de vencimento de cada cliente (Dashboard → Por cliente) e os grupos do Controle | depois do bloco 8 |

**Decisões:**
- O Google fica direto no painel, não no n8n: são menos peças, e o próprio Google Agenda manda os lembretes por e-mail.
- Quem pede para entrar numa reunião é aceito pelo dono dentro do próprio Meet. Esse é o padrão do Google para reuniões de contas pessoais.

## Etapa 1 (feita)
- Etapas novas; leads antigos migrados (`novo` → `lead_frio`, as outras iguais).
- `proximo_contato` (data) virou `proximo_followup_em` (data e hora, 09:00) e continua sincronizado.
- Anotações antigas copiadas para `crm_interacoes` (tipo `nota`); o painel passou a gravar lá.
- Canal de origem reconhecido do texto antigo (Instagram, Indicação, Google → outro…).
- Cadência padrão e 5 modelos de mensagem já criados; configuração `crm.atraso_dias` = 3 e `crm.meta_diaria` = 30.
- O quadro atual continua funcionando, já com as 9 colunas (a tela nova vem na etapa 2).
