# Plano: SYN Central como fonte da verdade (Controle + orquestração da Evolution e do n8n)

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).
> **Situação: APROVADO em 18/11/2026. Fase 0 ✅ · Fase 1 ✅ (banco + quadro de etapas) · Conversas ✅ · **Fases 2 e 3 ✅ juntas (19/11/2026, seção 13)** · próxima: rodada de telas (seção 13), depois fase 4 (Controle).** Pedido em 18/11/2026.
> Nenhuma senha, token ou chave aqui: só onde ficam.

## A ideia em uma frase

Tudo nasce, muda e morre **pelo painel**. O painel grava no banco, cria/ajusta a instância na
Evolution e a pasta/fluxo no n8n, e mostra cada etapa com ✅/⏳/❌. O n8n tem **um motor só**,
que lê a configuração no banco e chama a lógica certa de cada clínica ou recurso.

```
 Painel (SYN Central)  ──grava──▶  Banco (fonte da verdade)  ◀──lê/grava──  n8n: MOTOR único
        │                                                                     │
        ├── cria/apaga instância + webhook ──▶ Evolution ──mensagens──────────┘
        └── cria/apaga pasta + "Lógica — X" ──▶ n8n (via API)   motor chama "Lógica — X"
```

---

## 1. Tabelas novas e mudanças (banco `syn_central`)

Mudança de estrutura é da área **/banco**: este plano vira o pedido para ela. Todas as mudanças
**só acrescentam** (nada é apagado). Migration nova: `0006_controle_orquestracao.sql`.

### 1.1 `recursos_controle`: o que mora no Controle

| Campo | Tipo | Para quê |
|---|---|---|
| `id` | uuid | — |
| `tipo` | texto: `grupo_whatsapp` · `grupo_telegram` · `instancia` · `automacao` | o que é |
| `nome` | texto, único | ex.: "SYN \| Atualizações" |
| `slug` | texto, único | usado nos nomes (instância `syn-ctl-<slug>`, pasta do n8n) |
| `instancia` | texto, nulo | tipo `instancia`: nome na Evolution |
| `instancia_chave_cifrada` | texto, nulo | chave própria da instância (cifrada com `APP_SECRET_KEY`) |
| `whatsapp_grupo_id` | texto, nulo | tipo `grupo_whatsapp`: `...@g.us` |
| `recurso_instancia_id` | uuid, nulo | tipo `grupo_whatsapp`: por qual instância do Controle o grupo fala |
| `telegram_chat_id` | texto, nulo | tipo `grupo_telegram` (ou o grupo de Telegram ligado a qualquer recurso) |
| `config` | jsonb | o que for específico do recurso |
| `n8n_pasta_id`, `n8n_fluxo_id` | texto, nulo | pasta "Controle — \<nome\>" e fluxo "Lógica — \<nome\>" |
| `criado_em`, `excluido_em`, `apagar_em` | data/hora | lixeira (30 dias), igual às clínicas |

O **Controle em si não é uma linha de tabela**: é uma área fixa do painel. Por isso não tem como
ser excluído.

### 1.2 `clinicas` (colunas novas)

| Campo | Tipo | Para quê |
|---|---|---|
| `n8n_pasta_id` | texto, nulo | pasta "Clínica — \<nome\>" |
| `n8n_fluxo_id` | texto, nulo | fluxo "Lógica — \<nome\>" (o motor chama por este ID) |
| `excluida_em` | data/hora, nulo | foi para a lixeira (some das listas; o motor ignora) |
| `apagar_em` | data/hora, nulo | `excluida_em + 30 dias`: depois disso apaga de vez |

`clinica_whatsapp` ganha `instancia_chave_cifrada` (chave própria da instância que a Evolution
devolve ao criar), `webhook_ok` (bool) e `webhook_url` (para conferir se mudou).
`clinica_regras` ganha `mensagens` (jsonb: boas-vindas, fora do horário, passando para humano).

### 1.3 `etapas_provisao`: o status de cada etapa (o que aparece com ✅/⏳/❌)

