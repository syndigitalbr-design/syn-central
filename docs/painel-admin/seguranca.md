# Painel admin: login, sessão, acessos e criptografia

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).
> Sem senhas, tokens ou chaves aqui: só onde ficam.

## Camadas de proteção (de fora para dentro)

1. **Cloudflare Access** (a ligar): antes da tela de login, a Cloudflare pede o e-mail e manda um
   código. Só e-mails da lista passam. Precisa da **nuvem laranja** no registro `admin`.
2. **Login do painel**: e-mail + senha. Não existe cadastro pela tela.
3. **Cada tela e cada ação** confere o login no banco de novo (não confia só no cookie). Na
   **própria tela**, não só no `layout.tsx`: o Next.js pode montar só a tela sem rodar o layout de
   novo (auditoria 27/11/2026). O teste `src/app/telas-protegidas.test.ts` falha se alguma tela
   do admin ou do painel do cliente ficar sem essa conferência.
4. **Auditoria**: tudo fica registrado, inclusive tentativas de login erradas.

## Login

- E-mail + senha. Login com Google e código de 2 etapas (aplicativo autenticador) foram
  **retirados** a pedido dos sócios. A coluna `totp_segredo_cifrado` continua na tabela,
  preenchida com um valor aleatório que não é usado.
- **Bloqueio por tentativas:** 5 senhas erradas seguidas → aquele e-mail fica bloqueado por
  **15 minutos**. Acertar a senha zera a contagem. Trocar a senha da pessoa (pelo dono ou pelo
  `redefinir-senha.mjs`) também libera o bloqueio na hora e derruba as sessões abertas dela.
- E-mail que não existe leva o mesmo tempo para responder que um e-mail certo (para ninguém
  descobrir quais e-mails existem).
- Senha mínima: **10 caracteres**.
- **Limite por aparelho (auditoria 27/11/2026, `src/lib/seguranca/limite-login.ts`):** no máximo
  **20 tentativas de entrar por IP a cada 15 minutos** (admin e painel do cliente) e no máximo
  **4 senhas conferidas ao mesmo tempo** (cada conferência usa ~32 MB de memória; uma enxurrada
  de tentativas derrubaria a VPS). O erro de senha é somado direto no banco, então tentativas ao
  mesmo tempo não passam do limite de 5. O IP vem do `cf-connecting-ip` da Cloudflare. Recomendado
  também: regra de *Rate limiting* na Cloudflare para `/entrar`.

## Como a senha é guardada

Nunca guardamos a senha, só um "resumo" dela feito com **scrypt** (um método lento de propósito,
para dificultar quem tentar adivinhar). Formato na coluna `admins.senha_hash`:
`scrypt$32768$8$1$<sal>$<resumo>`. O "sal" é aleatório para cada senha.

## Sessão (ficar logado)

- Ao entrar, o painel cria um código aleatório de 32 bytes e guarda no navegador num cookie
  chamado `syn_sessao`. No banco (tabela `sessoes`) fica só o **resumo SHA-256** desse código:
  quem ler o banco não consegue usar a sessão de ninguém.
- O cookie é `httpOnly` (o JavaScript da página não lê), `sameSite=strict` (não vai para outros
  sites) e `secure` no servidor (só por HTTPS).
- **Inatividade:** 30 minutos sem usar → a sessão expira (`SESSION_IDLE_MINUTES`).
  O último uso é gravado no máximo uma vez por minuto. As telas que se atualizam sozinhas
  (Servidor, "quem está online") **não** contam como uso.
- "Sair dos outros aparelhos" apaga todas as suas sessões menos a atual.
- O `proxy.ts` (porteiro) manda para `/entrar` quem chega sem o cookie, menos em `/entrar`,
  `/api/saude` e `/api/local`. Ele só olha se o cookie **existe**; quem confere se vale é a tela.
- **Qual painel abre** (admin, cliente ou site) é decidido pelo cabeçalho `host`. O
  `X-Forwarded-Host` só vale quando o `host` é o endereço interno do servidor: antes, quem
  escrevesse esse cabeçalho conseguia abrir o login do admin pelo endereço `clientes.`, sem passar
  pela Cloudflare Access (auditoria 27/11/2026).

