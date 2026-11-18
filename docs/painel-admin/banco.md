# Banco de dados do painel (`syn_central`)

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).
> O que o n8n lê e grava: [contrato com o n8n](../specs/contrato-n8n.md).

| Item | Valor |
|---|---|
| Serviço no Easypanel | `syn-central-db` (Postgres 18), projeto `agenciadeia` |
| Banco | `syn_central` |
| Usuário do painel | `syn` (senha: Easypanel → syn-central-db → Credentials) |
| Endereço interno | `agenciadeia_syn-central-db:5432` (só funciona de dentro da VPS) |
| Fonte da verdade da estrutura | `frontend/painel-admin/src/db/schema.ts` |
| Quem muda a estrutura | Só a área `/banco` (regra do CLAUDE.md). As outras pedem |

**Isolamento por clínica:** toda tabela de atendimento tem `clinica_id`. Toda consulta filtra
por ela. Apagar uma clínica apaga tudo que é dela (em cascata).

Tipos usados: `uuid` (identificador aleatório), `text`, `integer`, `boolean` (sim/não),
`timestamptz` (data e hora com fuso), `date` (só o dia), `jsonb` (dados em formato JSON),
`text[]` (lista de textos). Dinheiro é sempre **em centavos** (`integer`), para não ter erro de
arredondamento. Datas `criado_em`/`criada_em` são preenchidas sozinhas com a hora atual.

## Acesso ao painel

### `admins` — quem pode entrar no painel
| Campo | Tipo | Regras | O que é |
|---|---|---|---|
| id | uuid | chave | |
| nome | text | obrigatório | |
| email | text | obrigatório, **único** | sempre em minúsculas |
| senha_hash | text | obrigatório | resumo scrypt (ver segurança) |
| totp_segredo_cifrado | text | obrigatório | não usado (valor aleatório) |
| ultimo_totp_contador | integer | padrão 0 | não usado |
| falhas_login | integer | padrão 0 | senhas erradas seguidas |
| bloqueado_ate | timestamptz | opcional | bloqueio de 15 min |
| foto_url | text | opcional | foto do perfil (imagem em texto, até 200 KB) |
| criado_em | timestamptz | automático | |

### `sessoes` — logins abertos
| Campo | Tipo | Regras | O que é |
|---|---|---|---|
| id | uuid | chave | |
| admin_id | uuid | → `admins.id`, apaga junto | |
| token_hash | text | **único** | resumo SHA-256 do cookie |
| etapa | text | `2fa` ou `ativa` | hoje sempre `ativa` |
| criada_em | timestamptz | automático | |
| ultimo_uso | timestamptz | automático | para a expiração de 30 min |
| visto_em | timestamptz | opcional | não usado hoje (presença fica na memória) |

## Clínicas e configuração (o painel grava, o n8n lê)

### `clinicas`
| Campo | Tipo | Regras | O que é |
|---|---|---|---|
| id | uuid | chave | |
| nome | text | obrigatório | |
| slug | text | **único** | nome simplificado, usado na instância `syn-<slug>` |
| nicho | text | obrigatório | odonto, estética, fisio… |
| responsavel | text | opcional | |
| telefone | text | opcional | |
| status | text | `implantacao`, `ativa`, `pausada` (padrão `implantacao`) | `pausada` = n8n não responde |
| mensalidade_centavos | integer | padrão 0 | vira receita automática no Dashboard |
| criada_em | timestamptz | automático | |

As 4 tabelas abaixo têm **uma linha por clínica** (`clinica_id` é a chave e aponta para
`clinicas.id`; apagar a clínica apaga a linha). Elas são criadas junto com a clínica.

### `clinica_whatsapp`
| Campo | Tipo | Regras | O que é |
|---|---|---|---|
| clinica_id | uuid | chave → clinicas | |
| instancia | text | **único**, opcional | nome da instância na Evolution (ex.: `syn-teste`) |
| status | text | `sem_instancia`, `desconectado`, `conectando`, `conectado` | |
| atualizado_em | timestamptz | automático | |
| foto | text | opcional | foto de perfil do WhatsApp (imagem pequena em texto) |
| foto_atualizada_em | timestamptz | opcional | a foto é atualizada a cada 6 h |
| numero | text | opcional | número conectado |
| nome_perfil | text | opcional | nome do perfil no WhatsApp |

