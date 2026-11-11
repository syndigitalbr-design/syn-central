# Atendimento IA — guia dos sócios

## Como começar uma conversa de uma área
1. No VS Code: **Arquivo > Abrir Pasta** e escolha `Projetos\atendimento-ia`.
   (Sem abrir esta pasta, o Claude não enxerga o contexto nem os comandos.)
2. Abra uma conversa nova do Claude Code.
3. Digite o comando da área, por exemplo `/planejamento`.
   Pode escrever junto o que quer: `/n8n criar o fluxo que recebe mensagem`.
4. Renomeie a conversa no histórico com o nome da área, para achar depois.

## Áreas
`/planejamento` · `/melhorias` · `/whatsapp` · `/ia` · `/n8n` · `/banco` ·
`/relatorios` · `/frontend` · `/bi` · `/infra`

Ordem sugerida para começar: planejamento → whatsapp + infra → banco → ia → n8n
→ relatorios → frontend → bi. A /melhorias pode ser usada a qualquer momento.

## Trabalhando em dupla
- O projeto fica num repositório privado no GitHub. Cada um baixa no seu PC.
- Antes de começar: peça ao Claude "puxe as atualizações do git".
- Ao terminar: peça "salve e envie para o git".
- Combine quem está em qual área para não mexerem na mesma ao mesmo tempo.

## Onde está cada coisa
- `CLAUDE.md` — regras e contexto que o Claude lê sempre.
- `docs/visao-geral.md` — o que é o produto.
- `docs/decisoes.md` — decisões tomadas (vale para todos).
- `docs/areas/` — situação de cada área.
