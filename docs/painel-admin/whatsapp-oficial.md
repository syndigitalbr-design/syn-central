# WhatsApp oficial (Meta Cloud API)

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).

A API oficial do WhatsApp entra **ao lado** da Evolution, sem tirar nada dela. Cada cliente escolhe o
tipo de conexão, e a troca é feita cliente por cliente.

## Decisões (aprovadas pelo Matheus em 03/12/2026)

1. **As mensagens da Meta entram direto no painel**, pelo mesmo caminho da Evolution, e não pelo n8n.
   Desde 23/11/2026 é o próprio painel que grava, transcreve e responde com a IA.
2. **O número da SYN e os grupos de avisos continuam na Evolution.** A API oficial não cria grupos.
3. **Fora da janela de 24h, sem um modelo aprovado escolhido,** o painel não manda nada e avisa em
   "Precisa de você".

## Dados que não são segredo (padrão no código: `src/lib/integracoes/meta.ts`)

| Item | Valor |
|---|---|
| App | SYN IA, App ID `1454851399613175` |
| Portfólio (Business ID) | `2111995446094582` |
| WABA | `1416100513932277` |
| Número de teste | +1 555 159 4932 · Phone Number ID `1479077198622938` |
| Versão da Graph API | `v25.0` |

## Segredos: onde estão (NUNCA os valores)

Ficam em **Configurações → APIs → "WhatsApp oficial (Meta)"**, cifrados no banco (tabela
`integracoes`). A tela mostra só o final:
- **App Secret** (chave secreta do app);
- **token permanente** do usuário do sistema;
- **verify token** do webhook (o painel gera no botão "Gerar" e mostra **uma vez** para colar na Meta).

App ID, WABA e versão podem ficar vazios: aí vale o padrão da tabela acima.

Cada pedido à Meta leva `appsecret_proof`, que é o HMAC do token com o App Secret.

## Etapas

| # | Etapa | Situação |
|---|---|---|
| 1 | Chaves em Configurações → APIs (salvar, verificar, remover, gerar verify token) | ✅ 03/12/2026 |
| 2 | Webhook `https://admin.syngroup.online/api/webhooks/meta` (verificação + assinatura) | ✅ 03/12/2026 |
| 3 | "Porta" única de envio (Evolution e Meta): texto, digitando, lida, mídia, modelo | a fazer |
| 4 | Tipo de conexão por cliente, aba WhatsApp, Montagem, entrada das mensagens, status | a fazer |
| 5 | Janela de 24h e modelos (follow-up, retomada, lembrete) | a fazer |
| 6 | Controle → Recursos: números e modelos da Meta | a fazer |
| 7 | Teste com o número de teste da Meta | a fazer |

### Etapa 1: como verificar
O "Verificar de novo" do grupo confere três coisas:
1. **App ID + App Secret:** o próprio app se apresenta à Meta com `id|segredo`.
2. **Token + WABA:** lê a conta e a lista de números.
3. **Verify token:** confere que ele existe. A Meta não tem como conferir esse aqui.

### Etapa 2: o webhook
- Rota: `src/app/api/webhooks/meta/route.ts`. Lógica: `src/lib/meta-webhook.ts`. Fica aberta sem login no
  `src/proxy.ts`, porque quem protege é a assinatura.
- **GET:** a Meta confere o endereço. Se o `hub.verify_token` for igual ao verify token salvo, o painel
  devolve o `hub.challenge` (texto puro, 200); se não, devolve 403.
- **POST:** confere o `X-Hub-Signature-256` (HMAC-SHA256 do corpo cru com o App Secret). Se estiver
  errado, ou se não houver App Secret salvo, devolve 401. Se estiver certo, devolve 200 na hora e
  registra depois.
- Nesta etapa o painel **só registra** o aviso: quantos chegaram, de que tipo, quando e o número. Ele
  **não guarda o texto das mensagens**. Gravar nas Conversas e responder vem na etapa 4.
- A situação fica na preferência `meta.webhook.situacao` e aparece em Configurações → APIs → WhatsApp
  oficial (Meta), no quadro "Webhook".
- Um problema nas últimas 24 h (assinatura errada, verify token diferente, App Secret faltando) vira
  aviso em **Início → Precisa de você**.
- Botão **"Ligar a conta no app"**: faz `POST /{waba}/subscribed_apps`. Sem isso, a Meta não manda as
  mensagens da conta para o app.
- **Cloudflare Access:** se for ligado no admin, **liberar o caminho `/api/webhooks/meta`** (bypass).
  Senão, a Meta é bloqueada.

## O que os sócios fazem na Meta (não é código)
- Gerar o token permanente (usuário do sistema) e colar no painel.
- Copiar o App Secret e colar no painel.
- Colar a URL do webhook e o verify token no app SYN IA e assinar o campo `messages` (etapa 2).
- Adicionar os celulares dos sócios como destinatários de teste.
- Forma de pagamento no WhatsApp Manager, verificação da empresa e publicação do app.
