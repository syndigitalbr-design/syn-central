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
| papel | text | `total` (padrão) ou `leitura` | tipo de acesso: só leitura vê tudo e não muda nada. Migration 0010 |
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
| vencimento_dia | integer | padrão 10 | dia do mês em que a mensalidade vence (1 a 28). Migration 0009 |
| criada_em | timestamptz | automático | |
| n8n_pasta_id | text | opcional | pasta "Cliente — \<nome\>" no n8n (0006) |
| n8n_fluxo_id | text | opcional | fluxo "Lógica — \<nome\>"; **o motor do n8n chama a lógica por este ID** (0006) |
| excluida_em | timestamptz | opcional | **lixeira**: preenchido = some das listas e o motor **não atende** (0006) |
| apagar_em | timestamptz | opcional | quando sai da lixeira e é apagada de vez (excluída + 30 dias) (0006) |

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
| numero_esperado | text | opcional | número que a clínica deve conectar (digitado ao criar e conferido na Evolution), só dígitos com 55 (0012) |
| nome_perfil | text | opcional | nome do perfil no WhatsApp |
| instancia_chave_cifrada | text | opcional | chave própria da instância na Evolution, **cifrada** (0006) |
| webhook_ok | boolean | padrão `false` | a instância está mandando as mensagens para o motor? (0006) |
| webhook_url | text | opcional | endereço do motor configurado na instância (0006) |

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
| limite_mensal_centavos | integer | 0 | em **centavos de dólar** desde 23/11/2026 (US$ 20,00 = 2000); 0 = sem limite |
| gasto_mes_centavos | integer | 0 | em **centavos de dólar**; o painel soma a cada resposta da IA e zera na virada do mês |
| modo_resposta | text | `desligado` | `desligado` (só grava), `ia` (o painel responde). `teste` saiu do painel em 23/11 (0016 passou para `desligado`). `ligada` = (modo `ia`) (0008) |
| mensagem_teste | text | "Olá! Esta é uma resposta de teste…" | vai exatamente como escrita; sem 🤖 desde a 0015 (0008) |
| numeros_teste | text[] | `{}` | modo teste: se preenchida, **só** estes números são processados (0008) |
| prompt_rascunho | text | vazio | rascunho do simulador; só vale depois de **Publicar** (o motor usa `prompt`, o publicado) (0011) |
| prompt_rascunho_por / prompt_rascunho_em | uuid / timestamptz | vazio | quem mexeu no rascunho e quando (salvo sozinho, aparece ao vivo) (0016) |
| gasto_mes_microdolares | bigint | 0 | gasto do mês exato, em milionésimos de dólar; `gasto_mes_centavos` acompanha. Zera no virar do mês (0016) |
| custo_pendente_microreais | bigint | 0 | sobra em milionésimos de real que ainda não virou 1 centavo em `custos_ia` (0016) |
| followup_ligado / followup_horas / followup_max / followup_instrucao | boolean / integer / integer / text | `false` / 24 / 1 / `''` | follow-up com IA do cliente (aba Base de dados): ligado, horas sem resposta antes de mandar (1 a 168), no máximo quantas vezes seguidas (1 a 5) e como fazer (0030) |
| comportamento_ids | text[] | vazio (null) | comportamentos da IA escolhidos para este cliente (ids dos nichos e subnichos de Configurações → Comportamento da IA; ficam em `preferencias`, chave `ia.comportamento`; a lista de antes do catálogo de 30/11/2026 está guardada na chave `ia.comportamento.catalogo`, que também marca que o catálogo já foi cadastrado; o subnicho aponta para o nicho em `nichoId`). null = o padrão (as marcadas como Padrão lá); lista vazia = nenhum (0028) |

### `respostas_ia` — cada mensagem que o atendente do painel olhou (0016)
| Campo | Tipo | Regras | O que é |
|---|---|---|---|
| id | uuid | chave | |
| mensagem_id | uuid | → `mensagens.id`, **único**, apaga junto | a mensagem do contato (trava: nunca responde duas vezes) |
| clinica_id, conversa_id | uuid | | |
| status | text | `processando`, `respondida`, `pulada`, `agrupada`, `erro` | |
| motivo | text | vazio | por que pulou ou o erro |
| resposta, modelo | text | vazio | o que a IA mandou e com qual modelo |
| custo_microdolares | bigint | 0 | |
| criado_em | timestamptz | automático | |

O n8n **não** acessa esta tabela.

