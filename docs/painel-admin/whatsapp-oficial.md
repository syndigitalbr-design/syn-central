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

## Objetivo combinado com o Matheus (03/12/2026)

**Ninguém precisa abrir a Meta.** Vale para a SYN e para os clientes.
- O que a API da Meta permite, o painel faz sozinho.
- O que só a Meta faz vira um **assistente passo a passo** dentro do painel: "abrir este link → copiar
  isto → colar aqui → confirmar → pronto". Hoje isso é: forma de pagamento, verificação da empresa,
  token permanente e App Secret, publicar o app. Tudo uma vez só, pela SYN.
- **Clientes:** o caminho A é o número do cliente dentro da conta (WABA) da SYN. Ele cadastra o número
  e digita o código do SMS **no painel**, nunca na Meta. Depois vem o caminho B, o cadastro embutido
  (Embedded Signup), quando a SYN for "Tech Provider" verificada.
- **Escolha por cliente:** Evolution ou API oficial. Cada cliente na API oficial tem um **menu de
  configurações** próprio na aba WhatsApp.
- **Sem risco de ban:** a API oficial é o caminho aprovado pela Meta. O painel respeita o limite de
  mensagens do número (tier), só manda modelo aprovado fora das 24 h e mostra a qualidade do número
  com aviso antes de cair.
- **Números e gastos:**
  - **Aba WhatsApp do cliente:** conversas, média por dia, gasto, média de gasto no mês, o dia que mais
    gastou, modelos enviados, qualidade e limite.
  - **Dashboard → WhatsApp oficial (SYN):** gasto total, conversas que ainda restam no limite, quais
    clientes gastaram mais.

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
| 3 | "Porta" única de envio (Evolution e Meta): texto, digitando, lida, mídia, modelo. **+ o painel liga o webhook sozinho** (app e conta), sem colar nada na Meta | ✅ 03/12/2026 |
| 4 | Por cliente: escolher Evolution ou Meta, **menu de configurações** do cliente na aba WhatsApp, **cadastrar e ativar o número pelo painel** (código do SMS digitado no painel), **perfil da empresa** (foto, descrição…), Montagem, entrada das mensagens nas Conversas, status (enviada, entregue, lida) | ✅ 03/12/2026 |
| 5 | Janela de 24 h e **modelos** (criar, editar, acompanhar a aprovação; follow-up, retomada, lembrete) | ✅ 03/12/2026 |
| 6 | **Números e gastos:** aba WhatsApp do cliente (conversas, média por dia, gasto, média no mês, dia de maior gasto…) e **Dashboard → WhatsApp oficial** da SYN (gasto total, conversas restantes, quem mais gastou). Controle → Recursos: números e modelos | ✅ 03/12/2026 |
| 7 | **Assistente "sem abrir a Meta"** (admin e painel do cliente): passo a passo de link → copiar → colar → confirmar para o que só a Meta faz (pagamento, verificação, token) | ✅ 03/12/2026 |
| 8 | Teste com o número de teste da Meta (+1 555 159 4932) | ✅ código e teste automático em 03/12/2026 · falta o teste no celular (sócios) |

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

### Etapa 3: a porta única de envio
- `src/lib/whatsapp/provedor.ts` cuida de texto (com "digitando…" antes), marcar como lida, mídia e
  modelo, com uma implementação para cada lado:
  - `provedorEvolution`: o "digitando" vai junto com o envio;
  - `provedorMeta`: o "digitando" usa o id da mensagem do contato e é reenviado a cada 20 s, porque a
    Meta mantém por ~25 s.
- `provedorDoCliente` escolhe o lado: Meta se o cliente estiver na API oficial com o número
  cadastrado, senão Evolution.
- A IA (as partes do carteiro) e o follow-up já mandam por essa porta. Os lembretes da agenda saem
  pelo carteiro, então também passam por ela.
- Os avisos nos grupos e o número da SYN continuam direto na Evolution (decisão 2).
- **"Ligar tudo automaticamente"** (Configurações → APIs → quadro Webhook): faz tudo sozinho, sem
  ninguém abrir a Meta:
  1. cria o verify token se faltar;
  2. configura o webhook do app (`POST /{app_id}/subscriptions`: endereço, verify token, campo
     `messages`);
  3. liga a conta (`POST /{waba}/subscribed_apps`).

