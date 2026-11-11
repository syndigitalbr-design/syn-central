# Visão geral do produto

## Em uma frase
Um atendente com IA que responde os clientes de qualquer empresa pelo WhatsApp,
com relatório de cada atendimento no Telegram e um painel de métricas.

## Como funciona (fluxo básico)
1. O cliente final manda mensagem no WhatsApp da empresa.
2. O n8n recebe a mensagem e identifica de qual empresa (cliente nosso) ela é.
3. O n8n busca o contexto daquela empresa (instruções, produtos, histórico).
4. A IA (Claude) gera a resposta.
5. O n8n envia a resposta no WhatsApp e salva tudo no banco.
6. Ao fim do atendimento, um resumo vai para o grupo do Telegram.
7. O painel web mostra conversas e métricas (BI) para a empresa e para nós.

## Quem são os clientes
Qualquer tipo de empresa ou profissional. Detalhar público inicial em /planejamento.

## Perguntas em aberto (responder em /planejamento)
- Qual o primeiro tipo de cliente (nicho) para testar?
- Qual a versão mínima (MVP) para vender o primeiro cliente?
- Preço e planos.
- WhatsApp oficial (Meta) ou não oficial? (ver /whatsapp)
- O relatório do Telegram é para nós, para o cliente, ou para os dois?
- Quando a IA passa o atendimento para um humano?