### `prompt_versoes` — histórico de publicações do prompt (0011)
| Campo | Tipo | Regras | O que é |
|---|---|---|---|
| id | uuid | chave | |
| clinica_id | uuid | → `clinicas.id`, apaga junto | |
| texto | text | obrigatório | o prompt publicado |
| publicado_por | uuid | → `admins.id` (vazio se o acesso for removido) | quem publicou |
| publicado_em | timestamptz | automático | |

O n8n **não** acessa esta tabela.

### `clinica_regras`
| Campo | Tipo | Padrão | O que é |
|---|---|---|---|
| clinica_id | uuid | | chave → clinicas |
| horarios | jsonb | `{}` | `{"seg":[["08:00","18:00"]], "sab":[], …}`; dia vazio = fechado |
| numeros_ignorados | text[] | `{}` | números (só dígitos, com 55) que a IA nunca responde |
| pausa_humana_minutos | integer | 90 | minutos sem ninguém da empresa falar para a IA voltar sozinha na conversa (só passou a valer de verdade em 27/12/2026; antes eram 12 h fixas no código) |
| mensagens | jsonb | `{}` | `{"boasVindas": "…", "foraDoHorario": "…", "passandoParaHumano": "…"}`; vazio = padrão do motor (0006) |

## Controle e orquestração (0006)

Plano completo: [specs/2026-11-18-controle-e-orquestracao.md](../specs/2026-11-18-controle-e-orquestracao.md).

### `recursos_controle`: o que mora no Controle (área interna da SYN)
| Campo | Tipo | O que é |
|---|---|---|
| id | uuid | chave |
| tipo | text | `grupo_whatsapp`, `grupo_telegram`, `instancia`, `automacao` |
| nome, slug | text, **únicos** | ex.: "SYN \| Atualizações" / `syn-atualizacoes` |
| instancia, instancia_chave_cifrada | text | tipo `instancia`: nome na Evolution (**único**) e a chave dela, cifrada |
| whatsapp_grupo_id | text | tipo `grupo_whatsapp`: `…@g.us` |
| recurso_instancia_id | uuid | tipo `grupo_whatsapp`: por qual instância do Controle o grupo fala |
| telegram_chat_id | text | grupo do Telegram ligado |
| config | jsonb | o que for próprio do recurso |
| n8n_pasta_id, n8n_fluxo_id | text | pasta "Controle — \<nome\>" e fluxo "Lógica — \<nome\>" |
| criado_em, excluido_em, apagar_em | timestamptz | criação e lixeira (30 dias) |

O **Controle em si não é uma linha**: é uma área fixa do painel, por isso não pode ser excluído.

### `etapas_provisao`: situação de cada etapa de montagem (✅/⏳/❌ na tela)
| Campo | Tipo | O que é |
|---|---|---|
| id | uuid | chave |
| alvo_tipo, alvo_id | text, uuid | `clinica` ou `recurso` + o id (sem chave estrangeira: a etapa "apagar" sobrevive ao alvo) |
| operacao | text | `criar`, `sincronizar`, `excluir` |
| etapa | text | ex.: `evolution.instancia`, `evolution.webhook`, `n8n.pasta`, `n8n.fluxo` |
| ordem | integer | ordem na tela |
| status | text | `pendente`, `fazendo`, `ok`, `erro`, `pulada` |
| detalhe | text | mensagem curta para a tela |
| tentativas | integer | quantas vezes rodou |
| atualizado_em | timestamptz | — |

**Único** por (alvo_tipo, alvo_id, operacao, etapa): rodar de novo atualiza a mesma linha.
Código: `src/lib/provisao.ts` (executor) e `src/components/montagem.tsx` (quadro na tela).

### `modelo_padrao`: configuração inicial de clínica nova (uma linha só, `id = 1`)
`prompt`, `modelo_ia`, `limite_mensal_centavos`, `horarios`, `pausa_humana_minutos`, `mensagens`,
`atualizado_em`, `atualizado_por`. Uma trava (`CHECK id = 1`) impede uma segunda linha.

### `telegram_grupos`: grupos onde o bot do Telegram foi adicionado (o **n8n grava**)
| Campo | Tipo | O que é |
|---|---|---|
| chat_id | text | chave (`-100…`) |
| titulo | text | nome do grupo |
| situacao | text | `membro`, `admin`, `saiu` |
| vinculado_tipo, vinculado_id | text, uuid | clínica ou recurso ligado (o **painel** grava) |
| visto_em | timestamptz | última notícia do Telegram |

## Atendimento (o n8n grava, o painel mostra)

> Desde a migration **0007**, contatos, conversas e mensagens pertencem a **uma clínica OU a um
> recurso do Controle** (`clinica_id` ou `recurso_id`; o banco exige exatamente um: travas
> `*_um_dono`). O SQL que o n8n usa: [contrato-n8n.sql](../specs/contrato-n8n.sql).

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