## Dono e acessos

- **Dono:** `syndigital.br@gmail.com` (fixo no código, `src/lib/auth/acessos.ts`).
  - Acesso total. Não pode ser removido.
  - A senha dele **não muda pelo site**, nem por ele. É a chave reserva caso algo dê errado.
  - Para mudar a senha do dono: Easypanel → `syn-central` → **Console** →
    `node redefinir-senha.mjs syndigital.br@gmail.com` (o Matheus digita a senha nova).
- **Demais acessos:** só o dono cria, em Configurações → Acessos:
  - digita o nome, o **e-mail por extenso duas vezes** (é a aprovação escrita) e a senha duas vezes;
  - pode trocar a senha de qualquer acesso (isso derruba as sessões abertas da pessoa);
  - pode remover um acesso digitando o e-mail dele por extenso.
- **Tipo de acesso** (item K, 19/11/2026, migration 0010 `admins.papel`):
  - **Acesso total:** muda tudo, menos os acessos (que são só do dono).
  - **Só leitura:** vê tudo, mas não muda nada. Os botões de salvar aparecem desligados ("(só
    leitura)") e uma faixa avisa no topo. **O servidor também recusa:** toda ação que muda algo
    começa com `exigirEscrita()` (em `src/lib/auth/sessao.ts`). Ficam liberados para só leitura:
    conferir se o WhatsApp conectou, o próprio perfil, a própria senha e sair dos outros aparelhos.
  - O dono escolhe ao criar o acesso e troca depois em **Trocar tipo de acesso, senha ou
    remover**. O dono nunca fica só leitura. Permissão por clínica fica para o painel do cliente.
- Quem não é dono vê a lista de acessos, mas não mexe.
- Cada pessoa nova também precisa entrar na lista da **Cloudflare Access**.

## Aviso de edição simultânea

Cada formulário da clínica (Dados, Telegram, IA, Modo teste, Regras) leva escondida a hora em que a
tela foi aberta (`_aberto_em`). Ao salvar, o painel olha na Auditoria se **outra pessoa** salvou o
mesmo item depois disso; se sim, **não salva** e mostra "Breno mudou isso às 14:02, depois que você
abriu esta tela. Recarregue a página para ver o que mudou e salve de novo." A mesma pessoa em
outra aba não é bloqueada. Código: `src/lib/edicao.ts`.

## Criptografia das chaves de API (APP_SECRET_KEY)

As chaves salvas em Configurações → APIs ficam no banco, na tabela `integracoes`,
**sempre embaralhadas** (cifradas):

- Método: **AES-256-GCM** (padrão de mercado; além de esconder, detecta se alguém mexeu no dado).
- Chave do embaralhamento: a variável `APP_SECRET_KEY` (32 bytes em base64), que fica só no
  Easypanel → `syn-central` → Environment, com cópia guardada pelo Matheus.
- Formato gravado: `v1:<iv>:<tag>:<dados>` (tudo em base64; o `iv` é aleatório a cada vez).
- A tela nunca recebe a chave inteira: mostra só o final (`••••1234`).
- Ordem de prioridade: chave salva no painel **vale mais** que a variável de ambiente de mesmo nome.

⚠️ **Se a `APP_SECRET_KEY` mudar ou se perder**, as chaves salvas no painel ficam ilegíveis.
O conserto é cadastrar as chaves de novo em Configurações → APIs. Os logins continuam
funcionando (senhas não dependem dela).

## Quem está online

Cada aba aberta avisa o servidor a cada 15 s (`/api/presenca`) e também mantém a linha ao vivo
(`/api/ao-vivo`). Fica "online" quem avisou nos últimos 45 s; abrir o painel aparece na hora e
fechar some em ~5 s. Essa lista fica só na memória do servidor (some se o painel reiniciar) e não
renova o login.

## Avisos ao vivo