### Etapa 4: cada cliente escolhe Evolution ou Meta
- **Banco** (migration `0050_whatsapp_meta`):
  - `clinica_whatsapp.conexao`: `evolution`, que é o padrão, ou `meta`.
  - `meta_phone_number_id` (único), `meta_waba_id`, `meta_token_cifrado` e `meta_pin_cifrado`.
  - O que a Meta devolve: número, nome, qualidade, limite, situação, erro e quando foi conferido.
  - `mensagens.status_entrega`: enviada, entregue, lida ou falhou, com `status_erro`.
- **Aba WhatsApp do cliente:** a escolha "Por onde este cliente fala" e, na Meta, o menu dela
  (`src/app/(painel)/clinicas/[id]/whatsapp/meta.tsx` + `src/lib/whatsapp/meta-cliente.ts`):
  - conferir um número que já existe pelo Phone Number ID (WABA e token próprio são opcionais);
  - **cadastrar um número novo** na conta da SYN: o painel cria, a Meta manda o código por SMS ou
    ligação, e o código é digitado **no painel**. O painel ativa o número com um PIN de duas etapas
    que ele mesmo cria e guarda cifrado;
  - perfil da empresa: recado, descrição, endereço, e-mail, sites e categoria;
  - testar o envio com o modelo `hello_world`.
- **Número ativo na Meta = "conectado"** no painel: Início, lista de clientes e painel do cliente
  funcionam igual. A sincronização com a Evolution não mexe em cliente da Meta. Fotos de contatos e
  grupos de avisos ficam só para a Evolution.
- **Entrada:**
  - `processarAviso` (em `meta-webhook.ts`) traduz as mensagens da Meta para o formato comum
    (`whatsapp/meta-entrada.ts`) e grava pelo **mesmo caminho da Evolution**
    (`receberMensagensMeta`): contato, conversa, áudio transcrito (baixado da Meta) e IA.
  - Os avisos de entrega atualizam a mensagem.
  - Em Conversas aparecem ✓ (enviada), ✓✓ (entregue), ✓✓ azul (lida) e ⚠ (não entregue).
- **Envio:** a IA, as partes e o follow-up usam `whatsappPronto` e `provedorDoCliente`, então saem
  pela Meta quando o cliente está nela.
- **Montagem:** para cliente da Meta, o passo "Instância do WhatsApp" confere o número na Meta, e o
  passo "Webhook" é pulado, porque as mensagens chegam pelo webhook da Meta.

### Etapa 5: janela de 24 h e modelos

- **A regra da Meta:** texto livre só até 24 h depois da última mensagem **do contato**. Depois disso,
  só um **modelo aprovado** (template). Código: `src/lib/whatsapp/meta-modelos.ts`.
- **Configurações → Modelos do WhatsApp:** lista os modelos da conta direto da Meta (aprovado, em análise,
  recusado com o motivo), cria um modelo novo (nome em minúsculas e `_`, tipo Utilidade ou Marketing,
  texto com `{{1}}`, `{{2}}`… e um exemplo para cada um) e apaga (pede confirmação). O botão
  **"Criar os modelos que faltam"** cria os modelos prontos da SYN:
  - `syn_lembrete_horario` (Utilidade): `{{1}}` nome · `{{2}}` serviço · `{{3}}` quando · `{{4}}` empresa;
  - `syn_retomar_conversa` (Marketing): `{{1}}` nome · `{{2}}` empresa.
- **Cada cliente na Meta** escolhe, na aba WhatsApp, qual modelo cada automação usa (lembrete da agenda,
  follow-up). Sem escolha, vale o pronto da SYN. Guardado em `clinica_whatsapp.meta_modelos`.
- **Na hora de mandar:** o lembrete da agenda já nasce com os dados do modelo (`envios_ia.modelo`). O
  carteiro e o follow-up conferem a janela: dentro das 24 h, texto normal; fora, o modelo aprovado; sem
  modelo aprovado, **não manda** (lembrete fica "cancelada", follow-up "pulado", com o motivo) e aparece
  um aviso no Início com o número de mensagens que não saíram nas últimas 24 h.
- As respostas da IA nunca caem fora da janela, porque respondem a uma mensagem que acabou de chegar.
- Evolution não tem janela: os clientes na Evolution continuam iguais.

### Etapa 6: números e gastos

