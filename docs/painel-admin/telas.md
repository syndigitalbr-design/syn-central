# Painel admin: todas as telas e o que cada botão faz

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).

Endereço: **https://admin.syngroup.online** (no PC: http://localhost:3000).
Toda tela, menos `/entrar`, exige login. Toda ação que muda algo fica registrada na **Auditoria**.

## Partes fixas (aparecem em todas as telas)

**No computador:** menu à esquerda. **No celular:** barra fina no topo + botão ☰ que abre o menu.

| Item | O que faz |
|---|---|
| Cartão amarelo "Olá, Nome! 👋" | Mostra sua foto e e-mail. Clicar abre Configurações → Perfil |
| "N online agora" | Quantas pessoas estão com o painel aberto. Muda **na hora** quando alguém abre o painel; quem fecha some em ~5 s |
| **Avisos no canto** (embaixo à direita; no celular, embaixo) | Quando **qualquer pessoa** muda algo, todos os logados veem, inclusive quem fez ("Você…"). **Verde** = adicionou, **vermelho** = excluiu, **amarelo** = alterou. A barrinha embaixo marca 6 s; o mouse em cima pausa; o **X** fecha. No máximo 4 ao mesmo tempo |
| Menu | Clínicas, Servidor, Dashboard, Operação, Auditoria, Configurações |
| Tema claro / Tema escuro | Troca o tema (fica salvo só no seu navegador). O escuro é o padrão |
| Sair | Encerra o login neste aparelho |

Se o login expirar (30 min sem usar), qualquer tela volta para `/entrar`.

**Nada precisa de F5.** O que uma pessoa muda aparece na hora na tela de todo mundo (listas,
números, status do WhatsApp, verificação das chaves). Quando sai uma versão nova do painel,
aparece o aviso "Nova versão do painel. Atualizando…" e a tela recarrega sozinha uma vez.
Se a internet cair, a tela reconecta sozinha e se atualiza ao voltar.

## /entrar — Login

Campos e-mail e senha + botão **Entrar**. 5 senhas erradas seguidas bloqueiam aquele e-mail
por 15 minutos. Não existe cadastro pela tela nem login com Google (de propósito).

## /clinicas — Lista de clínicas

- Cartão de cada clínica: foto do WhatsApp (ou as iniciais), nome, nicho, situação,
  sinais de WhatsApp / Telegram / IA, mensalidade.
- **Busca** (nome, responsável ou telefone): filtra sozinha 0,3 s depois que você para de digitar.
- **Filtros**: situação (implantação, ativa, pausada); WhatsApp (conectado, desconectado, sem WhatsApp); IA (ligada, desligada); ordem (nome, mais novas, maior mensalidade).
- **+ Nova clínica**: abre `/clinicas/nova`.

### /clinicas/nova
Nome, nicho, responsável, telefone, situação, mensalidade → **Cadastrar clínica**.
Cria a clínica e as linhas vazias de WhatsApp, Telegram, IA e Regras.

### /clinicas/[id] — Página da clínica

Topo: foto, nome, nicho, situação e os 3 sinais. Abas:

| Aba | O que tem | Botões |
|---|---|---|
| **Visão geral** | Dados da clínica | **Salvar dados**; **Criar ficha na Operação** (se ainda não tiver). **Mensalidade:** campo vazio quando não tem valor; aceita só números; ao sair do campo formata sozinho (500 → 500,00; 1500 → 1.500,00); vazio = sem mensalidade; **Apagar para sempre** (precisa digitar o nome da clínica; apaga tudo dela) |
| **WhatsApp** | Situação da conexão, número e nome do perfil | **Conectar WhatsApp** (cria a instância `syn-<slug>` na Evolution e mostra o QR Code); **Gerar QR Code** / **Gerar outro QR Code** (vale 1 minuto, a imagem renova a cada 20 s e a tela confere a cada 3 s se conectou); **Desconectar WhatsApp**; **Ligar a esta clínica** (usa uma instância que já existe, ex.: `syn-teste`). Situação mostrada: Conectado, **Não conectado** (inclui quando a Evolution ainda diz "conectando" depois de um QR Code que ninguém escaneou), Não configurado |
| **Telegram** | Chat ID e link do grupo da clínica | **Salvar Telegram**; **Enviar teste** (manda uma mensagem de teste no grupo) |
| **IA** | Liga/desliga, gasto do mês, prompt, modelo, limite mensal | **Ligar IA / Desligar IA**; **Salvar configuração** |
| **Regras** | Horário de atendimento por dia, pausa para humano (minutos), números ignorados | **Salvar regras** |
| **Conversas** | Lista de conversas e as mensagens da escolhida | Só leitura |
| **Números** | Mensagens recebidas, respondidas, leads, agendamentos, transferências no período | Escolher o período |

