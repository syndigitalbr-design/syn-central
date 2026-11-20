# Sugestões de melhoria

## Objetivo
Guardar e avaliar ideias sem atrapalhar o que está sendo construído.

## O que é desta área
- Receber ideias dos sócios e do Claude
- Avaliar cada ideia: valor, esforço, risco
- Manter a lista de ideias neste documento (tabela abaixo)
- Ideias aprovadas viram item em /planejamento

## Lista de ideias
Valor e esforço: Alto, Médio ou Baixo. O número entre colchetes leva para a nota com os detalhes.

| # | Data | Ideia | Quem sugeriu | Valor | Esforço | Situação |
|---|---|---|---|---|---|---|
| 1 | 18/11/2026 | Telefone do responsável sincronizado com os contatos do celular, com botões de ligar e WhatsApp [2] | Matheus | Alto | Médio | **Aprovada, próxima da fila** |
| 2 | 18/11/2026 | Lembrete de "próximo contato" do CRM no Telegram de manhã [3] | Claude | Alto | Baixo | Sugerida |
| 3 | 18/11/2026 | Cadastro de novos acessos pela tela (hoje só pelo terminal do servidor) [4] | Claude | Médio | Baixo | Sugerida |
| 4 | 18/11/2026 | Arrastar os cartões do CRM entre as colunas (hoje são setas) | Claude | Médio | Médio | **Feito** (CRM virou Operação) |
| 5 | 18/11/2026 | Importar lista de possíveis clientes por planilha (CSV) no CRM | Claude | Médio | Baixo | Sugerida |
| 6 | 18/11/2026 | Uso de memória e disco do servidor na tela Servidor (hoje só no Easypanel) [5] | Claude | Médio | Médio | Sugerida |
| 7 | 18/11/2026 | Painel da clínica: acesso para a própria clínica ligar/desligar a IA | Matheus | Alto | Alto | Fase futura (já decidido) |
| 8 | 18/11/2026 | CRM e Clínicas ainda mais juntos [6] | Matheus | Alto | Médio | Parte feita, resto sugerido |
| 9 | 18/11/2026 | **Operação de vendas completa**: prospecção, follow-up, marcar/agendar reunião, agendamento automático pelo n8n [7] | Matheus | Alto | Alto | **Aprovada: desenhar antes de construir** |
| 10 | 18/11/2026 | Nicho **Pizzaria** e tirar "Outro" [8] | Matheus | Médio | Médio | Aguardando o pedido do Matheus |
| 11 | 19/11/2026 | **Modelos por nicho** (Estética, Odonto, Fisio…): prompt, regras e mensagens prontos por área, além do Modelo padrão | Matheus | Alto | Médio | Anotada para o futuro |
| 12 | 19/11/2026 | **Base de conhecimento por clínica** (preços, procedimentos, perguntas frequentes) que a IA consulta | Matheus | Alto | Alto | Anotada para o futuro |
| 13 | 19/11/2026 | **Formulário de onboarding** para a clínica preencher os dados dela antes da implantação | Matheus | Alto | Médio | Anotada para o futuro |
| — | 18/11/2026 | Cadastrar/remover nichos pela tela | Matheus | — | — | **Feito (20/11)**: Configurações → Nichos e categorias (áreas e categorias de lançamento). Modelos por nicho (prompt/regras próprios) continuam no item 11 |
| — | 18/11/2026 | ~~Trocar o código de 2 etapas~~ [1] | Matheus | — | — | Feito: login só e-mail e senha |

### Notas
1. **Login sem app autenticador** (18/11). Feito: o login ficou só com e-mail e senha. Por isso a
   Cloudflare Access passou a ser obrigatória na publicação (ela pede um código no e-mail antes
   de a tela de login aparecer).

