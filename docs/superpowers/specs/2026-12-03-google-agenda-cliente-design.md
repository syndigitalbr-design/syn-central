# Google Agenda conectado pelo próprio cliente — desenho

Data: 03/12/2026 · Pedido: Breno · Aprovado por: Breno (03/12/2026)

## Por quê
A IA já marca, remarca e cancela horários no Google Agenda, mas hoje o cliente (ex.: barbearia)
precisa compartilhar a agenda dele com o Google da SYN e alguém cola o ID no admin. Queremos que o
cliente só clique em "Conectar Google Agenda", entre na conta Google dele, clique em "Permitir" e
pronto. Ele nunca abre Google Cloud nem configurações do Google.

## Objetivos
- Painel do cliente (clientes.syngroup.online): botão "Conectar Google Agenda"; depois de
  conectado, "Conectado como fulano@gmail.com" e "Desconectar". Nada além disso.
- Admin (/clinicas/:id/agenda): status da conexão (conectado / desconectado / permissão cancelada),
  escolha de qual agenda da conta usar, fuso horário, as regras que já existem e a prévia dos
  horários livres.
- A IA usa a conta Google do próprio cliente para ler horários livres e criar, remarcar e cancelar
  eventos.

## Fora do escopo
- Aviso do Google quando o cliente mexe direto na agenda (events.watch). A IA já lê a agenda a cada
  resposta (cache de 60 s), então ela vê mudanças na hora.
- Uma agenda por profissional (vários barbeiros). Fica para depois.

## Não pode acontecer
- Um cliente ver ou mexer na conta Google de outro.
- Token aparecer em log, tela ou auditoria.
- Quebrar os clientes que hoje usam a agenda compartilhada com a SYN.

## Abordagens consideradas
1. **Escolhida: OAuth por cliente reaproveitando a integração Google que já existe**
   (`lib/integracoes/google.ts`, tabela `google_contas`, credencial em Configurações → APIs).
   Uma credencial só da SYN; cada cliente gera o próprio refresh token.
2. Continuar só com "compartilhe sua agenda com a SYN" e guiar o cliente com tutorial. Descartada:
   compartilhar agenda não dá para fazer pelo app do celular e o cliente teria que abrir
   configurações do Google.
3. Credencial em variáveis de ambiente (como no pedido original). Descartada: o projeto guarda as
   chaves das APIs cifradas no banco, editáveis em Configurações → APIs, e essa credencial já existe.

## Decisões
- Credencial: a mesma `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` de Configurações → APIs.
- Escopos do cliente: `openid email` + `calendar.events` (ler e mexer nos eventos) +
  `calendar.calendarlist.readonly` (listar as agendas da conta para o admin escolher). Mínimo
  necessário; a leitura de ocupados continua pela lista de eventos, que já funciona.
- `access_type=offline`, `prompt=consent`, e um estado aleatório amarrado à clínica da sessão, guardado
  em cookie httpOnly de 10 min (o retorno só grava na clínica de quem está logado e só se o estado bater).
- Retorno do Google do painel do cliente: `https://clientes.syngroup.online/api/portal/google/retorno`
  (os sócios cadastram no Google Cloud). O do admin continua igual.
- Guardar por cliente: refresh token cifrado, e-mail da conta, agenda escolhida (padrão `primary`),
  status (`conectado` | `revogado`), quando conectou. O access token fica só na memória (como hoje).
- Se o Google responder `invalid_grant`, marcar `revogado`; o admin e o cliente veem "a permissão
  foi cancelada, conecte de novo". A IA cai no texto de "agenda fora" (não confirma horário).
- Desconectar: revogar no Google e apagar a linha.
- Qual conta a IA usa: se o cliente conectou o Google dele, usa a conta dele; senão continua o jeito
  antigo (agenda compartilhada com o Google da SYN + ID colado no admin).
- Fuso horário por cliente (padrão America/Sao_Paulo) nas regras da agenda.
- Erros com mensagem clara: permissão negada, falta marcar permissão, API desativada, cota (429),
  token cancelado.
- Banco: tabela nova para a conexão Google de cada cliente (migration nova); coluna de fuso.
  Mudança de banco registrada em docs/painel-admin/banco.md e docs/areas/banco.md.

## Fica a critério de quem constrói
- Nomes de tabela, colunas e arquivos, seguindo o padrão do projeto.
- Se reaproveita `google_contas` (dono = `clinica:<id>`) ou cria tabela própria.
- Visual do botão e do status, seguindo o padrão das telas do painel do cliente.

## Entrega final aos sócios
1. Lista do que foi criado e alterado.
2. Chaves necessárias (onde ficam).
3. Passo a passo único no Google Cloud: projeto, Calendar API, tela de consentimento (nome,
   domínio syngroup.online, privacidade, escopos), credencial Web com os dois endereços de retorno,
   usuários de teste, e publicar o app (sair do modo Teste, que derruba a conexão a cada 7 dias).
4. O que é preciso para a verificação do Google (tirar o aviso de "app não verificado" e o limite
   de 100 usuários).
