# Ajustes da SYN Central — lista de 24/11/2026

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).
> Pedido do Matheus em 24/11/2026. Cada item vira um commit. ✅ = feito.

## Ordem proposta (do que mais afeta os clientes para o que é mais interno)

### Bloco 1 — IA e WhatsApp (o produto)
1. ✅ **Prompt que sumia** depois de publicar. O prompt no ar fica sempre visível. A borda verde fica mais forte ao clicar. As versões publicadas rolam por dentro.
2. ✅ **Chatbot que só responde o número do Matheus**: o painel desliga o WF 02 do n8n sozinho (autorizado em 24/11). Antes: (15991896694). Vem do fluxo antigo do n8n (WF 02). Desde 23/11 as mensagens deveriam ir direto para o painel. Falta conferir na aba WhatsApp se aparece "✓ As mensagens chegam direto no painel".
3. ✅ **Números que a IA responde** (aba IA). Lista vazia = responde todo mundo. Com números na lista, responde só eles e ignora os outros.
4. ✅ **Gasto da IA no mês ao vivo** (aba IA). Valor em US$ e R$, tokens, número de respostas, custo médio por resposta e previsão do mês.
5. ✅ **Humano assumiu, a IA para na hora.** (Feito com código "IA 4821" no grupo, em vez do link. O "digitando" do próprio celular da empresa não chega para o painel, então a IA para na primeira mensagem do humano.) Quando alguém da empresa responde pelo celular, a IA para naquela conversa. Ao mesmo tempo, o grupo de alertas do cliente recebe: cliente, última mensagem e um link grande "Voltar ao atendimento com IA". A IA volta com esse clique ou sozinha depois de 12 h.
6. ✅ **Agenda por cliente** (nova aba). "A IA pode agendar?" Desmarcado, a IA nunca agenda e nunca dispara nada.
7. ✅ **Base de dados por cliente** (nova aba). Anexar cardápio, catálogo de preços, PDF ou texto. A IA consulta esse material para responder.
8. ✅ **Comportamento da IA** (Configurações). Categorias como tom e humanização, cada uma com um texto escrito pelo Matheus. Vale para todos os clientes.

### Bloco 2 — Conversas
9. ✅ Foto de perfil do contato, puxada do WhatsApp.
10. ✅ Tokens gastos em cada resposta da IA (embaixo do nome "IA"), total da conversa no topo e total do cliente na aba.

### Bloco 3 — Telas rápidas
11. ✅ **Início**: saudação grande e mais acolhedora e um cartão "IA": tokens e US$ gastos no mês, quanto falta para o limite e previsão.
12. ✅ **Clientes**: arrastar para mudar a ordem.
13. ✅ **Controle**: botão Voltar.
14. ✅ **Números**: tabela atualizando ao vivo, aba "Hoje" (diário), tokens gastos e restantes, previsão de quando acaba.
15. ✅ **Tema claro** revisado no site todo.

### Bloco 4 — Controle: grupos do WhatsApp
16. ✅ **Número da SYN** (15991896694) cadastrado por QR Code no Controle, com opção de trocar.
17. ✅ **Criar grupo do WhatsApp** pelo painel: escolher se cria pelo número de um cliente ou pelo número da SYN, nome e participantes. O grupo já fica integrado.
18. ✅ Tipos de grupo prontos para usar depois: **alertas de atendimento humano** (item 5) e outros que vamos definir. Os fluxos do n8n de cada um entram depois.

### Bloco 5 — Dinheiro
19. ✅ **Dashboard → Visão geral** com tudo, lista de lançamentos item a item (como na aba Lançamentos), por mês e por ano, e a previsão de gasto mensal.
20. ✅ Gastos da IA no financeiro.
21. ✅ **Por cliente**: quanto ele custa e quanto rende (dia, mês, ano, total) e o lucro. Lucro em verde, prejuízo em vermelho.

### Bloco 6 — Servidor
22. ✅ Tela **Capacidade do servidor**: uso ao vivo, quanto cada cliente pesa (pelo volume de mensagens e de IA), quantos clientes ainda cabem e quando será preciso o upgrade na Hostinger, com o custo.

### Bloco 7 — Equipe ao vivo
23. ✅ Ver onde o sócio está no painel: borda colorida com a foto dele na área aberta e o ponteiro do mouse ao vivo. Verde para ele, azul para você, com as cores mudáveis em Configurações.

### Bloco 8 — Operação (um sistema à parte)
24. Prospecção completa: o plano de 23/11 ([2026-11-23-prospeccao.md](2026-11-23-prospeccao.md), etapas 2 a 7) mais mineração de leads, cold call e mensagem no WhatsApp, e origem de cada lead (indicação, marketing…).
25. **Reuniões no Google Meet**: na hora ou agendadas, com link, lembrete por e-mail e quem cria é o dono. A agenda geral fica no Google da SYN (syndigital.br@gmail.com). As reuniões saem do Google de quem criou: cada sócio conecta o próprio Google uma vez.
26. Agendar reunião para qualquer lead ou cliente, de qualquer origem.

## Decisões recomendadas
- **Google (item 25):** o painel fala direto com o Google, sem passar pelo n8n. São menos peças para quebrar, e o próprio Google Agenda manda os lembretes por e-mail. O Matheus precisa criar uma credencial no Google Cloud uma vez; o passo a passo vem quando chegar no bloco 8.
- **Botão "Voltar ao atendimento com IA" (item 5):** o WhatsApp não oficial não mostra botões de verdade. A mensagem no grupo leva um link grande que abre o painel e religa a IA com um toque.
- **"Ignora 100%" (item 3):** a mensagem dos outros números continua aparecendo em Conversas, mas a IA não responde. Para nem gravar, basta trocar uma opção depois.
- **Comportamento global (item 8) e agenda desligada (item 6):** a IA ainda recebe o prompt do cliente exatamente como está escrito. Os textos de comportamento e a regra "não agende" entram **antes** dele, num bloco separado, e o simulador mostra o que foi junto.