2. **Telefone sincronizado com os contatos** (Matheus, 18/11). Na clínica, aba Visão geral,
   campo "Telefone do responsável":
   - **Salvar no celular:** ao salvar a clínica, um fluxo do **n8n** cria ou atualiza o contato
     no **Google Contatos** da conta da SYN (nome: "Responsável — Clínica X"). Os celulares de
     vocês sincronizados com essa conta recebem o contato sozinhos.
   - **Puxar dos contatos:** digitando só o nome, o painel pergunta ao n8n se já existe alguém com
     esse nome no Google Contatos e sugere o telefone.
   - **Botões ao lado do telefone:** "WhatsApp" (abre a conversa direto, `wa.me`) e "Ligar"
     (`tel:`). O CRM já tem esses botões.
   - **Como fazer:** o painel avisa o n8n por um webhook (`/contatos/sincronizar`); o n8n usa o nó
     Google Contacts com a conta da SYN. É preciso autorizar o n8n no Google uma vez.
   - **Cuidados:** só o telefone do responsável vai para os contatos, não os pacientes (LGPD).
   - **Áreas:** /n8n (fluxo), /frontend (botões e sugestão), /infra (credencial Google no n8n).

3. **Lembrete do CRM no Telegram:** todo dia às 8h, o n8n manda no grupo interno a lista de
   contatos com "próximo contato" para hoje ou atrasado, com link para a ficha.

4. **Novos acessos pela tela:** hoje é preciso o terminal do Easypanel. Uma tela em
   Configurações → Acessos para convidar alguém (com aprovação dos dois sócios) evitaria isso.

5. **Memória e disco do servidor:** a API do Easypanel mostra uso de CPU, memória e disco de cada
   serviço; dá para trazer para a tela Servidor com um alerta quando passar de 85%.

6. **CRM e Clínicas juntos** (Matheus, 18/11). **Já feito:** "Virou cliente" cria a clínica; a
   clínica mostra a ficha do CRM (origem e anotações) ou um botão para criar a ficha; no CRM, quem
   é cliente mostra a situação da clínica com atalho. **Próximos passos sugeridos:**
   - Ao cadastrar clínica nova pela tela Clínicas, criar a ficha do CRM sozinha.
   - Aba "Cliente" na clínica com histórico de pagamentos (lançamentos dela) e anotações do CRM.
   - Clínica pausada ou apagada volta para o CRM como "perdido", com o motivo.
   - Alerta no CRM quando um cliente fica muitos dias sem mensagens (risco de cancelar).

## Lista de feedback A–L do painel (Matheus, 19/11/2026)

Texto original do Matheus (colado em 19/11/2026). A coluna **Situação** é atualizada a cada
entrega; a coluna **Ordem** é a sequência combinada (B → D → E → C → I → G → H → K → J).