### Colunas da migration 0007 (conversas no Controle)
| Tabela | Campo | O que é |
|---|---|---|
| contatos, conversas, mensagens | `recurso_id` | dono quando é do Controle (→ `recursos_controle`); `clinica_id` vazio nesse caso |
| contatos | `ia_ligada` (padrão `true`) | IA **só deste contato**; o painel muda (Auditoria `ia.contato.*`) |
| mensagens | `whatsapp_id` (**único**) | `key.id` do WhatsApp: impede gravar a mesma mensagem duas vezes |
| mensagens | `autor_nome`, `autor_numero` | em grupo: quem escreveu |
| recursos_controle | `ia_ligada` (padrão `false`) | IA geral do recurso (Auditoria `ia.recurso.*`) |

Regras novas: `contatos` único por (`recurso_id`, `telefone`) além de (`clinica_id`, `telefone`);
`conversas_uma_aberta` = no máximo uma conversa `aberta` por contato.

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

### `opcoes` — áreas e categorias editáveis (0013)
Configurações → **Nichos e categorias**. `valor` é o código guardado em `clinicas.nicho` e
`lancamentos.categoria` (nunca muda); `nome` é o que aparece na tela (pode mudar).
| Campo | Tipo | Regras | O que é |
|---|---|---|---|
| id | uuid | chave | |
| lista | text | `area`, `receita` ou `despesa` | qual lista |
| valor | text | **único por lista** | código (ex.: `estetica`, `aluguel`); receita e despesa nunca repetem o mesmo código |
| nome | text | obrigatório | nome na tela (ex.: "Estética") |
| ordem | integer | padrão 0 | posição na lista |
| criado_em | timestamptz | automático | |

A migration 0013 já cria as áreas e categorias que existiam fixas no código. O n8n não acessa esta tabela.

### `lancamentos` — dinheiro da SYN (Dashboard)
| Campo | Tipo | Regras |
|---|---|---|
| id | uuid | chave |
| tipo | text | `receita` ou `despesa` |
| categoria | text | código de uma categoria da tabela `opcoes` (lista `receita` ou `despesa`, editável em Configurações → Nichos e categorias). Padrão: receita `mensalidade`, `implantacao`, `outra_receita`; despesa `servidor`, `ia`, `ferramentas`, `impostos`, `marketing`, `pessoal`, `outra_despesa` |
| descricao | text | obrigatório |
| valor_centavos | integer | obrigatório |
| data | date | dia de competência |
| clinica_id | uuid | → clinicas, opcional |
| automatico | boolean | `true` = mensalidade gerada pelo painel |
| chave_automatica | text | **único**; evita gerar a mesma mensalidade 2 vezes (`mensalidade:<clínica>:2026-11`) |
| pago_em | date | vazio = não pago | mensalidade: dia em que a clínica pagou (Dashboard → Por clínica). Migration 0009 |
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
| responsavel, telefone, email, nicho, cidade, origem, observacoes | text | opcionais. **`responsavel` = nome do contato** e **`nicho` = segmento** na prospecção |
| etapa | text | `lead_frio` (padrão), `primeiro_contato`, `respondeu`, `conversando`, `reuniao`, `proposta`, `negociacao`, `fechado`, `perdido` (0014; antes `novo` virou `lead_frio`) |
| valor_mensal_centavos | integer | padrão 0 |
| proximo_contato | date | opcional. Mantido em dia junto com `proximo_followup_em` (só para dar para desfazer a 0014) |
| cargo, instagram, linkedin_url, whatsapp, site, motivo_perda | text | opcionais (0014) |
| canal_origem | text | `instagram`, `linkedin`, `whatsapp`, `cold_call`, `cold_email`, `indicacao`, `outro` (0014) |
| temperatura | text | `frio` (padrão), `morno`, `quente` (0014) |
| tags | text[] | padrão vazio (0014) |
| responsavel_id | uuid | → admins: quem da SYN cuida do lead (0014) |
| proximo_followup_em | timestamptz | próximo passo, com hora. Lead ativo sem isto = alerta (0014) |
| ultimo_contato_em | timestamptz | atualizado ao registrar interação (0014) |
| clinica_id | uuid | → clinicas, preenchido quando vira cliente |
| criado_por | uuid | → admins |
| criado_em, atualizado_em | timestamptz | automáticos |

Índices: `crm_etapa_idx` em (`etapa`), `crm_followup_idx` em (`proximo_followup_em`).

