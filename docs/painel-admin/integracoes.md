# Painel admin: integrações (com quem o painel conversa)

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).
> Sem chaves aqui: elas ficam em Configurações → APIs (cifradas no banco) ou no Easypanel.

## Onde ficam as chaves

Todas as chaves são cadastradas em **Configurações → APIs**. Cada uma tem um botão
**Pegar a chave** que abre a página onde ela é gerada. Também podem vir de uma variável de
ambiente com o mesmo nome no Easypanel; a do painel vale mais.

| Nome da chave | Grupo | Secreta? | Para que serve |
|---|---|---|---|
| `EVOLUTION_URL` | WhatsApp (Evolution) | não | Endereço da Evolution: `https://evolution.syngroup.online` |
| `EVOLUTION_API_KEY` | WhatsApp (Evolution) | **sim** | Chave global da Evolution (Easypanel → evolution-api → Environment → `AUTHENTICATION_API_KEY`) |
| `N8N_WEBHOOK_WHATSAPP` | WhatsApp (Evolution) | não | Webhook do n8n que as instâncias **novas** usam para avisar mensagens |
| `TELEGRAM_BOT_TOKEN` | Telegram | **sim** | Token do bot `@syngroup_atendimento_bot` (@BotFather) |
| `ANTHROPIC_API_KEY` | IA | **sim** | Chave da Anthropic (Claude). Hoje só é conferida; a IA ainda não roda pelo painel |
| `OPENAI_API_KEY` | IA | **sim** | Chave da OpenAI (GPT). Idem |
| `N8N_URL` | n8n | não | `https://n8n.syngroup.online` |
| `N8N_API_KEY` | n8n | **sim** | Chave da API do n8n (n8n → Settings → n8n API) |
| `EASYPANEL_URL` | Easypanel (servidor) | não | `https://painel.syngroup.online` |
| `EASYPANEL_API_TOKEN` | Easypanel (servidor) | **sim** | Chave da API do Easypanel (Settings → Users → Generate API Key) |

Ao salvar, o painel **confere** a chave e mostra ✓ Válida / ✗ Inválida / ? Não deu para conferir.
O resultado fica na tabela `verificacoes_api`. Todas as chamadas têm limite de 10 s.
**A chave vai sempre no cabeçalho, nunca no endereço** (para não aparecer em logs).

## Evolution API (WhatsApp)

Cabeçalho: `apikey: <EVOLUTION_API_KEY>`. Código: `src/lib/integracoes/evolution.ts`.

| Método e caminho | Quando | Para quê |
|---|---|---|
| `POST /instance/create` | Clínica → WhatsApp → Conectar | Cria a instância `syn-<slug-da-clínica>` (Baileys, com QR Code, ignora grupos). Se `N8N_WEBHOOK_WHATSAPP` estiver preenchido, já liga o webhook com os eventos `MESSAGES_UPSERT` e `CONNECTION_UPDATE` |
| `GET /settings/find/{instância}` e `POST /settings/set/{instância}` | Ao criar um grupo e de 10 em 10 min (`prepararEntrada`) | Desliga o "ignorar grupos" só nos números que têm grupo no painel, sem mudar as outras opções. A entrada descarta os grupos que não são do painel, sem gravar |
| `GET /instance/connect/{instância}` | Gerar QR Code | Pega o QR Code (o mesmo que a Evolution mostra no manager) |
| `GET /instance/connectionState/{instância}` | A cada 3 s com o QR aberto | Confere se conectou |
| `GET /instance/fetchInstances` | Verificar a chave | Conta quantas conexões existem (prova que a chave funciona) |
| `GET /instance/fetchInstances?instanceName=…` | Depois de conectar (e a cada 6 h) | Pega número, nome do perfil e foto |
| `POST /chat/fetchProfilePictureUrl/{instância}` | Se a foto não veio acima | Pega a foto de perfil |
| `DELETE /instance/logout/{instância}` | Desconectar WhatsApp | Desconecta o celular (a instância continua existindo) |

