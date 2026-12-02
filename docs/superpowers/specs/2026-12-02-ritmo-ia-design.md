# Ritmo das respostas da IA (padrão e realista humanizado) — desenho

> 02/12/2026 · Pedido do Matheus · Abordagem escolhida: **A (fila de envios no banco)**. O Matheus pediu para seguir com as recomendações do Claude sem novas perguntas; as decisões marcadas "(Claude)" foram minhas.

## Por quê
A IA tem que parecer uma pessoa no WhatsApp: tempo de resposta natural, "digitando…" visível e proporcional ao tamanho, resposta longa quebrada em mensagens, mensagens picadas do contato respondidas juntas e nada de largar um assunto no meio porque o contato escreveu de novo.

## Dois modos (aba IA de cada cliente)
- **Tempo padrão:** vocês escolhem o tempo total (o campo "tempo para responder" que já existia). **30% em silêncio, 70% digitando**, e a mensagem chega no fim. O tempo que a IA leva para gerar a resposta fica dentro desses 70% (o "digitando" já aparece enquanto ela pensa).
- **Realista humanizado:**
  - **Ritmo normal × rápido (só acelera, decidido pelo Matheus):** se o contato respondeu a última mensagem da IA dentro da janela configurada (ex.: 0 a 40 s), a próxima resposta usa o ritmo rápido. Nunca fica mais lenta que o normal.
  - **Juntar mensagens picadas:** espera alguns segundos de silêncio do contato (um valor no normal, outro no rápido) e responde tudo de uma vez.
  - **Silêncio antes de digitar**, **velocidade de digitação** (letras por segundo) e **teto do "digitando"** por mensagem, separados para o normal e o rápido. O sistema calcula o tempo de cada parte pelo tamanho; a IA não decide o tempo (Claude).
  - **Quebra em partes:** a IA marca onde quebrar com a marca escondida `[[SYN:PARTE]]`; sem marca, o sistema quebra pelos parágrafos se o texto passar de ~320 letras (Claude). No máximo N partes (configurável), com pausa entre elas.
  - **Interrupção:** se o contato escreve enquanto ainda há partes na fila, elas continuam saindo até o fim; só depois a IA responde o que chegou (as mensagens novas são juntadas).

## Como funciona por dentro
1. **Atendente** (a cada 2 s): escolhe as conversas prontas para responder (esperou o tempo de juntar; nenhuma parte ainda na fila), gera a resposta, tira as marcas, quebra em partes, calcula o horário de cada parte e grava tudo na tabela **`envios_ia`**. Custo, sinais (agendamento, pedir pessoa) e o registro em `respostas_ia` ficam como antes.
2. **Carteiro** (a cada 1 s, separado): pega a próxima parte vencida de cada conversa (uma por vez por conversa, nunca duas ao mesmo tempo), manda pela Evolution com o "digitando" daquele tamanho e grava a mensagem em Conversas. Cada conversa anda no próprio relógio, sem travar as outras. Antes de cada parte confere se a IA ainda pode falar (humano assumiu, resposta desligada, modo desligado): senão, cancela o resto.
3. Reinício do painel no meio não perde nada: as partes estão no banco. Parte que ficou "enviando" por mais de 2 min volta para a fila uma vez (Claude).
4. Tempo limite da Evolution acompanha o "digitando" (antes cortava em 10 s).

## Padrões (Claude; tudo editável na aba IA)
- Janela do "rápido": 0–40 s.
- Normal: juntar 8 s, silêncio 3 s, 5 letras/s, teto 25 s por parte.
- Rápido: juntar 4 s, silêncio 1 s, 8 letras/s, teto 15 s por parte.
- Pausa entre partes 1,5 s; no máximo 4 partes.

## Fora do escopo
- Desacelerar para contato lento (decidido: só acelera).
- Responder no meio de uma sequência de partes (decidido: termina o assunto antes).
