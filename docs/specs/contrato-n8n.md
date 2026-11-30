# Contrato painel ↔ n8n

O painel **grava** a configuração (clínicas e recursos do Controle) no Postgres do painel. O n8n
**lê** essa configuração a cada mensagem e **grava** o que aconteceu (contatos, conversas,
mensagens, eventos). Mudar algo no painel vale na hora, sem abrir o n8n.

Área responsável pelo n8n: `/n8n`. Só a área `/banco` muda tabelas (veja CLAUDE.md).
Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md). Todos os campos e tipos:
[banco.md](../painel-admin/banco.md).

> **O SQL exato está em [contrato-n8n.sql](contrato-n8n.sql) e é TESTADO** pelo painel
> (`src/lib/contrato-n8n.test.ts`), rodando como `n8n_app`, só com as permissões do bloco
> `@permissoes`. Copie de lá para o nó **Postgres → Execute Query** do n8n, com os
> **Query Parameters** na ordem `$1, $2, …`. Não reescreva à mão.

## Acesso
- Banco `syn_central` no serviço `syn-central-db`. Endereço **interno** (o n8n roda na mesma VPS):
  host `agenciadeia_syn-central-db`, porta `5432`, SSL desligado.
- Usuário **`n8n_app`** (nunca o `syn` do painel). Passo a passo para criar:
  [deploy.md → Acesso do n8n ao banco](../painel-admin/deploy.md#acesso-do-n8n-ao-banco).
- A credencial fica no cofre de credenciais do n8n (tipo **Postgres**), nunca dentro do fluxo.

## Resumo: o que o n8n pode fazer em cada tabela

| Tabela | n8n | Campos que importam |
|---|---|---|
| `clinicas` | só lê | `id`, `nome`, `status`, `n8n_fluxo_id`, `excluida_em` (preenchido = **não atender**) |
| `clinica_whatsapp` | só lê | `instancia` (liga o webhook à clínica) |
| `clinica_telegram` | só lê | `chat_id` |
| `clinica_ia` | lê; muda só `ligada`, `modo_resposta` e `gasto_mes_centavos` | **`modo_resposta`** (`desligado` / `teste` / `ia`), `mensagem_teste`, `numeros_teste`, `prompt`, `modelo`, limites |
| `clinica_regras` | só lê | `horarios`, `numeros_ignorados`, `pausa_humana_minutos`, `mensagens` |
| `recursos_controle` | só lê | `whatsapp_grupo_id`, `ia_ligada` (**IA geral do recurso**), `telegram_chat_id`, `n8n_fluxo_id`, `excluido_em` |
| `contatos` | lê, cria, muda só `nome` | `telefone`, `nome`, **`ia_ligada` (IA só deste contato; quem muda é o painel)** |
| `conversas` | lê, cria, muda só `status`, `transferida`, `encerrada_em` | uma **aberta** por contato, no máximo |
| `mensagens` | lê, cria, muda só `origem` | `direcao`, `origem`, `texto`, **`whatsapp_id`** (único), `autor_nome`, `autor_numero` |
| `eventos` | só cria | `tipo`, `dados` |
| `custos_ia` | só cria | `clinica_id`, `centavos` |
| `telegram_grupos` | lê, cria, muda só `titulo`, `situacao`, `visto_em` | quando o bot entra/sai de um grupo |
| demais tabelas | **nenhum acesso** (testado) | `admins`, `sessoes`, `integracoes`, `auditoria`, `lancamentos`… |

## 1. Toda mensagem do WhatsApp (webhook da Evolution, `MESSAGES_UPSERT`)

Campos do webhook que importam: `instance`, `data.key.remoteJid`, `data.key.fromMe`,
`data.key.id`, `data.key.participant` (só em grupo), `data.pushName`, o texto
(`data.message.conversation` ou `data.message.extendedTextMessage.text`) e
`data.messageTimestamp`.

**Passo 1, de quem é? (bloco `@identificar`)**: `$1 = instance`, `$2 = remoteJid`,
`$3 = fromMe` (`'true'`/`'false'`). **Mudou em 19/11/2026** (era só `$1` e `$2`).
- **`ignorar = true` → PARE AQUI**: não responde, não grava, não manda para o Telegram. Acontece
  no modo **teste** com a lista "Responder só estes números" preenchida, quando a mensagem é de
  outro número, de um grupo, ou foi enviada pelo próprio celular conectado. O número bate com ou
  sem o 9º dígito.
- **`modo_resposta`** (bem separados, pedido do Matheus em 23/11/2026): `desligado` (só grava e mostra) ·
  **`teste`** (responde **só** o texto de `mensagem_teste`, exatamente como está; não chama a IA) ·
  **`ia`** (chama a IA com o pedido da seção "Pedido para a IA"; `mensagem_teste` não é usada).
  Recurso do Controle: `ia` se a IA dele estiver ligada, senão `desligado`.
- `ia_geral` = `modo_resposta <> 'desligado'` (e clínica não pausada).
- Clínica sem linha de Telegram ou de regras **continua sendo encontrada** (LEFT JOIN).
- Grupo cadastrado no Controle (ex.: "SYN | Teste IA", `120363413697043116@g.us`) → `dono_tipo = 'recurso'`.
- Senão, instância de uma clínica que não está na lixeira → `dono_tipo = 'clinica'`.
- **Nenhuma linha → não grava nada** (e, se quiser, avisa no Telegram interno).
- Devolve também `ia_geral`, `n8n_fluxo_id`, `telegram_chat_id` e, para clínica, as regras.

**Passo 2, gravar (bloco `@gravar_mensagem`)**: um comando só, que cria contato e conversa
se faltar e **nunca duplica** (o `whatsapp_id` é único: o mesmo webhook duas vezes grava uma vez).

| Parâmetro | O que mandar |
|---|---|
| `$1`, `$2` | `dono_tipo` e `dono_id` do passo 1 |
| `$3` telefone | conversa normal: número **só dígitos** (`remoteJid` sem `@s.whatsapp.net`); **grupo: o `remoteJid` inteiro** (`…@g.us`) |
| `$4` nome | `pushName` (num grupo, o nome do grupo; pode ser vazio) |
| `$5` | `data.key.id` |
| `$6` direção | `entrada` se `fromMe = false`; `saida` se `fromMe = true` |
| `$7` origem | `paciente` se `fromMe = false`; `ia` se foi o n8n que mandou; senão `humano` (alguém digitou no celular). **Sem 🤖 desde 23/11/2026** |
| `$8` | texto |
| `$9`, `$10` | **grupo:** `pushName` e o número de `data.key.participant` (só dígitos) de quem escreveu; fora de grupo: vazio |
| `$11` | `data.messageTimestamp` em data/hora ISO (vazio = agora) |

Devolve `mensagem_id` (vazio se já existia → **pare aqui**, é repetição), `contato_id`,
`conversa_id` e **`ia_contato`**.

**Passo 3, responde?** Responde só se **todas** forem verdade:
1. `ia_geral = true` (passo 1) **e** `ia_contato = true` (passo 2);
   o que mandar: `modo_resposta = 'teste'` → o texto de `mensagem_teste`; `'ia'` → a resposta da IA;
2. mensagem de entrada (`fromMe = false`). **Anti-loop sem 🤖 (23/11/2026):** a resposta do robô é
   gravada com o `key.id` da Evolution; se a mesma mensagem voltar pelo webhook, `@gravar_mensagem`
   devolve `mensagem_id` vazio (o `whatsapp_id` é único) e o fluxo **para** ali. A Evolution também
   não manda `MESSAGES_UPSERT` do que foi enviado pela API (verificado em 19/11);
3. clínica: número fora de `numeros_ignorados`, dentro de `horarios`, sem resposta `humano`
   nos últimos `pausa_humana_minutos`, e gasto abaixo do limite.

Hoje a IA **começa desligada** em tudo (clínica nova e recursos do Controle). Ligar é sempre no
painel, com confirmação. Nenhum bot responde no WhatsApp sem o Matheus autorizar.

**Passo 4, respondeu?** Grave a resposta com `@gravar_mensagem` (`saida`, `ia`, o `key.id`
devolvido pela Evolution). **Verificado em 19/11/2026:** a Evolution **não** manda
`MESSAGES_UPSERT` das mensagens enviadas pela API, então essa gravação direta é a única.
`@marcar_resposta_da_ia` continua no contrato como garantia, caso isso mude.

## WF 02 ligado ao banco (19/11/2026, Claude do navegador)

- Usuário `n8n_app` criado com as permissões do `@permissoes`; conferido (lê
  `recursos_controle`, recebe "permission denied" em `admins`).
- Credencial Postgres **"SYN | Banco do painel"** no n8n.
- **WF 02** (`gDV39ZxVv7vEtUUi`): `@identificar` → `@gravar_mensagem` → decide se responde
  (`ia_geral` + `ia_contato` + entrada; **exceção:** nos recursos do Controle,
  mensagens `fromMe` também são respondidas, porque o grupo de teste usa o número do Matheus) →
  envia pela Evolution → grava a resposta (`saida`, `ia`, `key.id` da Evolution). Atendimento
  desligado: só grava. **Telegram só para alertas** (desde 19/11/2026): não espelha mais cada mensagem; só 🆘 humano, 🔥 lead, 🔴 erro e 📊 resumo diário.
- **Pendente (Claude do navegador):** atualizar o WF 02 para o `@identificar` novo (3º parâmetro
  `fromMe`; parar em `ignorar`; modo `teste` responde `mensagem_teste`) e rodar no Console:
  `GRANT UPDATE (modo_resposta) ON clinica_ia TO n8n_app;`

## Entrada direta: as mensagens chegam no painel, não no n8n (23/11/2026)

- O webhook de cada instância (clientes e Controle) aponta para o **painel**, pela rede interna:
  `http://agenciadeia_syn-central:3000/api/whatsapp/entrada/<segredo>` (o segredo fica no banco,
  `preferencias.whatsapp.segredo_entrada`). O painel confere isso ao ligar e de 10 em 10 min
  (`src/lib/whatsapp-entrada.ts`). Se ele **não** se alcança pelo endereço interno, não mexe em nada
  e as mensagens continuam indo para o n8n (aviso na aba WhatsApp do cliente).
- O painel grava como o `@gravar_mensagem` (contato, conversa, mensagem; nunca duplica pelo
  `whatsapp_id`), grupos do Controle vão para o recurso, `fromMe` entra como `humano`. Número
  escondido (`@lid`) usa o número de verdade quando vem junto.
- **O painel desliga o WF 02** (`N8N_WF02_ID`, padrão `gDV39ZxVv7vEtUUi`) quando todas as instâncias já apontam para ele (autorizado pelo Matheus em 24/11/2026). Desligar não apaga: dá para religar no n8n.
- **O WF 02 deixa de receber mensagens.** A resposta fixa de teste e o filtro de um número só que
  estavam nele não valem mais. Avisos no Telegram por mensagem (🆘, 🔥) ficam parados até serem
  refeitos.
- Voltar para o n8n sem deploy: variável `WHATSAPP_ENTRADA=n8n` no Easypanel (aí reaponte o webhook
  para o WF 02). Outro endereço interno: `PAINEL_URL_INTERNA`.
- **Humano assumiu** (`src/lib/pausa-humana.ts`): mensagem `fromMe` (a empresa pelo celular) pausa a IA na conversa por 12 h (`conversas.ia_pausada_ate`). Se a IA já tinha respondido ali, avisa os grupos do Controle com `config.funcao = "alerta_humano"` (e `config.clinicaId` do cliente ou vazio = todos; `config.instancia` = por qual número manda). Responder `IA <código>` no grupo, ou o botão em Conversas, religa. Substitui a regra antiga de `pausa_humana_minutos`.
- **Grupos do Controle** (`src/lib/controle-whatsapp.ts`): `recursos_controle` tipo `grupo_whatsapp` com `config.funcao` (`alerta_humano` · `avisos` · `relatorios` · `outro`), `config.clinicaId` (opcional) e `config.instancia` (por qual número fala). Os fluxos do n8n de cada função entram depois, lendo esses campos. O **número da SYN** é a instância do Controle com `config.principal = true`.
- **Números que a IA responde**: `clinica_ia.numeros_ia` (vazio = todos; senão só esses; os outros são gravados, sem resposta).
- **Tempo para responder**: `clinica_ia.espera_segundos` (0 a 300, padrão 5), escolhido na aba IA.
- **Histórico para a IA**: só entram as respostas que a IA do painel deu (`respostas_ia`); respostas
  automáticas antigas do n8n ficam de fora.

## Quem responde no modo `ia`: o painel (23/11/2026)

- O **painel** responde sozinho os clientes no modo `ia` (`src/lib/ia-atendente.ts`): a cada 3 s
  procura mensagens de `paciente` dos últimos 10 min sem resposta, espera 4 s sem mensagem nova
  (junta várias numa só), chama a Claude com o pedido abaixo e manda pela Evolution
  (`/message/sendText`). Grava a resposta em `mensagens` (`origem = 'ia'`), o gasto em
  `clinica_ia` e `custos_ia`, e cada decisão em `respostas_ia` (nunca responde duas vezes).
- Respeita: `contatos.ia_ligada`, `numeros_ignorados`, horário de atendimento, pausa humana
  (`pausa_humana_minutos` depois de uma mensagem `humano`), limite do mês (ao estourar, põe o
  cliente em `desligado` e registra na Auditoria). Não responde grupos.
- **O n8n NÃO responde clientes no modo `ia`** (senão sai resposta dobrada). O WF 02 continua
  gravando tudo. Se a cópia da resposta chegar pelo webhook com o mesmo `whatsapp_id`, o painel
  marca como `ia`.
- **Modo `teste` saiu do painel**: a migration 0016 passou todo mundo do `teste` para
  `desligado`. O valor continua valendo no banco (o WF 02 pode manter a lógica, não é mais usada).
- **Emergência:** botão **Desligar todas as IAs** (Clientes, pede 4 letras) põe todos os clientes em `desligado` e `recursos_controle.ia_ligada = false` (Auditoria `ia.desligar_todas`).
- Desligar o atendente do painel sem deploy: variável `IA_ATENDENTE=desligado` no Easypanel.
  No PC (`next dev`) ele fica parado, a não ser com `IA_ATENDENTE=ligado`.

## Pedido para a IA (modo `ia`) — igual ao simulador do painel (23/11/2026)

O simulador da aba IA e o atendente do painel usam **este mesmo pedido**
(`src/lib/simulador.ts` → `montarPedidoIa`). Se um dia o n8n voltar a responder, deve mandar igual:

| Campo | Valor |
|---|---|
| Endpoint | `POST https://api.anthropic.com/v1/messages` (cabeçalhos `x-api-key` = chave da Anthropic numa credencial do n8n, `anthropic-version: 2023-06-01`, `anthropic-beta: server-side-fallback-2026-07-01`, `content-type: application/json`) |
| `model` | `clinica_ia.modelo` (um da tabela: `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5`) |
| `system` | sem nada configurado: `clinica_ia.prompt` **exatamente como está**. Com comportamento (Configurações), agenda desligada ou base de dados: lista de blocos de texto, nessa ordem, e **o prompt intacto por último** (com nicho antijailbreak preenchido, um lembrete curto de prioridade vem depois dele) (`src/lib/ia-contexto.ts` → `montarSistema`; o último bloco leva `cache_control`) |
| `messages` | as últimas 30 mensagens da conversa, da mais antiga para a mais nova: `paciente` → `"user"`, `ia`/`humano` → `"assistant"`; começa por `"user"`; falas seguidas do mesmo lado juntas com quebra de linha; por último a mensagem nova (`"user"`) |
| `max_tokens` | `2048` |
| `output_config` | `{ "effort": "low" }` |
| `fallbacks` | `"default"` (se um filtro de segurança recusar, a Anthropic tenta outro modelo sozinha) |

Resposta: juntar os blocos `content` de `type = "text"`. `stop_reason = "refusal"` → não responder
e avisar no grupo interno. Custo: `usage.input_tokens × preço de leitura + usage.output_tokens ×
preço de escrita` (US$ por 1 milhão de tokens: Haiku 0,10 / 0,50 · Sonnet 2 / 10 · Opus 4 / 20;
tabela em `src/lib/ia-modelos.ts`).

**Limite e gasto em dólar:** `clinica_ia.limite_mensal_centavos` e `gasto_mes_centavos` são em
**centavos de dólar** (US$ 20,00 = 2000). `limite = 0` = sem limite.

## 2. Outras gravações
```sql
-- eventos (alimentam a aba Números), só clínica
INSERT INTO eventos (clinica_id, conversa_id, tipo, dados) VALUES ($clinica, $conversa, 'mensagem_recebida', '{}');
-- tipos: mensagem_recebida, mensagem_respondida, lead, agendamento, transferencia

-- passou para humano
UPDATE conversas SET transferida = true WHERE id = $conversa;

-- conversa parada há 24 h
UPDATE conversas SET status = 'encerrada', encerrada_em = now() WHERE id = $conversa;

-- custo da IA depois de cada resposta: as DUAS linhas (desde 23/11/2026)
-- $usd_centavos = custo da resposta em CENTAVOS DE DÓLAR (tokens × preço da tabela abaixo)
-- $brl_centavos = $usd_centavos × cotação (preferencias.chave = 'ia.cotacao_dolar', padrão 5.5)
UPDATE clinica_ia SET gasto_mes_centavos = gasto_mes_centavos + $usd_centavos WHERE clinica_id = $clinica;
INSERT INTO custos_ia (clinica_id, centavos) VALUES ($clinica, $brl_centavos);   -- financeiro em reais

-- todo dia 1º, 00:05
UPDATE clinica_ia SET gasto_mes_centavos = 0;
```
Gasto passou do limite → `UPDATE clinica_ia SET modo_resposta = 'desligado', ligada = false WHERE clinica_id = $clinica`
e avisa no grupo interno (única vez em que o n8n mexe no atendimento).

## Onde o painel mostra
- Clínica → aba **Conversas**; Controle → **Conversas** (grupo "SYN | Teste IA"). Só leitura,
  atualiza sozinha a cada 5 s. Botões **IA geral** e **IA neste contato** (ficam na Auditoria).

## O que o n8n nunca faz
- Não altera `clinicas`, `clinica_regras`, `clinica_telegram`, `recursos_controle`,
  `contatos.ia_ligada`, `admins`, `sessoes`, `auditoria`, `lancamentos`, `integracoes`.
- Não apaga nada. (O banco recusa: as permissões do `n8n_app` são só as do bloco `@permissoes`.)
