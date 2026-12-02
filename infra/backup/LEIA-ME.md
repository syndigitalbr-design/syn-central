# Backup automático dos bancos

O script [backup-bancos.sh](backup-bancos.sh) copia os 3 bancos da SYN todo dia:

| Banco (serviço no Easypanel) | O que guarda |
|---|---|
| `syn-central-db` | Painel: clientes, conversas, acessos, finanças, contratos |
| `n8n-db` | Fluxos e credenciais do n8n |
| `evolution-api-db` | Conexões de WhatsApp (Evolution) |

Para cada banco, ele:
1. faz a cópia;
2. confere se ela está completa;
3. guarda a cópia em `/root/backups-syn` na VPS;
4. apaga as cópias com mais de 14 dias;
5. se o R2 estiver configurado, manda uma cópia para fora do servidor.

O script não guarda nenhuma senha. Ele usa o usuário que já existe dentro de cada banco.

## Ligar (uma vez só, ~5 minutos, no terminal da VPS)

Hostinger → VPS → **Terminal** (ou SSH como `root`). Cole:

```bash
mkdir -p /root/syn
curl -fsSL https://raw.githubusercontent.com/syndigitalbr-design/syn-central/main/infra/backup/backup-bancos.sh -o /root/syn/backup-bancos.sh
chmod +x /root/syn/backup-bancos.sh
/root/syn/backup-bancos.sh            # roda uma vez agora para testar (deve mostrar 3 ✅)
( crontab -l 2>/dev/null; echo '0 3 * * * /root/syn/backup-bancos.sh >> /var/log/syn-backup.log 2>&1' ) | crontab -
```

O repositório é privado. Se o `curl` não funcionar, copie o conteúdo do arquivo pelo GitHub e
crie `/root/syn/backup-bancos.sh` com `nano`.

Para ver como foram os backups: `tail -n 30 /var/log/syn-backup.log`.

## Cópia fora do servidor (recomendado)

Se a VPS inteira sumir, as cópias que ficam só nela somem junto. Por isso vale mandar uma cópia
para o **Cloudflare R2**, que é grátis até 10 GB.
1. Cloudflare → **R2** → criar o bucket `syn-backups` → criar uma **chave de API** com acesso só a
   esse bucket. Guarde-a no gerenciador de senhas; ela nunca vai para o projeto.
2. Na VPS: `curl https://rclone.org/install.sh | bash`, depois `rclone config`. Crie um destino com
   o nome **`r2`**, tipo S3 / Cloudflare, e cole a chave.
3. Pronto: no próximo backup, aparece "☁️ cópias enviadas".

## Restaurar

⚠️ Isso **substitui** os dados atuais. Antes, faça um backup do estado atual rodando o script.

1. Easypanel → desligue (Stop) o app que usa o banco, por exemplo `syn-central`.
2. No terminal da VPS, troque o nome do arquivo e rode:
   ```bash
   C=$(docker ps --format '{{.Names}}' | grep -E '_syn-central-db(\.|$)' | head -n1)
   zcat /root/backups-syn/syn-central-db_AAAA-MM-DD_HHMM.sql.gz | docker exec -i "$C" sh -c 'psql -U "${POSTGRES_USER:-postgres}" -d postgres'
   ```
3. Easypanel → ligue (Start) o app de novo e confira se os dados voltaram.

Se tiver dúvida, peça ajuda ao Claude antes de restaurar.