## /servidor — Servidor

Atualiza sozinha enquanto a aba está aberta.
1. **Serviços da SYN** (a cada 1 s): Painel, n8n, Evolution, Webhook, Easypanel. Para cada um:
   "No ar / Fora", tempo de resposta em ms e uma linha do último minuto.
   Botão **Abrir X** para os que têm site (n8n, Evolution manager, Easypanel).
2. **Uso do servidor** (a cada 2 s, vindo do Easypanel):
   processador (núcleos e %), memória, disco, tempo ligado e uma tabela com **cada serviço**:
   processador, memória, arquivos no disco. Serviço novo aparece com selo **novo**,
   parado aparece com selo **parado**, apagado some. O nome abre o serviço no Easypanel.
   Precisa da chave do Easypanel em Configurações → APIs.

## /dashboard — Dashboard (dinheiro da SYN)

Abas **Visão geral** e **Lançamentos**.

**Visão geral**
- Períodos prontos: Hoje, 7 dias, 30 dias, Este mês, Mês passado, 90 dias, Este ano;
  ou datas "de / até" + **Aplicar**. Agrupar por dia, semana ou mês.
- Cartões: Receita, Despesas, Lucro (ou Prejuízo), comparando com o período anterior.
- **Evolução**: gráfico de Receita × despesas ou Lucro, em Barras, Linhas ou Área.
- **Para onde foi o dinheiro**: despesas por categoria.
- **Clínicas no período**: receita, custo de IA e lucro de cada clínica.

**Lançamentos**
- Lista do mês. **Salvar lançamento** cria uma entrada (receita) ou saída (despesa) com categoria,
  descrição, valor, data e clínica (opcional). **Apagar** remove um lançamento.
- As mensalidades das clínicas ativas viram receita do mês sozinhas (marcadas como automáticas;
  dá para apagar se a clínica não pagou).

## /operacao — Operação (funil de vendas da SYN; antes se chamava CRM)

Endereços antigos `/crm/...` continuam funcionando (levam para `/operacao/...`).

- Colunas por etapa: Novo, Conversando, Proposta, Fechado, Perdido. Busca por nome.
- **Arrastar:** pegue o cartão e solte na coluna da etapa. Mouse: clicar e arrastar. Celular:
  **segurar o cartão um instante** e arrastar (deslizar rápido continua rolando a tela). Teclado:
  Tab até o cartão, Espaço para pegar, setas para escolher a coluna, Espaço para soltar, Esc
  cancela. Clicar no nome abre a ficha. O cartão muda na hora; se o servidor recusar, ele volta
  e aparece um aviso. Os outros logados veem a mudança ao vivo.
- **+ Novo contato** (`/operacao/novo`): empresa, responsável, telefone, e-mail, nicho, cidade,
  valor mensal, origem, próximo contato, observações → **Salvar contato**.
- **/operacao/[id]**: **Salvar** os dados; mudar a etapa; **Anotar** (anotação com data e autor);
  **Virou cliente: criar clínica** (cria a clínica com os dados do contato e liga os dois).

## /auditoria — Auditoria

Lista de tudo que foi feito: quem, quando, o quê, em que, se deu certo, e o antes/depois.
Inclui tentativas de login (certas e erradas). Só leitura.

## /configuracoes — Configurações

| Aba | O que tem | Botões |
|---|---|---|
| **Perfil e senha** | Nome e foto (até 200 KB) | **Salvar perfil**; **Trocar senha** (pede a atual). O dono não troca a senha pelo site: aparece o aviso "Senha do dono" |
| **APIs** | Chaves de cada integração, por grupo: WhatsApp (Evolution), Telegram, IA, n8n, Easypanel | **Salvar** (já confere se a chave funciona); **Remover**; **Verificar de novo**; **Pegar a chave** (abre a página onde a chave é gerada, com o passo a passo). Selo ✓ Válida / ✗ Inválida / ? Não deu para conferir. A chave aparece só com o final (••••1234) |
| **Acessos** | Quem tem acesso, quem está online, seus aparelhos | Só o dono: **Criar acesso** (nome, e-mail digitado duas vezes, senha digitada duas vezes); **Trocar senha** de outra pessoa; **Remover acesso** (digitar o e-mail por extenso). Todos: **Sair dos outros aparelhos** |
| **Aparência** | Cores do painel | Paletas prontas (SYN, Oceano, Floresta, Pôr do sol, Grafite, Uva) ou cor por cor, com prévia. **Salvar estas cores**; **Voltar ao padrão SYN**. Vale para todos os acessos |
