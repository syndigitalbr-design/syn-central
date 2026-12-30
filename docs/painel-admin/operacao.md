# Painel admin: operação do dia a dia

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).
> Checklist geral (Telegram, WhatsApp, n8n): seção 10 do SYN-CONTEXTO.

## Se der erro, faça isso

| Sintoma | O que fazer |
|---|---|
| Mensagem com **1 risco só** (não chega no número da clínica) | A conexão do número com a Evolution caiu. Abra `https://admin.syngroup.online/api/saude` → `whatsapp.oQueFez`: "conexão <instância>: <estado> (motivo N)" (14/12/2026). Motivo 401 = desconectado pelo celular (reconectar com QR); 440 = outro aparelho/servidor usando a mesma sessão; 515 = a Evolution precisa reiniciar; 408 = sem resposta do WhatsApp. Não precisa de internet no chip, só abrir o WhatsApp no celular a cada 14 dias. |
| Mensagens chegam, mas a IA não responde em **nenhum** número; erro 503 `LICENSE_REQUIRED` | A Evolution 2.4.0 ou mais nova está sem ativação (29/12/2026). Confira em `https://evolution.syngroup.online/license/status` (precisa dizer `active`). Ative em `https://evolution.syngroup.online/manager/login` com a chave que está no Easypanel → evolution-api → Environment → `AUTHENTICATION_API_KEY`. |
| O "digitando…" não aparece no WhatsApp | Abra `https://admin.syngroup.online/api/saude` → `digitando`: os últimos pedidos à Evolution (11/12/2026). `pediuMs` = tempo de digitando pedido; `demorouMs` ≈ `pediuMs` quer dizer que a Evolution fez a espera; `status`/`erro` = o que ela respondeu; `enviadoPara`/`evolutionMandouPara` = formato do endereço (número ou `@lid`), sem o número. Some ao reiniciar o painel. |
| `admin.syngroup.online` não abre ("not found", 404, 502) | 1) Easypanel → `syn-central`: está rodando (verde)? Se não, **Deploy**. 2) Logs do `syn-central`. 3) O Actions mais recente está verde? 4) `https://admin.syngroup.online/api/saude` responde `{"ok":true}`? |
| Loop de redirecionamento | Cloudflare → SSL/TLS em **Full (strict)** |
| Log diz `Configuração inválida — DATABASE_URL…` ou `APP_SECRET_KEY…` | Easypanel → syn-central → Environment: a variável falta ou está errada. A `APP_SECRET_KEY` precisa ter 44 caracteres (32 bytes em base64) |
| Log diz que não conecta no banco (`ECONNREFUSED`, `password authentication failed`) | `syn-central-db` está rodando? A senha na `DATABASE_URL` é a mesma de syn-central-db → Credentials? O host é `agenciadeia_syn-central-db`? |
| Esqueci a senha (não sou o dono) | O dono troca em Configurações → Acessos → Trocar senha |
| O dono esqueceu a senha | Easypanel → syn-central → Console → `node redefinir-senha.mjs syndigital.br@gmail.com` |
| Login bloqueado depois de 5 senhas erradas | Espere 15 min. Ou: o dono troca a senha da pessoa em Configurações → Acessos (isso libera na hora). Para o dono: `node redefinir-senha.mjs` no Console (também libera) |
| Fui jogado para o login toda hora | Normal depois de 30 min parado. Se acontecer antes: o relógio do servidor ou o cookie bloqueado no navegador. Tente outra aba / limpe os cookies do site |
| Chave de API com ✗ Inválida | Clique em **Pegar a chave**, gere de novo e cole. Depois **Verificar de novo** |
| Todas as chaves sumiram / erro ao ler chaves | A `APP_SECRET_KEY` mudou. Volte a chave antiga (cópia do Matheus) ou cadastre as chaves de novo |
| Servidor → "Uso do servidor" pede a chave ou dá erro | Configurações → APIs → Easypanel: chave válida? O Easypanel está no ar? |
| QR Code não aparece / não conecta | Evolution no ar (tela Servidor)? Chave da Evolution válida? Gere outro QR (vale 1 min). No celular: Dispositivos conectados → Conectar dispositivo |
| Foto ou número do WhatsApp não aparecem | A foto atualiza ao conectar e depois a cada 6 h. Se o perfil não tem foto, aparecem as iniciais |
| Tela cortada ou sem rolagem | **Ctrl+Shift+R** (recarregar do zero). Se continuar, print da tela inteira para o Claude do VS Code |
| Actions vermelho | GitHub → Actions → execução → copiar o erro → mandar para o Claude do VS Code. A versão no ar continua a anterior; nada quebra |
| Versão nova deu problema | Voltar versão: ver [deploy.md → rollback](deploy.md#como-voltar-para-a-versão-anterior-rollback) |
| Painel lento ou servidor apertado | Tela Servidor → Uso do servidor: quem está usando mais memória? Se a memória passar de 85% sempre, avaliar o KVM 2 |

## Backup do banco (`syn_central`)

O banco guarda clínicas, conversas, acessos e finanças. **Perder = perder tudo.**

### Backup automático: script pronto (03/12/2026), falta ligar na VPS
**Recomendado:** o script [infra/backup/backup-bancos.sh](../../infra/backup/backup-bancos.sh).
Ele copia os 3 bancos todo dia às 03:00, confere se cada cópia está completa, guarda 14 dias
na VPS e, com o R2 configurado, manda uma cópia para fora do servidor. Para ligar (5 minutos no
terminal da VPS) e para restaurar, siga [infra/backup/LEIA-ME.md](../../infra/backup/LEIA-ME.md).

Outra opção, pelo próprio Easypanel (se preferirem a tela):
1. Cloudflare → **R2** → criar bucket `syn-backups` (10 GB grátis) e uma chave de API do R2
   com acesso só a esse bucket (guardar no gerenciador de senhas).
2. Easypanel → `syn-central-db` → aba **Backups** → destino S3 (R2) com essa chave →
   agendar **todo dia às 03:00**, manter **30 cópias**.
3. Fazer o mesmo para `n8n-db` e `evolution-api-db`.
4. Uma vez por mês, baixar um backup e conferir se ele abre (o Claude ajuda).

### Backup na mão (antes de qualquer mudança arriscada)
No console da **VPS** (Hostinger → VPS → Terminal, ou SSH), rode:
```bash
docker exec $(docker ps -qf name=agenciadeia_syn-central-db) \
  pg_dump -U syn -d syn_central -Fc > /root/backup-syn-central-$(date +%F).dump
ls -lh /root/backup-syn-central-*.dump
```
O arquivo fica em `/root/` na VPS. Para levar para o seu PC, use o gerenciador de arquivos da
Hostinger ou `scp`.

### Restaurar um backup
⚠️ Isso **substitui** os dados atuais pelos do backup. Faça um backup do estado atual antes.
1. Easypanel → `syn-central` → **Stop** (desliga o painel para ninguém gravar no meio).
2. No console da VPS:
   ```bash
   docker exec -i $(docker ps -qf name=agenciadeia_syn-central-db) \
     pg_restore -U syn -d syn_central --clean --if-exists < /root/backup-syn-central-AAAA-MM-DD.dump
   ```
3. Easypanel → `syn-central` → **Start**. Conferir se as clínicas e acessos voltaram.

## Manutenção periódica

| Quando | O quê |
|---|---|
| Toda semana | Olhar a tela Servidor (memória e disco) e a Auditoria (logins estranhos) |
| Todo mês | Conferir se um backup abre; ver se há atualização de segurança das imagens |
| Ao entrar alguém novo | Dono cria o acesso no painel **e** adiciona o e-mail na Cloudflare Access |
| Ao sair alguém | Dono remove o acesso no painel **e** tira o e-mail da Cloudflare Access |