### `clinica_telegram`
| Campo | Tipo | O que é |
|---|---|---|
| clinica_id | uuid | chave → clinicas |
| chat_id | text | ID do grupo da clínica no Telegram (`-100…`) |
| link | text | link de convite do grupo |

### `clinica_ia`
| Campo | Tipo | Padrão | O que é |
|---|---|---|---|
| clinica_id | uuid | | chave → clinicas |
| ligada | boolean | `false` | a IA responde ou não |
| prompt | text | `''` | instruções da IA para essa clínica |
| modelo | text | `''` | ex.: `claude-haiku-5-5` |
| limite_mensal_centavos | integer | 0 | 0 = sem limite |
| gasto_mes_centavos | integer | 0 | o n8n soma a cada resposta e zera todo dia 1º |

### `clinica_regras`
| Campo | Tipo | Padrão | O que é |
|---|---|---|---|
| clinica_id | uuid | | chave → clinicas |
| horarios | jsonb | `{}` | `{"seg":[["08:00","18:00"]], "sab":[], …}`; dia vazio = fechado |
| numeros_ignorados | text[] | `{}` | números (só dígitos, com 55) que a IA nunca responde |
| pausa_humana_minutos | integer | 120 | depois que um humano responde, a IA espera esse tempo |

## Atendimento (o n8n grava, o painel mostra)

### `contatos` — pacientes de cada clínica
| Campo | Tipo | Regras |
|---|---|---|
| id | uuid | chave |
| clinica_id | uuid | → clinicas, apaga junto |
| telefone | text | obrigatório |
| nome | text | opcional |
| criado_em | timestamptz | automático |

Único: (`clinica_id`, `telefone`) — o mesmo número só aparece uma vez por clínica.

### `conversas`
| Campo | Tipo | Regras |
|---|---|---|
| id | uuid | chave |
| clinica_id | uuid | → clinicas, apaga junto |
| contato_id | uuid | → contatos, apaga junto |
| status | text | `aberta` (padrão) ou `encerrada` |
| transferida | boolean | padrão `false`; `true` = passou para humano |
| iniciada_em | timestamptz | automático |
| encerrada_em | timestamptz | opcional |

Índice: `conversas_clinica_idx` em (`clinica_id`, `iniciada_em`).

### `mensagens`
| Campo | Tipo | Regras |
|---|---|---|
| id | uuid | chave |
| clinica_id | uuid | → clinicas, apaga junto |
| conversa_id | uuid | → conversas, apaga junto |
| direcao | text | `entrada` ou `saida` |
| origem | text | `paciente`, `ia` ou `humano` |
| texto | text | obrigatório |
| criada_em | timestamptz | automático |

Índice: `mensagens_conversa_idx` em (`conversa_id`, `criada_em`).

### `eventos` — alimentam a aba Números
| Campo | Tipo | Regras |
|---|---|---|
| id | uuid | chave |
| clinica_id | uuid | → clinicas, apaga junto |
| conversa_id | uuid | → conversas, opcional (fica vazio se a conversa for apagada) |
| tipo | text | `mensagem_recebida`, `mensagem_respondida`, `lead`, `agendamento`, `transferencia` |
| dados | jsonb | padrão `{}` |
| criado_em | timestamptz | automático |

Índice: `eventos_clinica_idx` em (`clinica_id`, `criado_em`).

### `custos_ia` — histórico do gasto com IA
| Campo | Tipo | Regras |
|---|---|---|
| id | uuid | chave |
| clinica_id | uuid | → clinicas, apaga junto |
| centavos | integer | custo daquela resposta |
| criado_em | timestamptz | automático |

Índice: `custos_ia_data_idx` em (`criado_em`).

## Só do painel (o n8n não mexe)

### `auditoria`
| Campo | Tipo | O que é |
|---|---|---|
| id | uuid | chave |
| admin_id | uuid | → admins (fica vazio se o acesso for removido) |
| acao | text | ex.: `clinica.criar` (lista em seguranca.md) |
| alvo | text | o que foi mexido (id, e-mail, nome da chave) |
| antes, depois | jsonb | como estava e como ficou |
| sucesso | boolean | deu certo? |
| criado_em | timestamptz | automático |

Índice: `auditoria_data_idx` em (`criado_em`).