- **De onde vêm os gastos:** da própria Meta (`pricing_analytics` da conta, por dia, número, categoria e
  tipo). O painel copia os últimos 95 dias para a tabela `meta_gastos` **de hora em hora** (e quando
  alguém aperta "Atualizar agora"). Código: `src/lib/whatsapp/meta-gastos.ts`. Os valores são os
  aproximados que a Meta mostra, na moeda da conta (se for dólar, a tela mostra também em reais).
- **Aba WhatsApp do cliente → "Números do WhatsApp"** (Evolution e Meta): conversas em 30 dias, média
  por dia, mensagens recebidas e enviadas, quanto a IA respondeu, dia com mais conversas e gráfico por dia.
  Na API oficial, também: gasto no mês e previsão, média por dia, média por mês (meses fechados), dia de
  maior gasto, mensagens pagas × grátis, gasto por tipo (Marketing, Utilidade…) e **pessoas que ainda dá
  para chamar hoje** (limite da Meta em 24 h menos quem recebeu modelo nas últimas 24 h; o modelo usado
  fica em `mensagens.modelo`).
- **Dashboard → WhatsApp oficial:** o mesmo para a conta toda da SYN, mais o ranking **"Quem mais gastou
  no mês"** (gasto, Marketing, Utilidade, mensagens pagas, quantas pessoas ainda dá para chamar, qualidade)
  e o gasto de números sem cliente (ex.: o de teste).
- **Controle → Recursos:** os números da conta da SYN na Meta (de qual cliente é cada um, qualidade) e
  quantos modelos estão aprovados, em análise e recusados.

### Etapa 7: assistente "sem abrir a Meta"

- **Configurações → WhatsApp oficial: passo a passo** (`src/lib/whatsapp/meta-passos.ts`). Ao abrir, a
  tela confere sozinha cada item e mostra uma barra "X de 8 prontos":
  1. App Secret: confere com a Meta usando o token do app;
  2. token: confere com `debug_token` se é válido e se **nunca vence**;
  3. webhook: confere se a conta está ligada ao app e se a Meta já avisou algo (botão "Ligar tudo automaticamente");
  4. cartão para a Meta cobrar: lê `primary_funding_id` da conta;
  5. verificação da empresa: lê `verification_status` do portfólio;
  6. modelos prontos aprovados (botão "Criar os modelos prontos");
  7. números dos clientes ativos e com nome aprovado;
  8. teste no celular (etapa 8).
- O que só a Meta faz vira **link → copiar/fazer → voltar e colar ou apertar "Já fiz"**. "Já fiz" só
  aparece quando a Meta não deixa o painel conferir sozinho; fica guardado quem marcou e quando
  (preferência `meta.passos.confirmados`), com "Desfazer".
- **Painel do cliente → WhatsApp**: o cliente na API oficial não vê QR Code. Vê o número, o nome que
  aparece e a situação. Quando a SYN cadastra o número, a Meta manda um código por SMS para o celular da
  clínica, e **a própria clínica digita o código ali** (com "Mandar por SMS de novo" e "Receber por
  ligação"). As boas-vindas com QR não aparecem para esses clientes.

### Etapa 8: teste com o número de teste da Meta

- **Teste automático** (`src/lib/whatsapp/meta-ponta-a-ponta.test.ts`): o caminho inteiro sem internet.
  Aviso da Meta assinado → mensagem nas Conversas → IA responde → sai pela API oficial (com "lida" e
  "digitando…") → "entregue" e "lida" mudam os tiques. A Evolution nunca é chamada.
- **Teste no celular (sócios)**: é o passo 8 do assistente, com o roteiro:
  1. cadastrar o celular como destinatário de teste;
  2. criar um cliente de teste na API oficial com o Phone Number ID `1479077198622938`;
  3. "Testar o envio" (chega o Hello World);
  4. responder pelo celular e ver a IA responder;
  5. conferir os ✓✓ nas Conversas;
  6. apertar "Já fiz".

## O que os sócios fazem na Meta (não é código)
Tudo está no assistente **Configurações → WhatsApp oficial: passo a passo**, com o link de cada coisa:
- copiar o App Secret e colar no painel;
- gerar o token permanente (usuário do sistema) e colar no painel;
- ~~colar a URL do webhook e o verify token na Meta~~: desde a etapa 3 o botão "Ligar tudo automaticamente" faz isso;
- cadastrar a forma de pagamento e fazer a verificação da empresa;
- cadastrar os celulares dos sócios como destinatários de teste e fazer o teste no celular.