**Atrasado** (contador da Operação e selo no menu): lead ativo com `proximo_followup_em` vencido **ou**
sem contato (`ultimo_contato_em`, ou `criado_em` se nunca teve) há mais de `crm.atraso_dias` dias
(tabela `preferencias`, padrão 3). Meta diária de abordagens: `crm.meta_diaria` (padrão 30).

### Prospecção (0014): `crm_interacoes`, `crm_tarefas`, `crm_cadencias`, `crm_lead_cadencias`, `crm_templates`
| Tabela | Campos | O que é |
|---|---|---|
| `crm_interacoes` | contato_id (→ crm_contatos, apaga junto), tipo (`dm_instagram`, `msg_linkedin`, `whatsapp`, `ligacao`, `email`, `reuniao`, `nota`), direcao (`enviada`/`recebida`), resultado (`sem_resposta`, `respondeu`, `interessado`, `nao_interessado`, `caixa_postal`, `nao_atendeu`, `agendou`), conteudo, data, usuario_id | linha do tempo do lead. As anotações antigas (`crm_notas`) foram copiadas para cá como `nota` |
| `crm_tarefas` | contato_id (opcional), tipo (`followup`, `ligacao`, `reuniao`, `tarefa`), titulo, inicio, fim, local_ou_link, concluida, concluida_em, usuario_id, chave (única, evita duplicar tarefa de cadência), google_evento_id (para o Google Agenda, futuro) | agenda e aba Hoje |
| `crm_cadencias` | nome (único), passos (JSON: `[{dia, canal, texto}]`), ativa | sequências de contato. Já vem a "Padrão SYN (14 dias)": D0 DM Instagram → D2 WhatsApp → D4 ligação → D7 e-mail → D14 último toque |
| `crm_lead_cadencias` | contato_id, cadencia_id (únicos juntos), passo_atual, pausada, iniciada_em | lead dentro de uma cadência |
| `crm_templates` | canal (mesmos tipos da interação), nome, texto com `{{nome}}` `{{empresa}}` `{{segmento}}` | modelos de mensagem (já vem um por canal) |

**Desfazer a 0014** (só à mão): `migracoes/reverter/0014_desfazer.sql` (devolve as etapas antigas e o
`proximo_contato`, apaga as tabelas e colunas novas; `crm_notas` nunca foi apagada). Testado numa cópia
do banco do PC em 23/11/2026.

### `crm_notas` (antiga: desde a 0014 o painel grava em `crm_interacoes`; fica para dar para desfazer)
| Campo | Tipo | Regras |
|---|---|---|
| id | uuid | chave |
| contato_id | uuid | → crm_contatos, apaga junto |
| admin_id | uuid | → admins |
| texto | text | obrigatório |
| criado_em | timestamptz | automático |

Índice: `crm_notas_contato_idx` em (`contato_id`, `criado_em`).

### `crm_cliente` — o funil de cada clínica no painel do cliente (0036)
CRM **do cliente** (28/11/2026), separado do CRM de vendas da SYN (`crm_contatos`). Uma linha por
contato da clínica; contato sem linha aparece em "Novos contatos". Grupos do WhatsApp ficam de fora.
| Coluna | O que é |
|---|---|
| `clinica_id` | a clínica dona (apagar a clínica apaga o funil) |
| `contato_id` | o contato (único; apagar o contato apaga a linha) |
| `etapa` | `chave` da etapa (as da clínica em `crm_cliente_etapas`; sem nenhuma, as padrão `novo`, `conversando`, `agendado`, `cliente`, `perdido`) |
| `interesse`, `origem`, `responsavel`, `email`, `etiquetas`, `motivo_perda` | dados do negócio (0037) |
| `etapa_desde` | quando entrou na etapa atual (0037) |
| `valor_centavos` | quanto o cliente vale para a empresa (0 = não informado) |
| `notas` | anotações livres (até 5.000 letras) |
| `proximo_contato` | data do próximo contato (vazio = nenhum) |
| `criado_em`, `atualizado_em` | quando entrou e quando mudou |

Código: `src/lib/cliente/crm.ts` (+ teste). A clínica vem sempre da sessão; um contato de outra
clínica nunca é lido nem alterado. Integração com outro CRM (do cliente): a configurar no admin (pendente).

### `crm_cliente_etapas` e `crm_cliente_atividades` (0037)
- **`crm_cliente_etapas`**: as etapas do funil de cada clínica (`chave` única por clínica, `nome`, `tipo` aberta/ganho/perdido, `ordem`). Vazio = as padrão.
- **`crm_cliente_atividades`**: histórico do contato: `tipo` nota, tarefa, etapa ou sistema; `texto`, `vence_em`, `feita_em`, `autor`. Tarefa aberta = `tipo` tarefa sem `feita_em`.

