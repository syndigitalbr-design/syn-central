# Google Agenda conectado pelo próprio cliente

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).
> Feito em 03/12/2026 (pedido do Breno). Desenho: [specs/2026-12-03-google-agenda-cliente-design.md](../superpowers/specs/2026-12-03-google-agenda-cliente-design.md).

## Como funciona

1. O cliente (ex.: uma barbearia) entra no painel dele, em **clientes.syngroup.online → Configurações →
   WhatsApp e canais**, e clica em **Conectar Google Agenda**.
2. O Google abre. Ele entra na conta Google dele e clica em **Permitir**. Volta para o painel com
   "Conectado como fulano@gmail.com".
3. A partir daí, a IA usa a agenda **dele**: lê os horários ocupados, oferece só os livres e cria, remarca
   e cancela os horários combinados no WhatsApp.
4. No admin, em **Clientes → (cliente) → Agenda**, vocês veem a conexão, escolhem **qual agenda** da conta
   usar (padrão: a principal), o **fuso horário** e a prévia dos horários livres. Também dá para desconectar.

Regras:
- Se o cliente **não** conectou o Google dele, continua valendo o jeito antigo: uma agenda compartilhada com
  o Google da SYN e o ID colado no admin.
- Se ele conectou, a conta dele vence. Se desconectar, volta para o jeito antigo (se houver ID colado).
- Se ele cancelar a permissão direto no Google, o painel marca "permissão cancelada", a IA **não confirma
  horário** (anota a preferência e diz que a equipe confirma) e as telas pedem para conectar de novo.
- A IA continua só marcando horário se a chave **"A IA pode agendar"** estiver ligada na aba Agenda.

## Onde ficam as chaves

Nenhuma chave nova. É a **mesma credencial do Google** que já existe, em **Configurações → APIs → Google
(Agenda e Meet)**. A permissão de cada cliente fica cifrada no banco (tabela `google_contas`, dono
`clinica:<id>`). Nunca aparece em tela, log ou auditoria.

## O que vocês fazem UMA vez no Google Cloud

Projeto: **SYN Central** (já existe), em console.cloud.google.com.

1. **Ativar a Calendar API** (provavelmente já está): APIs e serviços → Biblioteca → "Google Calendar API"
   → Ativar.
2. **Tela de consentimento OAuth** (APIs e serviços → Tela de consentimento OAuth / "Google Auth Platform"):
   - Nome do app: **SYN**. E-mail de suporte: o e-mail da SYN. Logo: o da SYN (opcional, mas ajuda na
     verificação).
   - Página inicial: `https://syngroup.online`
   - Política de privacidade: `https://syngroup.online/privacidade`
   - Termos de serviço: `https://syngroup.online/termos`
   - Domínio autorizado: `syngroup.online`
   - **Escopos** (Acesso a dados → Adicionar escopos): `openid`, `.../auth/userinfo.email`,
     `.../auth/userinfo.profile`, `https://www.googleapis.com/auth/calendar.events`,
     `https://www.googleapis.com/auth/calendar.calendarlist.readonly` (e o do Meet, que o admin já usa).
3. **Endereço de retorno** (APIs e serviços → Credenciais → a credencial "Aplicativo da Web" que já existe
   → URIs de redirecionamento autorizados) — **acrescente**, sem apagar o do admin:
   `https://clientes.syngroup.online/api/portal/google/retorno`
4. **Publicar o app** (Público-alvo → Status de publicação → **Publicar app** / "Em produção").
   Isto é importante: enquanto o app estiver em **"Teste"**, o Google só deixa entrar quem estiver na lista
   de usuários de teste **e derruba a conexão a cada 7 dias**. Se quiserem testar antes de publicar,
   adicionem o Gmail do teste em "Usuários de teste".

Depois de publicar, sem a verificação (abaixo), o cliente vê uma tela "O Google não verificou este app".
Ele consegue seguir em **Avançado → Ir para SYN (não seguro)**. Funciona, mas assusta, e há um limite de
**100 contas** no total.

## Verificação do Google (tira o aviso e o limite de 100)

Os escopos de agenda são "sensíveis", então o Google pede uma verificação. Na tela de consentimento,
clique em **Enviar para verificação** (ou "Verification Center"). Eles pedem:

1. **Domínio verificado**: `syngroup.online` verificado no **Google Search Console**, com uma conta que
   seja dona do projeto no Google Cloud (a verificação é por registro TXT no DNS da Cloudflare).
2. **Páginas no domínio**: página inicial, privacidade e termos em `syngroup.online` — já existem. A
   privacidade já explica o uso do Google Agenda dos clientes (atualizada em 03/12/2026).
3. **Justificativa de cada escopo**, em inglês, curta. Exemplo:
   - `calendar.events`: "Our WhatsApp AI receptionist reads busy times and creates, reschedules and cancels
     the appointments that the business's customers book through WhatsApp, in the business's own calendar."
   - `calendar.calendarlist.readonly`: "Lets the business pick which of its calendars receives the
     appointments."
4. **Vídeo de demonstração** (YouTube, pode ser "não listado"), mostrando: o painel do cliente, o botão
   Conectar Google Agenda, a tela de permissão do Google **com o endereço do navegador aparecendo e o
   ID do cliente OAuth visível**, e um horário marcado pela IA aparecendo na agenda.
5. **Prazo**: em geral de alguns dias a poucas semanas. O Google responde por e-mail, às vezes pedindo
   ajustes. Até sair, funciona com o aviso (passo 4 da seção acima).

## Onde está no código

| O quê | Onde |
|---|---|
| Conectar, desconectar, listar agendas, permissão cancelada | `src/lib/integracoes/google.ts` (`conectarCliente`, `conexaoCliente`, `desconectarCliente`, `listarAgendas`, `escolherAgendaCliente`) |
| Qual conta a IA usa | `src/lib/agenda-conta.ts` (`contaAgendaDoCliente`) |
| Proteção da volta do Google | `src/lib/cliente/google-estado.ts` |
| Rotas do painel do cliente | `src/app/api/portal/google/conectar` e `.../retorno` |
| Tela do cliente | `src/app/portal/(painel)/configuracoes/page.tsx` (aba WhatsApp e canais) |
| Tela do admin | `src/app/(painel)/clinicas/[id]/agenda/page.tsx` |
| Fuso horário | `src/lib/agenda-ia.ts` (`FUSOS_BR`, `fusoDoCliente`), coluna `clinica_ia.agenda_fuso` |
| Banco | migration `0053_google_agenda_cliente.sql` |
