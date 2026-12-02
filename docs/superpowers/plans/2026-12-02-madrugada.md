# Madrugada de 02→03/12/2026 — lista completa do Matheus (sem perguntas)

> O Matheus pediu para fazer TUDO sem perguntar (ele está dormindo), publicar no GitHub e mandar no
> grupo do WhatsApp (o resumo vai sozinho pelo CHANGELOG a cada envio). Dúvidas e decisões que eram
> dele ficam anotadas em "Para conversar depois" no fim. Ordem: contratos primeiro (pedido dele), depois o resto.
> Marque [x] ao publicar cada item.

## 1. Contratos (primeiro)
- [x] Aba "Contratos" no menu do admin + parte de contratos em cada cliente
- [x] Conteúdo do contrato cifrado no banco (AES-GCM com APP_SECRET_KEY), acesso só para quem o dono liberar (área "contratos" bloqueável) e nunca para "só leitura"
- [x] Modelo do contrato (texto do Breno em docs/contratos) editável; anexos (PDF/DOCX/qualquer arquivo) cifrados
- [x] Contrato por cliente: plano, valores, campos; link seguro para o cliente preencher os dados pessoais e enviar
- [x] Ao enviar: gera o documento final (HTML/PDF para imprimir), avisa no grupo de avisos; cliente assina no gov.br e devolve o PDF assinado (upload)
- [x] Painel do cliente: aba Contrato (ler o contrato do plano, preencher, enviar, baixar, subir assinado)

## 2. Bugs e dinheiro (gastos sempre registrados)
- [x] Livro de gastos da IA (tabela própria, nunca apagada): respostas, follow-up, áudio, simulador, resumo humano; tudo em dólar
- [x] Apagar conversa não apaga gastos; "IA neste mês", Números e Conversas leem do livro, ao vivo
- [x] Simulador (conversa de teste) fiel ao WhatsApp (mesma montagem, mesmo ritmo/partes) e funcionando; gasto registrado
- [x] Áudio: operação completa (base64 do webhook, getBase64 com a mensagem inteira, motivo visível quando falha, botão de teste)
- [x] Números: atualizar ao vivo
- [x] Painel do cliente: se já tem login, não deixa criar outro
- [x] Cor ao vivo: dois mudando ao mesmo tempo sem conflito; cursor leve em qualquer navegador

## 3. Início
- [x] Temperatura: localização funcionando (fallback por cidade quando o navegador não deixa)
- [x] Cotação do dólar em real
- [x] Frases aleatórias de destaque ("e se estiver mais perto do que a gente pensa?"), mais destacadas
- [x] Novo layout do resumo ("Tudo rodando…")
- [x] Números ao vivo (clientes ativos, pedidos de humano) + leads de hoje e mais informações úteis

## 4. Admin: limpeza e visual
- [x] Tirar TUDO de Telegram (aba do cliente, APIs, textos, n8n)
- [x] Comportamento da IA: cartões do mesmo tamanho, verde quando certo
- [ ] Dashboard: reforma visual total, mantendo tudo; verde = bom, vermelho = ruim em qualquer tema
- [ ] Operação → Pipeline: mais fácil de bater o olho; selo de valor/mês sem aumentar a borda
- [x] Prospecção: colar lista grande de números → lista clicável (abre WhatsApp) → vira grupo/tabela
- [x] Follow-ups: mais detalhado e fácil, com grupos
- [x] Agenda: todos os horários (0h–24h)
- [x] Reuniões: sem horário específico, histórico de todas, duração e total de horas
- [ ] Relatórios: mais cores
- [x] Metas: muito fácil de criar e passar para os outros, com instruções
- [x] Aparência: escolha livre de cores, mais lugares, layout novo, sem criar "Minhas cores 5, 6, 7"
- [ ] Painel do cliente editável em Configurações e no perfil do cliente; busca de clientes (nome, nicho, valor…)
- [x] Busca inteligente de nichos/subnichos (clientes, painel do cliente, comportamento da IA)
- [ ] Conversas: menos rolagem para acompanhar

## 5. Painel do cliente (clientes.syngroup.online)
- [ ] Início acolhedor e vivo; tema escuro mais bonito
- [ ] Conversas com mais informações; CRM mais vivo
- [ ] Relatórios com mais dados, menos texto
- [ ] Minha IA com tamanhos padronizados

## 6. Site (syngroup.online)
- [x] Textos "Resposta na hora / em segundos, sem fila" e "Atendimento 24 horas / de dia, de noite e no feriado"; tirar os balões
- [x] Animação das conversas no celular só quando aparecer na tela
- [x] Como funciona: menos brilho, mais fino
- [x] Tirar o "cravar" da rolagem no site todo
- [x] Experimente uma conversa: menos brilho e cor
- [x] Planos: tirar as barrinhas 1/2/3, cara de plano, destaques maiores
- [x] Teste grátis com fundo escuro
- [x] Rodapé escuro/azul escuro, ícones de Instagram e WhatsApp como links

## Para conversar depois
- Desligar no n8n os fluxos do Telegram (WF 01 e WF 01b): só dá pelo próprio n8n.
- (preencher durante a noite)