### `avisos_grupo` — cada aviso mandado num grupo do WhatsApp (0037)
`recurso_id` (o grupo), `clinica_id`, `tipo`, `chave` (única por grupo: o mesmo acontecimento nunca avisa duas vezes), `texto`, `status` (enviando, enviado, silenciado, erro), `via` (n8n ou painel), `detalhe`, `criado_em`.

### `preferencias` — configurações gerais
| Campo | Tipo | O que é |
|---|---|---|
| chave | text | chave, ex.: `cores_painel` |
| valor | jsonb | o valor (ex.: as cores escolhidas em Aparência) |
| atualizado_em | timestamptz | |
| atualizado_por | uuid | → admins |

Dias específicos do horário da IA (31/12/2026): chave `horario-ia-dias:<clinica_id>`, valor `{ dias: [{ data, modo, de, ate }] }`.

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
| `0026_lancamento_datas.sql` | `lancamentos.inicio_em`, `expira_em`, `dia_vencimento` (serviço contratado). Só acrescenta |
| `0027_modelos_quebra_linha.sql` | Só dados: nos modelos de mensagem da 0014, troca o texto `\n` (barra + n) pela quebra de linha de verdade. Não muda tabelas |
| `0028_comportamento_por_cliente.sql` | `clinica_ia.comportamento_ids` (escolha do comportamento da IA por cliente; vazio = o padrão). Só acrescenta |
| `0029_metas.sql` | Tabela `crm_metas` (pessoa_id vazio = equipe, periodo dia/semana/mes, tipo, alvo). A meta antiga `crm.meta_diaria` vira a meta da equipe "contatos por dia". Só acrescenta |
| `0030_followup_ia.sql` | Campos de follow-up em `clinica_ia` e tabela `followups_ia` (conversa, cliente, status processando/enviado/pulado/erro, motivo, texto, mensagem enviada, custo; no máximo um "processando" por conversa). Só acrescenta |
| `0031_google.sql` | Tabela `google_contas` (dono = "syn" ou o id do acesso, e-mail, nome, foto, refresh token **cifrado**, escopos) e `crm_tarefas.google_sincronizado` (o que foi mandado ao Google por último). Só acrescenta |
| `0032_painel_cliente.sql` | Tabelas `usuarios_cliente` (clinica_id, nome, e-mail único, senha com hash, bloqueio após 5 erros, último login, quem criou) e `sessoes_cliente` (token com hash, último uso; vale 30 dias sem usar). Login do painel do cliente, separado dos acessos da SYN. Só acrescenta |
| `0033_foto_cliente.sql` | `usuarios_cliente.foto_url` (foto do perfil do cliente, como a dos acessos da SYN). Só acrescenta |
| `0034_plano_e_fora_do_horario.sql` | `clinicas.plano` (nome do plano no painel do cliente; vazio = "SYN") e `clinica_regras.responder_fora_horario` (liga = a IA responde mesmo fora do horário; padrão desligado). Só acrescenta |
| `0035_admins_painel_cliente.sql` | Tabelas `admins_painel_cliente` (login livre único, nome, senha com hash, bloqueio após 5 erros, último login, quem criou) e `sessoes_admin_painel_cliente` (token com hash, `clinica_id` = o cliente que ele está vendo, último uso). Administradores do painel do cliente, separados dos logins dos clientes e dos acessos do admin. Só acrescenta |
| `0036_crm_cliente.sql` | Tabela `crm_cliente` (funil do CRM no painel do cliente: etapa, valor, notas, próximo contato, um por contato). Só acrescenta. Desfazer: `migracoes/reverter/0036_desfazer.sql` |
| `0037_crm_completo_e_avisos.sql` | Colunas novas em `crm_cliente` e as tabelas `crm_cliente_etapas`, `crm_cliente_atividades` e `avisos_grupo`. Só acrescenta. Desfazer: `migracoes/reverter/0037_desfazer.sql` |
| `0025_lancamento_recorrente.sql` | `lancamentos.recorrente` (repete todo mês: entra na previsão). Só acrescenta |
| `0024_clientes_ordem.sql` | `clinicas.ordem` (posição arrastada em Clientes; vazio = depois, por nome). Só acrescenta |
| `0023_fotos_contatos.sql` | `contatos.foto` e `foto_atualizada_em` (foto do WhatsApp do contato, buscada de minuto em minuto, validade 24 h). Só acrescenta |
| `0022_ia_contexto.sql` | `clinica_ia.agenda_ligada` (padrão desligado = a IA nunca agenda) e tabela `base_conhecimento` (nome, origem texto/arquivo, texto, ativo). Só acrescenta |
| `0021_pausa_humana.sql` | `conversas.ia_pausada_ate` e `ia_pausa_codigo`: humano assumiu, IA parada 12 h ou até "IA <código>" no grupo de alertas / botão em Conversas. Só acrescenta |
| `0020_ia_tokens.sql` | `respostas_ia.tokens_entrada`, `tokens_saida` e `resposta_mensagem_id` (a mensagem que a IA mandou). Só acrescenta |
| `0019_ia_numeros.sql` | `clinica_ia.numeros_ia`: números que a IA responde (vazio = todos). Só acrescenta |
| `0018_ia_espera_e_limpeza.sql` | `clinica_ia.espera_segundos` (padrão 5). **Apaga** do histórico (`mensagens`) as respostas automáticas de teste do n8n e os "SIIIIIUUUUUU", e limpa esses textos de `mensagem_teste` (pedido do Matheus) |
| `0017_whatsapp_desconectado.sql` | `clinica_whatsapp.desconectado_em`: quando o painel desconectou; enquanto preenchido, um "conectado" da Evolution é tratado como velho. Some ao gerar QR/código novo. Só acrescenta |
| `0016_ia_no_whatsapp.sql` | `respostas_ia`; em `clinica_ia`: `gasto_mes_microdolares`, `custo_pendente_microreais`, `prompt_rascunho_por`, `prompt_rascunho_em`; quem estava no modo `teste` vai para `desligado` |
| `0008_modo_resposta.sql` | `modo_resposta`, `mensagem_teste`, `numeros_teste` em `clinica_ia`; quem estava com a IA ligada fica no modo `ia`. Só acrescenta |
| `0007_conversas_controle.sql` | Conversas também no Controle: `recurso_id` em `contatos`, `conversas`, `mensagens` (e `clinica_id` deixa de ser obrigatório; exatamente um dos dois); `contatos.ia_ligada` (IA por contato); `mensagens.whatsapp_id` (único), `autor_nome`, `autor_numero`; no máximo **uma conversa aberta por contato** (`conversas_uma_aberta`); `recursos_controle.ia_ligada`. Cria os recursos **"syn-teste (provisória)"** e **"SYN \| Teste IA"** (IDs fixos `…c001` e `…c002`). Só afrouxa/acrescenta, não apaga |
| `0006_controle_orquestracao.sql` | `recursos_controle`, `etapas_provisao`, `modelo_padrao`, `telegram_grupos`; IDs do n8n e lixeira em `clinicas`; chave e webhook da instância em `clinica_whatsapp`; `mensagens` em `clinica_regras`. **Só acrescenta** |