| Campo | Tipo | Para quê |
|---|---|---|
| `id` | uuid | — |
| `alvo_tipo` | `clinica` · `recurso` | de quem é |
| `alvo_id` | uuid | — |
| `operacao` | `criar` · `sincronizar` · `excluir` | — |
| `etapa` | texto | ex.: `evolution.instancia`, `evolution.webhook`, `n8n.pasta`, `n8n.fluxo` |
| `ordem` | inteiro | ordem na tela |
| `status` | `pendente` · `fazendo` · `ok` · `erro` · `pulada` | — |
| `detalhe` | texto | mensagem curta ("Instância já existia, reaproveitada") |
| `tentativas` | inteiro | — |
| `atualizado_em` | data/hora | — |

Única por (`alvo_tipo`, `alvo_id`, `operacao`, `etapa`): rodar de novo **atualiza a mesma linha**.

### 1.4 `modelo_padrao`: as configurações iniciais de clínica nova (uma linha só)

`prompt`, `modelo_ia`, `limite_mensal_centavos`, `horarios` (jsonb), `pausa_humana_minutos`,
`mensagens` (jsonb), `atualizado_por`, `atualizado_em`. Clínica nova **copia** daqui; mudar o
modelo **não** muda clínicas que já existem (para não estragar o que já está ajustado).
Para atualizar uma clínica antiga **de propósito**: botão **"Aplicar modelo nesta clínica"** (na
clínica, com confirmação "Isso troca prompt, regras, horários e mensagens de <nome> pelos do
modelo"), registrado na Auditoria (`modelo.aplicar`, com o antes e o depois).

### 1.5 `telegram_grupos`: grupos onde o bot foi adicionado

| Campo | Tipo | Para quê |
|---|---|---|
| `chat_id` | texto, chave | id do grupo (`-100…`) |
| `titulo` | texto | nome do grupo |
| `situacao` | `membro` · `admin` · `saiu` | o bot ainda está lá? |
| `vinculado_tipo`, `vinculado_id` | texto/uuid, nulos | clínica ou recurso do Controle ligado |
| `visto_em` | data/hora | última notícia do Telegram |

O **n8n grava** aqui (o usuário `n8n_app` ganha permissão de `insert/update` só nesta tabela).
O painel lê e faz o vínculo.

---

## 2. Endpoints que o painel vai chamar

### Evolution (v2.3.7, cabeçalho `apikey` = chave global, guardada em Configurações → APIs)

| Para quê | Chamada | Já usamos? |
|---|---|---|
| Criar instância | `POST /instance/create` `{ instanceName, qrcode: true, integration: "WHATSAPP-BAILEYS" }`; a resposta traz a **chave própria** da instância (`hash`) | sim |
| Ver se existe | `GET /instance/fetchInstances?instanceName=<nome>` | sim |
| QR Code | `GET /instance/connect/<nome>` | sim |
| Situação | `GET /instance/connectionState/<nome>` | sim |
| Webhook → motor | `POST /webhook/set/<nome>` `{ enabled: true, url: <motor>, webhookByEvents: false, webhookBase64: false, events: ["MESSAGES_UPSERT"] }` | **novo** |
| Conferir webhook | `GET /webhook/find/<nome>` | **novo** |
| Desconectar | `DELETE /instance/logout/<nome>` | sim |
| Apagar instância | `DELETE /instance/delete/<nome>` (404 = já não existia → conta como feito) | **novo** |
| Grupos (Controle) | `GET /group/fetchAllGroups/<nome>?getParticipants=false` · `POST /group/create/<nome>` `{ subject, description, participants }` | **novo** |

O endereço do motor (`url` do webhook) é a chave **`N8N_WEBHOOK_WHATSAPP`**, que já existe em
Configurações → APIs.

### n8n (API pública `/api/v1`, cabeçalho `X-N8N-API-KEY`)

| Para quê | Chamada |
|---|---|
| Achar o projeto | `GET /api/v1/projects` (o projeto pessoal do dono, ou um projeto "SYN") |
| Pastas | listar / criar / renomear / apagar pastas do projeto (`folder:*`) |
| Criar "Lógica — X" | `POST /api/v1/workflows` com o modelo de fluxo (começa com o nó "Quando chamado por outro fluxo") dentro da pasta, com o cabeçalho `Idempotency-Key` |
| Renomear (editar a clínica) | `PUT /api/v1/workflows/<id>` |
| Conferir se existe | `GET /api/v1/workflows/<id>` |
| Apagar | `DELETE /api/v1/workflows/<id>` e depois a pasta |
| Abrir para editar | link `https://n8n.syngroup.online/workflow/<id>` (botão "Configurar lógica") |

**Primeira verificação, antes do código:** abrir `https://n8n.syngroup.online/api/v1/docs` e
confirmar que **a versão instalada** tem os endpoints de pasta. **Se não tiver:** sem pastas; o
fluxo leva no nome e numa etiqueta (tag) o nome da clínica. Funciona igual; só fica menos
arrumado no n8n.

### Telegram

O bot já tem dono do webhook: o n8n (um bot = um webhook só). Então **quem escuta é o n8n**, e o
painel **não** fala com o Telegram para isso.

**Verificado (18/11):** o Telegram Trigger do n8n não lista `my_chat_member`; as opções são `*`,
`message`, `callback_query`, `channel_post`, `edited_message`, `edited_channel_post`,
`inline_query`, `poll`, `pre_checkout_query`, `shipping_query`. Plano: usar **`*`** (o Telegram
manda `my_chat_member` por padrão quando não se restringe a lista) e testar adicionando o bot num
grupo. Se não chegar: Webhook comum + `setWebhook` com `allowed_updates` incluindo
`my_chat_member`.

**Fluxo único de entrada do Telegram (fase 6, Claude do navegador):** substitui o **WF 01b**
(`nRcss1kxy5zlzxdX`), que hoje tem o único Telegram Trigger ativo do bot. Ele recebe tudo (`*`) e
separa: `my_chat_member` → grava em `telegram_grupos`; mensagens → o que cada grupo precisar.
Atenção: **só um** fluxo com Telegram Trigger ativo por bot; ao ativar o novo, desativar o WF 01b
no mesmo momento.

---

## 3. Ordem das etapas (cada uma pode ser repetida sem estragar nada)

**Idempotente** = rodar duas vezes dá o mesmo resultado. Cada etapa **primeiro confere** como está
lá fora e só faz o que falta. Se uma etapa falha, as seguintes ficam `pendente` e aparece o
botão **Tentar de novo** (recomeça da que falhou). Tudo entra na Auditoria
(`provisao.<etapa>`, com sucesso ou erro) e aparece ao vivo para os dois sócios.

### Criar clínica

| # | Etapa | Confere antes | Faz |
|---|---|---|---|
| 1 | `banco.clinica` | — | grava a clínica + copia o **Modelo padrão** (prompt, regras, horários, mensagens) |
| 2 | `evolution.instancia` | instância `syn-<slug>` já existe? | cria; guarda a chave própria (cifrada) |
| 3 | `evolution.webhook` | webhook já aponta para o motor com `MESSAGES_UPSERT`? | `webhook/set` |
| 4 | `n8n.pasta` | ID salvo ainda existe? pasta com esse nome existe? | cria "Clínica — \<nome\>" |
| 5 | `n8n.fluxo` | ID salvo ainda existe? | cria "Lógica — \<nome\>" do modelo, dentro da pasta |
| 6 | `banco.ids` | — | grava os IDs e marca a clínica como provisionada |
| 7 | QR Code | — | a tela já mostra o QR para escanear (não é etapa: depende do celular) |

### Editar clínica ("sincronizar")

Nome mudou → renomeia pasta e fluxo no n8n. Sempre: confere webhook (3) e se pasta/fluxo
existem (4–5); o que sumiu lá fora é recriado. **O nome da instância não muda** (`syn-<slug>`
fica para sempre, para não desconectar o WhatsApp).

### Excluir clínica

1. Confirmação digitando o nome (como hoje).
2. `banco.lixeira`: marca `excluida_em` e `apagar_em = +30 dias`; some das listas e **o motor
   para de atender** na hora.
3. `evolution.logout` → `evolution.apagar` (404 = já não existia).
4. `n8n.fluxo.apagar` → `n8n.pasta.apagar`.
5. Auditoria.

**Lixeira:** tela "Lixeira" (dentro do Controle) com **Restaurar** (volta tudo do banco e roda
"Criar" a partir da etapa 2; o WhatsApp precisa de **QR novo**) e **Apagar agora**. Todo dia o
painel apaga de vez o que passou de 30 dias (entra na Auditoria).

### Recursos do Controle

Mesmo esquema, por tipo:
- **Instância de teste:** etapas 2, 3, 4 e 5 (pasta "Controle — \<nome\>").
- **Grupo de WhatsApp:** escolher a instância do Controle → **criar grupo novo** (nome + números
  dos participantes) **ou vincular um que já existe** (lista vinda de `fetchAllGroups`) → pasta e
  fluxo no n8n.
- **Grupo de Telegram:** vincular um grupo detectado (seção 5) → pasta e fluxo.
- **Automação interna:** só pasta e fluxo no n8n.

---

## 4. Arquitetura do n8n

| Fluxo | Quantos | O que faz |
|---|---|---|
| **Motor \| WhatsApp** (evolução do WF 02) | **1, compartilhado** | Webhook ← Evolution → pega a `instance` da mensagem → lê no banco quem é (clínica ou recurso do Controle) e a config (IA ligada, horários, números ignorados, `n8n_fluxo_id`) → **chama "Lógica — X"** pelo ID → responde pela Evolution → espelha no Telegram → grava mensagens/eventos no banco |
| **Lógica — \<nome\>** | 1 por clínica / recurso | Só a parte própria daquela clínica (o que responder). Começa com "Quando chamado por outro fluxo", recebe a mensagem + a config, devolve a resposta |
| **Telegram \| Bot** (evolução do WF 01b) | 1 | Recebe tudo do bot, inclusive `my_chat_member` → grava em `telegram_grupos` |
| WF 08 Aviso de atualização | 1 | como hoje |

Regras que continuam valendo: nenhum bot responde no WhatsApp sem autorização; anti-loop 🤖;
volume baixo. Clínica na lixeira ou com IA desligada → o motor só grava, não responde.

---

## 5. Telegram: vincular com um clique

1. Alguém adiciona o bot `@syngroup_atendimento_bot` num grupo (e o torna admin).
2. O n8n recebe `my_chat_member` e grava em `telegram_grupos`.
3. O painel mostra o aviso ao vivo "Bot adicionado em **\<grupo\>**" e a lista **Grupos
   detectados** (no Controle e na aba Telegram de cada clínica).
4. Botão **Vincular a…** → escolhe a clínica ou o recurso → grava o `chat_id` (o mesmo campo que
   hoje se digita à mão). O bot saiu do grupo → aparece como alerta no Início.

---

## 6. Visual do Controle

**Na lista de Clínicas**, fixo no topo, com cara de "sala de máquinas" (diferente das clínicas):

```
┌────────────────────────────────────────────────────────────────────────┐
│ ◆ CONTROLE · interno da SYN                       🔒 só sócios          │  ← fundo roxo profundo,
│   4 recursos · 2 grupos WhatsApp · 1 grupo Telegram · 1 instância      │    borda turquesa grossa,
│   ● syn-teste conectada   ● 1 grupo do Telegram esperando vínculo      │    sem botão de excluir
└────────────────────────────────────────────────────────────────────────┘
┌ Clínicas ─────────────────────────────────────────────────────────────┐
│ (lista de sempre)                                                       │
```

**Tela `/controle`** (abas, como na clínica):

```
◆ Controle   interno da SYN · não pode ser excluído
[ Recursos ] [ Modelo padrão ] [ Telegram detectados ] [ Lixeira ]

Recursos                                              [+ Novo recurso]
┌───────────────────────────────────────────────────────────────────┐
│ 📱 syn-teste            Instância   ● conectada   [Configurar lógica]│
│ 💬 SYN | Teste IA       Grupo WA    via syn-teste [Configurar lógica]│
│ 💬 SYN | Atualizações   Grupo WA    via syn-teste [Configurar lógica]│
│ ✈️ SYN | Central         Grupo TG    -1004356948011 [Configurar lógica]│
└───────────────────────────────────────────────────────────────────┘
```

**Status das etapas** (na criação, na clínica e em cada recurso; muda ao vivo):

```
Montagem                                           [Tentar de novo]
 ✅ Banco               clínica gravada, modelo padrão copiado
 ✅ Instância           syn-bella criada (chave guardada)
 ✅ Webhook             → motor, MESSAGES_UPSERT
 ❌ Pasta no n8n        n8n não respondeu (chave da API inválida?)
 ⏸ Fluxo no n8n        esperando a etapa anterior
```

Cores e contornos iguais ao resto do painel; o Controle usa o roxo profundo `#211D3A` com
turquesa `#35D6B0` para se destacar das clínicas (amarelo).

---

## 7. Fases (cada uma termina testada, documentada e no ar)

| Fase | O que entrega | Precisa de vocês |
|---|---|---|
| 0 | Verificações: pastas na API do n8n instalado; `my_chat_member` no gatilho do Telegram | criar a **chave da API do n8n** e colar em Configurações → APIs (aviso na hora) |
| 1 | Banco (migration 0006) + `etapas_provisao` + tela de status das etapas | — |
| 2 | Clínica: criar/editar/excluir orquestrando a **Evolution** (instância, chave, webhook, apagar) + Lixeira | — |
| 3 | Clínica: **n8n** (pasta + "Lógica — X", renomear, apagar) + botão **Configurar lógica** | a chave do n8n já colada |
| 4 | **Controle** (área fixa, recursos, Modelo padrão) | quais números entram nos grupos novos |
| 5 | **Telegram detectado** (`telegram_grupos`) + vínculo com um clique | ajustar o fluxo do Telegram no n8n (Claude do navegador) |
| 6 | Motor único no n8n lendo `n8n_fluxo_id` | feito no n8n pelo Claude do navegador, seguindo o contrato |

O painel nunca mexe no **motor** (ele é criado uma vez no n8n); só cria/apaga os fluxos
"Lógica — X".

## 8. Decisões que precisam de vocês

Respondidas pelo Matheus em 18/11/2026:

1. **Número do Controle:** vamos comprar um **chip próprio da SYN**. Até lá, a `syn-teste` é a
   instância **provisória** do Controle (vira recurso "Instância" do Controle; trocar depois é só
   vincular os grupos à instância nova).
2. **Restaurar da lixeira** com QR de novo: ok.
3. **Modelo padrão** só para clínicas novas: ok, **mais o botão "Aplicar modelo nesta clínica"**
   (com confirmação) para atualizar uma antiga de propósito.

## 9. Fase 0: verificações

| Item | Situação |
|---|---|
| n8n instalado | **2.47.7**, pastas ligadas (`folders.enabled = true`), API pública ligada (Claude do navegador) |
| Chave da API do n8n | salva e válida em Configurações → APIs |
| Rota `/api/v1` de pastas com a chave | ✅ **Confirmada em 18/11/2026, 23:54: `/projects/:projeto/folders`**; o projeto vem **do dono de um fluxo** (a lista de projetos é bloqueada na versão gratuita). Como o painel sonda: Configurações → APIs → grupo **n8n** → **Conferir**. Só leituras: acha o projeto (lista de projetos ou dono de um fluxo) e tenta `/projects/:projeto/folders` e `/folders?projectId=:projeto`. O resultado aparece ao lado da chave ("Pastas pela API: sim (…)" ou "não encontrei a rota (…). Plano B"). Código: `src/lib/integracoes/n8n.ts` |
| `my_chat_member` no Telegram | gatilho sem a opção; usar `*` e testar na fase 6 (seção 5) |

## 10. Fase 1: feita (19/11/2026)

- Migration **`0006_controle_orquestracao.sql`** (só acrescenta): as 4 tabelas e as colunas novas
  da seção 1. Testada num banco com dados antigos: aplicou sem erro. Detalhes em
  [painel-admin/banco.md](../painel-admin/banco.md#controle-e-orquestração-0006).
- **Executor de etapas** (`src/lib/provisao.ts`): roda as etapas na ordem; cada uma vira linha em
  `etapas_provisao` e entra na Auditoria (`provisao.<etapa>`, sem aviso no canto para não poluir);
  falhou → para ali, as seguintes ficam pendentes; rodar de novo continua da que falhou (ou refaz
  tudo, na sincronização); uma execução por vez por clínica/recurso. 7 testes.
- **Quadro "Montagem"** (`src/components/montagem.tsx`): ✅ feito · ⏭ não precisou · ⏳ fazendo
  (girando) · ❌ erro (motivo em vermelho, nº de tentativas) · ◌ esperando; botão "Tentar de novo"
  quando houver erro. Aparece na Visão geral da clínica quando ela já passou por uma montagem.
- Permissões novas do `n8n_app`: [deploy.md](../painel-admin/deploy.md#acesso-do-n8n-ao-banco).

## 11. Prioridade nova (19/11/2026): Conversas, antes da fase 2

- Migration **0007**: contatos/conversas/mensagens podem ser do **Controle** (`recurso_id`);
  `whatsapp_id` único; autor em grupo; IA por contato; recursos iniciais **"syn-teste
  (provisória)"** e **"SYN | Teste IA"** (parte da fase 4 adiantada, só leitura).
- Tela **Conversas** (clínica e Controle) e área **/controle** com o cartão fixo na lista de
  Clínicas (visual da seção 6).
- **Contrato com o n8n** em SQL testado: [contrato-n8n.sql](contrato-n8n.sql).
- O **WF 02** (grupo SYN | Teste IA) vira a primeira conversa real gravando no banco, no Controle.

## 12. Rodada de 19/11/2026 (pedido do Matheus, itens 2 a 4) e o que ficou para depois

Feito: **modo de resposta** por clínica (Desligado / Teste / IA) com "Responder só estes números"
decidido pelo próprio SQL (`ignorar`), `@identificar` com LEFT JOIN; **Reconectar** e status do
WhatsApp atualizando sozinho; Conversas com formatação do WhatsApp, sem "IA · IA" e com "sem
resposta"; `/controle` sem o cabeçalho de destaque.

Pedidos anteriores, situação:
| Pedido | Situação |
|---|---|
| Aviso de edição simultânea (não sobrescrever) | **A fazer** (antes de ter mais gente usando): cada formulário guarda a hora em que foi aberto; se alguém salvou depois, mostra "Fulano mudou isso às 14:02" em vez de sobrescrever |
| Histórico de alterações (quem, o quê, quando) | Tela **Auditoria** + "Últimas atividades" no Início + avisos ao vivo. **A fazer:** histórico dentro de cada clínica |
| Confirmação antes de excluir, com lixeira | Confirmação digitando o nome: **feito**. Lixeira de 30 dias: **fase 2** |
| Permissões de cada usuário | Documentado no SYN-CONTEXTO (seção 7, "Quem pode o quê") |
| QR reaproveitável para app.syngroup.online | Anotado no roadmap (item 13) |

Próximo: **fase 2**, só com clínicas novas (as 10 atuais são de teste e serão excluídas pelo Matheus).

## 13. Fases 2 e 3 feitas juntas (19/11/2026)

A pedido do Matheus, a clínica é montada **inteira ao ser criada** (não espera o "Gerar QR Code"):
Evolution (instância + chave + webhook) **e** n8n (pasta + fluxo). Detalhes das chamadas:
[integracoes.md → Montagem das clínicas](../painel-admin/integracoes.md#montagem-das-clínicas-fase-2-19112026).

- Criar → montagem em segundo plano; a Visão geral mostra as etapas ao vivo.
- Salvar dados de clínica já montada → **sincronizar** (renomeia, recria o que sumiu).
- Excluir → lixeira na hora + desmontagem (logout, apagar instância, apagar fluxo e pasta).
- **Lixeira** em Controle → Lixeira: Restaurar (monta de novo, QR novo), Apagar agora, limpeza
  sozinha depois de 30 dias.
- Clínicas antigas (não montadas): botão **Montar agora**. Excluir uma antiga apaga a instância só
  se ela se chama `syn-<slug>`; instâncias do Controle e vinculadas à mão nunca são apagadas.
- Clínica criada pela **Operação** ("virar clínica") não monta sozinha (a Operação vai ser
  refeita): use **Montar agora**.
- Testes: `src/lib/orquestracao.test.ts` (Evolution e n8n de mentira, `orquestracao.falsas.ts`).

**Precisa conferir no ar (Claude do navegador):** a chave `N8N_WEBHOOK_WHATSAPP` em Configurações
→ APIs tem que ser a Production URL do **WF 02**, e o WF 02 precisa aceitar mensagens de qualquer
instância (ele já identifica a clínica pela `instance`).

Próximo, nesta ordem (pedido do Matheus, 19/11): aviso de edição simultânea + histórico na
clínica · Início mais simples · Controle mais leve (só a conversa rola; botão da IA claro) ·
clínica mais enxuta (aba própria para Excluir) · Auditoria com os 100 mais recentes e filtros ·
financeiro por clínica · simulador de prompt na aba IA (webhook de simulação no n8n).
