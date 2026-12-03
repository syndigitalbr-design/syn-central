# Agenda do cliente com visual de calendário — desenho

Data: 03/12/2026 · Pedido: Matheus · Aprovado por: Matheus (03/12/2026, "pode seguir")

## Por quê
O cliente conecta o Google Agenda no painel dele (feito pelo Breno hoje). O Matheus quer
acompanhar, no admin, se a agenda está funcionando — vendo a agenda de verdade, com o mesmo visual
da agenda da Operação — e o cliente quer ver e mexer na agenda dele no painel dele, com cara de
Google Agenda. A IA tem que entender a agenda e manter tudo certo mesmo quando alguém muda um
horário direto no Google.

## Objetivos
- A conta Google só é conectada pelo **painel do cliente**. O admin vê "conectado como … e
  verificado" e pode desconectar; o campo de colar o ID da agenda sai da tela (quem já usa o
  jeito antigo continua funcionando, nada é apagado).
- **Admin → cliente → aba Agenda**: calendário dia / semana / mês igual ao da Operação, com os
  eventos do Google do cliente. Criar (arrastando ou clicando), mover (arrastando), editar título
  e descrição, apagar — tudo grava direto no Google do cliente.
- **Painel do cliente → Agenda** (item novo no menu): o mesmo calendário, mesmas ações. Sem Google
  conectado, mostra só "Conectar Google Agenda".
- Horários marcados pela IA aparecem com cor própria e o nome do contato.
- **IA**: antes de usar os horários de um contato, confere no Google como estão; se a clínica
  apagou ou mudou o evento lá, o registro da SYN e o lembrete acompanham. Quando o admin ou o
  cliente move/apaga um horário da IA pelo calendário do painel, o registro e o lembrete também
  acompanham.

## Fora do escopo
- Aviso instantâneo do Google (events.watch). A conferência acontece quando a IA vai responder.
- Uma agenda por profissional.
- Fuso diferente de Brasília no desenho do calendário (a grade mostra hora de Brasília; a IA e os
  eventos já usam o fuso do cliente).

## Não pode acontecer
- Um cliente ver ou mexer na agenda de outro (todas as ações do portal usam a clínica da sessão).
- A IA contar a um paciente o nome de outro paciente (a IA continua recebendo só horários livres).
- Quebrar a agenda da Operação.

## Abordagens
1. **Escolhida:** componente novo de calendário para eventos do Google (`components/agenda`),
   com o mesmo visual e o mesmo jeito de arrastar da grade da Operação, usado no admin e no portal.
   A grade da Operação fica intacta (é feita para tarefas com lead, tipo e "feito").
2. Generalizar a grade da Operação para servir aos dois. Descartada: mexe numa tela que funciona
   e mistura conceitos (tarefa × evento do Google).
3. Embutir o Google Agenda num iframe. Descartada: exige a agenda pública ou login do Google no
   navegador de quem olha, e o admin não teria a conta do cliente.

## Decisões (minhas, aprovadas em bloco)
- Fonte da conta: `contaAgendaDoCliente` (Google do cliente; senão o jeito antigo).
- Eventos da IA identificados pela tabela `eventos` (`dados.googleEvento`), sem gravar nada novo
  no Google.
- Admin e cliente podem criar, mover, editar e apagar.
- Tela atualiza ao vivo (`avisarTelaMudou`).