- **Rodam sozinhas:** quando o painel liga e abre o banco pela primeira vez, ele aplica as que
  faltam, na ordem. Não precisa rodar comando. O Postgres guarda quais já rodaram numa tabela
  própria (`drizzle.__drizzle_migrations`).
- **Para mudar o banco** (só a área `/banco`): editar `src/db/schema.ts` → rodar
  `npm run db:gerar` (cria o próximo arquivo `000N_….sql`) → conferir o SQL → testes → commit.
  No próximo deploy o painel aplica sozinho.
- **Nunca** editar uma migration que já foi para o servidor. Sempre criar uma nova.
- Antes de uma migration que apaga ou renomeia algo: fazer backup (ver [operacao.md](operacao.md)).

- `0038_agenda_google.sql` (02/12/2026): `clinica_ia.agenda_calendario` (ID da agenda do Google do cliente, compartilhada com o Google da SYN; vazio = sem agenda real) e `clinica_ia.agenda_duracao_min` (duração de um atendimento, padrão 60). Só acrescenta.
- `0039_areas_por_pessoa.sql` (02/12/2026): `admins.areas_bloqueadas` (text[], padrão vazio): áreas do painel que a pessoa não vê. Só acrescenta.
- `0040_aniversario.sql` (02/12/2026): `admins.aniversario` (texto "DD/MM", padrão vazio) para o parabéns da frase do dia no Início. Só acrescenta.
- `0041_ritmo_e_fila.sql` (02/12/2026): `clinica_ia.ritmo_modo` ("padrao" | "realista") e `clinica_ia.ritmo` (jsonb, ajustes do realista) e a tabela **`envios_ia`** (fila de partes de cada resposta da IA: texto, hora de começar a digitar, quanto tempo digita e status pendente/enviando/enviada/cancelada/erro). Desenho: `docs/superpowers/specs/2026-12-02-ritmo-ia-design.md`.
- `0042_audio.sql` (02/12/2026): `clinica_ia.audio_ligado` (a IA ouve áudio; limites por plano em `src/lib/audio-ia.ts`). Só acrescenta.
- `0043_contratos.sql` (03/12/2026): `admins.contratos_liberado` e as tabelas `contrato_modelos`, `contratos` e `contrato_arquivos`. Texto, campos e arquivos ficam cifrados (AES-256-GCM com a `APP_SECRET_KEY`). Código em `src/lib/contratos/`.
- `0044_livro_de_gastos.sql` (03/12/2026): tabela `gastos_ia` (livro de gastos da IA, nunca apagado: tipo resposta/followup/audio/simulador/resumo, tokens e custo em milionésimos de dólar; `conversa_id` e `contato_id` sem ligação, para sobreviver a apagar conversas) e cópia dos gastos que já existiam em `respostas_ia` e `followups_ia`. Gravado por `contarCusto` (`src/lib/ia-atendente.ts`). Desde 23/12/2026 o `tipo` (coluna de texto, sem mudar a tabela) aceita também `grupo`, `formulario` e `analise`, que antes iam como `outro`; os gastos dos grupos e dos áudios levam `conversa_id` e `contato_id`.
- `0050_whatsapp_meta.sql` (03/12/2026): API oficial da Meta por cliente. `clinica_whatsapp.conexao` (evolution/meta), `meta_phone_number_id` (único), `meta_waba_id`, `meta_token_cifrado`, `meta_pin_cifrado`, `meta_numero`, `meta_nome`, `meta_qualidade`, `meta_limite`, `meta_status`, `meta_erro`, `meta_conferido_em`; `mensagens.status_entrega` (sent/delivered/read/failed) e `status_erro`. Detalhes: [whatsapp-oficial.md](whatsapp-oficial.md).
- `0051_modelos_meta.sql` (03/12/2026): janela de 24 h da Meta. `clinica_whatsapp.meta_modelos` (jsonb: qual modelo cada automação do cliente usa) e `envios_ia.modelo` (jsonb `{tipo, variaveis}`: como mandar o lembrete como modelo fora das 24 h). Detalhes: [whatsapp-oficial.md](whatsapp-oficial.md).
- `0052_gastos_meta.sql` (03/12/2026): tabela `meta_gastos` (gastos copiados da Meta por dia, número, categoria e tipo; custo em milionésimos da moeda da conta) e `mensagens.modelo` (o modelo usado quando a mensagem saiu como modelo). Detalhes: [whatsapp-oficial.md](whatsapp-oficial.md).
- `0053_prospeccao_ia.sql` (03/12/2026): `crm_contatos.bairro` e `crm_contatos.porque` (o porquê de ser um bom lead), para a prospecção com IA.
- `0054_google_agenda_cliente.sql` (03/12/2026): `google_contas.status` ("conectado" ou "revogado") e `google_contas.calendario` (qual agenda da conta a IA usa, padrão "primary") para o Google Agenda conectado pelo próprio cliente (dono `clinica:<id>`), e `clinica_ia.agenda_fuso` (fuso horário da agenda, padrão America/Sao_Paulo).
- `0066_catalogos.sql` (28/12/2026): `base_conhecimento.catalogo` (o item é um catálogo cuidado pelo cliente), `link` e `vale_ate` (data). O PDF fica em `base_arquivos`, como os outros arquivos. Depois de `vale_ate` (no fuso do cliente) a IA não recebe o item, e `apagarVencidos` (`src/lib/catalogos.ts`, de 10 em 10 min) apaga o PDF ou o link; o nome e o resumo ficam. Quem vê a tela: `preferencias`, chave `catalogos:<clinica_id>`. Só acrescenta.
- `0065_pausa_humana_90min.sql` (27/12/2026): o padrão de `pausa_humana_minutos` passa de 120 para 90 em `clinica_regras` e `modelo_padrao`; quem estava em 120 (o padrão antigo, que o sistema não usava) vai para 90; as pausas de 12 h em andamento encurtam para 1h30 depois da última fala da equipe. Não cria nem apaga coluna.
- `0064_datas_especiais.sql` (24/12/2026): `clinica_agenda.datas_especiais` (jsonb, padrão `[]`): lista de `{tipo: "abre"|"evento"|"fechado", data, nome, das, ate, obs}`. "fechado" (31/12/2026, sem migration) = não abre nesse dia, para nada. "abre" = abre num dia que normalmente fecha; "evento" = promoção a mais no dia (ex.: happy hour extra). Editada pelo cliente (`/datas-especiais`) e pelo admin (aba Datas especiais), **à parte** do salvar da base da agenda. Usada em `src/lib/datas-especiais.ts` (bloco da IA depois do prompt) em `src/lib/agenda-ia.ts` (`aberturas`: horários livres do dia aberto) e em `src/lib/reservas.ts` (`extras`/`janelaDoDia`: o dia aberto aceita reserva de mesa).
- `0063_reservas_no_google.sql` (21/12/2026): coluna `reservas.google_evento_id` (o evento da reserva no Google Agenda do cliente; `src/lib/reservas-google.ts`). Só acrescenta.
- `0062_conversas_rapidas.sql` (21/12/2026): índice `respostas_ia_resposta_msg_idx` em `respostas_ia.resposta_mensagem_id` (abrir uma conversa em Conversas lia a tabela toda para achar os tokens de cada resposta da IA). Só acrescenta.
- `0061_reservas_de_mesa.sql` (18/12/2026): tabela `reservas` (reserva de mesa de restaurante, feita pela IA, pelo painel, pelo painel do cliente ou pelo grupo): `clinica_id`, `contato_id`/`conversa_id` (quem reservou pelo WhatsApp), `inicio` (o DIA da reserva; desde 26/12/2026 é gravado sempre às 12:00, porque a reserva não tem horário), `pessoas`, `nome`, `telefone`, `obs`, `status` (`confirmada`, `cancelada`, `chegou`, `nao_veio`), `origem` (`ia`, `painel`, `cliente`, `grupo`), `codigo` (4 números, usado no grupo: "cancelar 4821"), `teste` (reserva da Conversa de teste: não ocupa lugar), `lembrete_id` (lembrete ao cliente em `envios_ia`), `motivo`. O evento `reserva` (em `eventos`) alimenta o aviso no grupo. A configuração (dias, horários, lugares por noite, lembrete) fica em `preferencias` com a chave `reservas:<id do cliente>`. Código: `src/lib/reservas*.ts`.
- `0060` (18/12/2026): arquivos da Base de dados que a IA pode mandar no WhatsApp: tabela `base_arquivos`, colunas `base_conhecimento.ia_envia` e `envios_ia.arquivo_base_id`.
- `0059_ritmo_humanizado_padrao.sql` (11/12/2026): `clinica_ia.ritmo_modo` passa a ter padrão `"realista"` (humanizado) e todos os clientes que estavam no `"padrao"` passam para o humanizado.
- `0049_testes_ia.sql` (03/12/2026): `testes_ia_rodadas` (uma rodada de testes da IA de um cliente: quem rodou, modelo, custo) e `testes_ia_itens` (cada mensagem testada: categoria, mensagem, resposta, sinais, erro, `avaliacao` aprovada/reprovada, nota, quem avaliou e quando). Usadas em `src/lib/bateria-ia.ts` (aba IA → Testes da IA).
- `0048_lembrete_agenda.sql` (03/12/2026): `clinica_agenda.lembrete_horas` (padrão 24; 0 = sem lembrete) e `lembrete_texto` ("" = padrão). O lembrete é uma linha em `envios_ia` **sem `mensagem_id`**, criada quando a IA marca o horário; o carteiro manda na hora certa. Esses lembretes não "ocupam" a conversa (`conversaOcupada`) e não são cancelados junto com as partes de uma resposta. Em `eventos.dados` do agendamento: `lembreteId`, `remarcadoDe`/`remarcadoEm`, `cancelado`/`canceladoEm`/`motivoCancelamento`.
- `0047_indices_conversas.sql` (03/12/2026): índices `mensagens_clinica_data_idx` (mensagens de um cliente por data) e `conversas_contato_idx` (conversas de um contato), para as conversas pesadas e os relatórios. As conversas abrem com as 100 mensagens mais recentes (`historicoPaginado` em `src/lib/conversas.ts`, `?ver=` na URL).
- `0046_agenda_completa.sql` (03/12/2026): tabela `clinica_agenda` (uma linha por cliente), a **base da agenda**: `servicos` (nome, duração, preço, observação), `profissionais`, `antecedencia_min`, `dias_a_frente`, `intervalo_min` (folga entre atendimentos), `bloqueios` (dias fechados de/até), `pedir` (o que a IA pede antes de confirmar) e `combinados` (cancelamento, atraso, preparo, pagamento, chegada, confirmação, outros). Usada em `src/lib/agenda-config.ts` (aba Agenda, bloco da IA e duração do evento no Google) e em `src/lib/agenda-ia.ts` (horários livres). O horário de atendimento continua em `clinica_regras.horarios`.
- `0045_reuniao_sem_horario.sql` (03/12/2026): coluna `crm_tarefas.sem_horario` (reunião que vale o dia, sem hora marcada; o horário guardado é meio-dia de Brasília só para ordenar). Usado em `src/lib/reunioes.ts` (registrar reunião, duração, histórico e total de horas).