A foto de perfil é baixada e guardada pequena no banco (`clinica_whatsapp.foto`).

### Montagem das clínicas (fase 2, 19/11/2026)

Código: `src/lib/orquestracao.ts` (etapas) + `src/lib/integracoes/evolution.ts` e `n8n.ts` (chamadas).
Cada etapa **confere antes de fazer**, então rodar de novo nunca duplica nada.

| Etapa | Evolution / n8n |
|---|---|
| Instância | `GET /instance/connectionState/syn-<slug>`; se não existe, `POST /instance/create` e guarda o `hash` (chave própria) cifrado em `clinica_whatsapp.instancia_chave_cifrada` |
| Webhook | `GET /webhook/find/<inst>`; se não aponta para o motor, `POST /webhook/set/<inst>` com `{ webhook: { enabled, url, byEvents: false, base64: false, events: ["MESSAGES_UPSERT"] } }`. O endereço do motor é a chave **`N8N_WEBHOOK_WHATSAPP`** (Configurações → APIs): tem que ser a **Production URL do WF 02**. Sem ela, a etapa para com erro dizendo onde cadastrar |
| Pasta | projeto pessoal do dono da chave → `GET /projects/:p/folders` **sem parâmetros** (com `?limit=` o n8n 2.47.7 responde 400); reaproveita pelo ID salvo ou pelo nome; senão `POST /projects/:p/folders`; nome mudou → `PATCH` |
| Fluxo | `GET /workflows/<id>`; senão procura pelo nome exato (`GET /workflows?name=`); senão `POST /workflows` com o modelo (nó "Quando o motor chamar" + nó "Resposta", que devolve `resposta`) e `parentFolderId`; nome mudou → `PUT` com o fluxo inteiro |
| Excluir | `DELETE /instance/logout` → `DELETE /instance/delete` (404 = já não existia) → `DELETE /workflows/<id>` → `DELETE /projects/:p/folders/<id>` |

**Número da clínica (20/11/2026):** antes de criar, `POST /chat/whatsappNumbers/<instância do Controle conectada>` com `{ numbers: ["55…"] }` (`exists: true` = tem WhatsApp). **QR × código (corrigido em 23/11/2026):** o QR é pedido **sem** o número (`GET /instance/connect/<inst>`). Com `?number=55…` a Evolution entra no modo "conectar por código" e devolve o `pairingCode`, **mas aí o QR não escaneia** (era o bug de 23/11). Por isso o número só vai quando alguém pede o código, e todo pareamento novo começa com `DELETE /instance/logout/<inst>` (só quando não está conectado) para limpar a tentativa anterior. Código: `src/lib/whatsapp-qr.ts`. Código: `src/lib/numero-clinica.ts`.

**Desconectar (corrigido em 23/11/2026):** `DELETE /instance/logout/<inst>` e **a resposta é conferida**. Erro 400 "instance is not connected" quer dizer que a sessão da Evolution caiu por dentro e o logout **não chegou ao celular** (o aparelho "Evolution API" continuava em Dispositivos conectados). Aí o painel reabre a sessão salva (`GET /instance/connect/<inst>`, espera até 10 s pelo `open`) e faz o logout de novo. Código: `desconectarWhatsapp` em `src/lib/whatsapp.ts`.

**Proteções:** o painel **nunca** desconecta, apaga ou muda o webhook de uma instância do Controle
(`syn-teste` e as de `recursos_controle`) nem de uma instância **vinculada à mão** (nome diferente
de `syn-<slug>`): nesses casos só desliga a instância da clínica. Clínica nova nunca ganha o slug
de uma instância do Controle (ex.: "Teste" vira `teste-2`). O painel não mexe no motor (WF 02).

## Telegram

Código: `src/lib/integracoes/telegram.ts`. Endereço: `https://api.telegram.org/bot<token>/…`
(a API do Telegram exige o token no endereço; o painel nunca grava esse endereço em log).