| Item | Pedido (texto do Matheus) | Situação | Ordem |
|---|---|---|---|
| A | Criação automática ao criar clínica: ao criar, já criar a instância na Evolution e a pasta + fluxo no n8n (não só ao clicar em "Gerar QR Code"). Ao excluir: apagar a instância na Evolution e a pasta/fluxos no n8n, com confirmação e lixeira. | ✅ Feito (fase 2, `fa60545` + correção `36ad537`) | — |
| B | Modo de resposta Desligado/Teste/IA com "Responder só estes números" e o contrato (`modo_resposta`, `mensagem_teste`, `numeros_teste`, LEFT JOINs). Botão de ligar/desligar a IA com cara de botão de verdade, na clínica e no Controle. | ✅ Feito (modo: `9de8915`; botão: `7e2b4d9`) | 1º |
| C | Tela Início: simplificar (poucos cartões grandes, o que importa no dia). Conferir se "Mensagens hoje" e "Pedidos de humano" contam de verdade a partir de mensagens/conversas; sem dado = "0", sem quebrar. | ✅ Feito (19/11) | 4º |
| D | Tela Controle: sem o título e o texto explicativo, abrir direto no chat. Cores mais leves (cartão na lista de Clínicas diferenciado, mas suave). Altura fixa, como no WhatsApp Web: só a lista de contatos e o chat rolam, cada um por conta própria. | ✅ Feito (19/11) | 2º |
| E | Tela da clínica: enxugar. Visão geral só com nome, área, responsável, mensalidade e situação. Tirar o cabeçalho com nome + foto (ou deixar bem discreto). "Excluir clínica" numa aba própria no fim, ao lado de "Números", com confirmação. "Criar ficha" sai da Visão geral. | ✅ Feito (19/11). O telefone do responsável continua junto do responsável | 3º |
| F | Operação: não mexer. Vamos refazer de outro jeito depois. | Combinado (não mexer) | — |
| G | Auditoria: mostrar no máximo os 100 mais recentes, o resto arquivado (não some do banco). Visão de arquivo com filtros por semana, mês, data específica, período e por quem fez. | ✅ Feito (19/11) | 6º |
| H | Financeiro por clínica: quanto paga por mês, desde quando paga, próximo vencimento, situação (em dia/atrasado), total já pago e custo de IA → quanto sobrou. | ✅ Feito (19/11): Dashboard → Por clínica | 7º |
| I | Conversas: formatação do WhatsApp (\*negrito\*, \_itálico\_, \~riscado\~, mono) ✅; não repetir "IA · IA" (conferir no teste com o QR); marcar mensagens sem resposta por IA desligada ✅. | Formatação e marca ✅. "IA · IA": **conferir quando conectarmos o WhatsApp de teste** | 5º |
| J | Simulador de prompt por clínica (aba IA): prompt editável à esquerda, chat de simulação à direita; rascunho vs. publicado, histórico de versões, "Recomeçar conversa"; mesmo motor do n8n por um webhook de simulação que não envia no WhatsApp nem grava em conversas. Defina o contrato. | ✅ Painel feito (19/11); contrato em `specs/contrato-simulacao.md`. **Falta o WF 09 no n8n (Claude do navegador)** | 9º (último) |
| K | Aviso de edição simultânea, histórico de alterações, lixeira ✅, permissões (só leitura por enquanto; por clínica só no painel do cliente), QR reaproveitável para o futuro painel do cliente. | ✅ Feito (19/11): edição simultânea, aba Histórico, acesso só leitura, QR reaproveitável. Lixeira na fase 2 | 8º |
| L | Futuro (só anotar): modelos por nicho (Estética, Odonto, Fisio…), base de conhecimento por clínica, formulário de onboarding, painel do cliente. | Anotado (ideias 7, 11, 12 e 13 da lista acima) | — |

## O que NÃO é desta área
- Implementar ideias. Nada é construído a partir desta conversa.

## Estado atual
Lista criada em 18/11/2026, com 8 ideias. A nº 1 (telefone sincronizado) está aprovada pelo Matheus.

## Próximos passos
- Revisar a lista com o Breno e escolher a ordem.

## Pendências para outras áreas
- **/n8n:** fluxo de sincronização com Google Contatos (ideia 1) e lembrete diário do CRM (ideia 2).

7. **Operação de vendas completa** (Matheus, 18/11). O CRM virou "Operação" (quadro de arrastar,
   feito). A ideia é montar do zero a estrutura de vendas da SYN: prospecção, follow-up,
   marcar e agendar reunião, agendamento automático com o n8n. É grande: antes de construir,
   desenhar com os sócios (o que é automático, por qual canal, com qual agenda, quais regras do
   WhatsApp para não arriscar bloqueio do número).

8. **Pizzaria** (Matheus, 18/11). Matheus desistiu de cadastrar nichos pela tela: cada ramo novo
   precisa de estrutura própria (pizzaria = cardápio, pedidos). Quando ele pedir: acrescentar
   "Pizzaria", tirar "Outro" e planejar o que muda (cardápio etc.). Hoje os nichos ficam em
   `NICHOS` (`frontend/painel-admin/src/lib/clinicas.ts`).