### `lancamentos` — dinheiro da SYN (Dashboard)
| Campo | Tipo | Regras |
|---|---|---|
| id | uuid | chave |
| tipo | text | `receita` ou `despesa` |
| categoria | text | receita: `mensalidade`, `implantacao`, `outra_receita`; despesa: `servidor`, `ia`, `ferramentas`, `impostos`, `marketing`, `pessoal`, `outra_despesa` |
| descricao | text | obrigatório |
| valor_centavos | integer | obrigatório |
| data | date | dia de competência |
| clinica_id | uuid | → clinicas, opcional |
| automatico | boolean | `true` = mensalidade gerada pelo painel |
| chave_automatica | text | **único**; evita gerar a mesma mensalidade 2 vezes (`mensalidade:<clínica>:2026-11`) |
| criado_por | uuid | → admins |
| criado_em | timestamptz | automático |

Índice: `lancamentos_data_idx` em (`data`).

### `integracoes` — chaves de API (cifradas)
| Campo | Tipo | O que é |
|---|---|---|
| nome | text | chave, ex.: `EVOLUTION_API_KEY` |
| valor_cifrado | text | valor embaralhado com AES-256-GCM |
| atualizado_em | timestamptz | |
| atualizado_por | uuid | → admins |

### `verificacoes_api` — resultado da última conferência de cada chave
| Campo | Tipo | O que é |
|---|---|---|
| nome | text | chave |
| ok | boolean | `true` válida, `false` inválida, vazio = não deu para conferir |
| detalhe | text | mensagem mostrada na tela |
| verificada_em | timestamptz | |

### `crm_contatos` — clientes e possíveis clientes da SYN
| Campo | Tipo | Regras |
|---|---|---|
| id | uuid | chave |
| empresa | text | obrigatório |
| responsavel, telefone, email, nicho, cidade, origem, observacoes | text | opcionais |
| etapa | text | `novo` (padrão), `conversando`, `proposta`, `fechado`, `perdido` |
| valor_mensal_centavos | integer | padrão 0 |
| proximo_contato | date | opcional |
| clinica_id | uuid | → clinicas, preenchido quando vira cliente |
| criado_por | uuid | → admins |
| criado_em, atualizado_em | timestamptz | automáticos |

Índice: `crm_etapa_idx` em (`etapa`).

### `crm_notas`
| Campo | Tipo | Regras |
|---|---|---|
| id | uuid | chave |
| contato_id | uuid | → crm_contatos, apaga junto |
| admin_id | uuid | → admins |
| texto | text | obrigatório |
| criado_em | timestamptz | automático |

Índice: `crm_notas_contato_idx` em (`contato_id`, `criado_em`).

### `preferencias` — configurações gerais
| Campo | Tipo | O que é |
|---|---|---|
| chave | text | chave, ex.: `cores_painel` |
| valor | jsonb | o valor (ex.: as cores escolhidas em Aparência) |
| atualizado_em | timestamptz | |
| atualizado_por | uuid | → admins |

## Migrations (como o banco é criado e atualizado)

- "Migration" é um arquivo SQL que cria ou muda tabelas. Ficam em `frontend/painel-admin/migracoes/`:

| Arquivo | O que fez |
|---|---|
| `0000_inicial.sql` | Acesso, clínicas e configuração, atendimento, auditoria |
| `0001_financeiro_e_google.sql` | `custos_ia`, `lancamentos`, mensalidade das clínicas, foto do admin |
| `0002_crm_apis_presenca.sql` | `integracoes`, `crm_contatos`, `crm_notas`, `sessoes.visto_em` |
| `0003_foto_whatsapp.sql` | foto, número e nome do perfil em `clinica_whatsapp` |
| `0004_verificacoes_api.sql` | `verificacoes_api` |
| `0005_preferencias.sql` | `preferencias` |

- **Rodam sozinhas:** quando o painel liga e abre o banco pela primeira vez, ele aplica as que
  faltam, na ordem. Não precisa rodar comando. O Postgres guarda quais já rodaram numa tabela
  própria (`drizzle.__drizzle_migrations`).
- **Para mudar o banco** (só a área `/banco`): editar `src/db/schema.ts` → rodar
  `npm run db:gerar` (cria o próximo arquivo `000N_….sql`) → conferir o SQL → testes → commit.
  No próximo deploy o painel aplica sozinho.
- **Nunca** editar uma migration que já foi para o servidor. Sempre criar uma nova.
- Antes de uma migration que apaga ou renomeia algo: fazer backup (ver [operacao.md](operacao.md)).