| Chamada | Quando | Para quê |
|---|---|---|
| `getMe` | Verificar a chave | Confere o token e mostra o @ do bot |
| `sendMessage` | Clínica → Telegram → Enviar teste | Manda uma mensagem de teste para o `chat_id` da clínica |

Os relatórios de atendimento no Telegram são feitos pelo **n8n**, não pelo painel.

## IA (Anthropic e OpenAI)

A IA da SYN é a **Claude, pela API da Anthropic** (decisão de 23/11/2026). O painel usa a Claude no
**simulador** da aba IA (SDK oficial `@anthropic-ai/sdk`, `src/lib/simulador.ts`); no WhatsApp, quem chama é
o motor do n8n, com o **mesmo pedido** ([contrato-n8n.md → Pedido para a IA](../specs/contrato-n8n.md#pedido-para-a-ia-modo-ia--igual-ao-simulador-do-painel-23112026)).
Modelos na tabela de escolha (`src/lib/ia-modelos.ts`): Haiku 5.5, Sonnet 5.5, Opus 5.5.

| Chamada | Para quê |
|---|---|
| Anthropic: `models.list({ limit: 1 })` pelo SDK oficial | Confere a chave sem gerar texto e sem custo |
| OpenAI: `GET https://api.openai.com/v1/models` | Confere a chave sem custo |

O prompt, o modelo e o limite de gasto (em **dólar**) de cada cliente ficam na tabela `clinica_ia`.

## n8n

| Chamada | Para quê |
|---|---|
| `GET {N8N_URL}/healthz` | Confere se o n8n está no ar |
| `GET {N8N_URL}/api/v1/workflows?limit=1` com cabeçalho `X-N8N-API-KEY` | Confere a chave |

O painel **não edita** fluxos do n8n. A ligação é pelo banco: ver
[contrato com o n8n](../specs/contrato-n8n.md).

## Easypanel (uso do servidor)

Cabeçalho: `authorization: Bearer <EASYPANEL_API_TOKEN>`. Código: `src/lib/integracoes/easypanel.ts`.
Todas as rotas abaixo ficam em `{EASYPANEL_URL}/api/…` (Easypanel 2.38).

| Rota | Para quê |
|---|---|
| `getLegacyMonitorSystemStats` | Núcleos, % de processador, memória, disco e tempo ligado da VPS. Também usada para conferir a chave |
| `getMonitorTableData` | Processador e memória de cada serviço que está rodando |
| `getStorageStats` | Espaço que os arquivos de cada serviço ocupam |
| `listProjectsAndServices` | Lista de todos os serviços, inclusive parados. **Essa resposta traz senhas e variáveis**: o painel usa só nome, projeto e tipo e descarta o resto antes de mandar para a tela |

## Testes "está no ar?" (tela Servidor)

Lista fixa em `src/lib/saude.ts`. Qualquer resposta abaixo de 500 em até 3 s conta como "no ar".

| Serviço | Endereço testado |
|---|---|
| Painel | `https://admin.syngroup.online/api/saude` |
| n8n | `https://n8n.syngroup.online/healthz` |
| Evolution | `https://evolution.syngroup.online/` |
| Webhook | `https://webhook.syngroup.online/` |
| Easypanel | `https://painel.syngroup.online/` |

## Regra para integrações novas

Toda chave nova entra em `CHAVES` (`src/lib/integracoes/chaves.ts`) com `onde` (link para pegar
a chave) e `passo` (frase curta do que clicar), e ganha uma verificação em `verificar.ts`.

## Áudio: transcrição pela OpenAI (02/12/2026)
A Claude não recebe áudio, então o áudio do contato é baixado da Evolution (`/chat/getBase64FromMediaMessage`) e transcrito pela OpenAI (`gpt-4o-transcribe`, `language=pt`) com a chave `OPENAI_API_KEY` de Configurações → APIs. A mensagem entra como "[áudio: transcrevendo…]" e vira "🎤 [áudio] <texto>"; o atendente espera até 90 s pela transcrição. Limites por plano e custo em `src/lib/audio-ia.ts`.