Toda linha nova da Auditoria **que deu certo** e que muda algo vira um aviso para **todos os
logados** (login, saída e teste do Telegram não viram aviso). O aviso leva só o primeiro nome de
quem fez e uma frase ("cadastrou a clínica X"); **nunca** leva senhas, chaves ou o antes/depois.
A linha ao vivo confere o login a cada 20 s: acesso removido ou login vencido fecha a linha e
manda a tela para `/entrar`. O catálogo de frases e cores fica em `src/lib/acoes.ts`.

## Auditoria

Tabela `auditoria`: quem (`admin_id`), o quê (`acao`), em quê (`alvo`), antes/depois e se deu certo.
Chaves de API **nunca** são gravadas na auditoria (só o nome da chave).

Nomes de ação usados hoje: `login.senha`, `admin.criar`, `senha.trocar`, `senha.redefinir`,
`sessoes.encerrar`, `perfil.atualizar`, `acesso.criar`, `acesso.senha`, `acesso.remover`,
`clinica.criar`, `clinica.atualizar`, `clinica.apagar`, `whatsapp.conectar`, `whatsapp.vincular`,
`whatsapp.desconectar`, `telegram.salvar`, `ia.salvar`, `ia.ligar`, `ia.desligar`, `regras.salvar`,
`lancamento.criar`, `lancamento.apagar`, `crm.criar`, `crm.atualizar`, `crm.etapa`,
`crm.virar_clinica`, `api.salvar`, `api.remover`, `aparencia.cores`.

## Cabeçalhos de segurança (01/12/2026)

Em produção, toda resposta leva HSTS (2 anos, com subdomínios e preload), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (sem câmera, microfone, localização e pagamento), COOP e uma CSP (`next.config.ts`). A CSP permite só o próprio endereço, imagens por https (fotos do WhatsApp e do Google) e `'unsafe-inline'` em script e estilo, que o Next precisa nas páginas pré-montadas; trocar por nonce deixaria todas as páginas dinâmicas. `poweredByHeader: false` e sem source maps no navegador.

- **Um endereço por parte:** o site responde só em `syngroup.online`; `www.` e `site.` levam para lá com 301 (`src/proxy.ts`). Admin, cliente e site não abrem as telas uns dos outros (404), e `/api` só existe no admin.
- **`/.well-known/security.txt`** (RFC 9116) em `public/.well-known`, aberto em qualquer endereço. Renovar o `Expires` antes de 01/12/2027.
- **Depende da hospedagem:** os cabeçalhos internos `X-Middleware-Rewrite` e `X-Nextjs-*` são do próprio Next e não dá para tirar pelo código sem quebrar o roteamento. Para esconder, crie no Easypanel (Traefik) um middleware de cabeçalhos que os remova da resposta, ou ligue a nuvem laranja da Cloudflare com uma Transform Rule de cabeçalhos de resposta.
- **Teste:** `curl -I https://syngroup.online`, `curl -I https://clientes.syngroup.online/entrar` e `curl -I https://admin.syngroup.online/entrar`; e securityheaders.com e developer.mozilla.org/observatory.

## Áreas por pessoa (02/12/2026)

O dono marca, em Configurações → Acessos, quais áreas cada pessoa vê (`admins.areas_bloqueadas`, `src/lib/auth/areas.ts`). O porteiro (`src/proxy.ts`) sempre escreve o endereço da tela no cabeçalho interno `x-syn-caminho` (o que vier de fora é trocado), e `exigirAdmin` (que roda em toda tela e em toda ação) manda para a primeira área liberada quando a área está bloqueada. Configurações e as rotas `/api` não são áreas. O dono nunca é bloqueado.

## Contratos (03/12/2026)

Texto do modelo (copiado para cada contrato), campos da SYN, dados do cliente, texto final e arquivos ficam cifrados com AES-256-GCM (`src/lib/seguranca/cripto.ts`, chave `APP_SECRET_KEY`). Acesso no admin: só o dono e quem ele liberar (`admins.contratos_liberado`); "só leitura" nunca, mesmo liberado; a conferência está em cada tela, ação e rota (`exigirPodeContratos`). No painel do cliente, só os contratos da empresa da sessão e já liberados; arquivos pelas rotas `/api/portal/contrato/...`, que conferem a sessão do cliente. O HTML do contrato é gerado por `contratoEmHtml`, que escapa tudo antes de formatar.
