#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# BACKUP DOS BANCOS DA SYN (03/12/2026)
# Copia os 3 bancos (painel, n8n e WhatsApp/Evolution) para /root/backups-syn,
# confere se cada cópia abre, apaga as de mais de 14 dias e, se o rclone estiver
# configurado com o destino "r2", manda uma cópia para fora do servidor.
#
# Roda sozinho todo dia às 03:00 (cron). Como ligar: infra/backup/LEIA-ME.md
# Não tem senha nenhuma aqui: usa o usuário que cada banco já tem dentro dele.
# ─────────────────────────────────────────────────────────────────────────────
set -uo pipefail

PASTA="${PASTA_BACKUP:-/root/backups-syn}"
DIAS="${DIAS_GUARDAR:-14}"
DESTINO_REMOTO="${DESTINO_REMOTO:-r2:syn-backups}"   # rclone (opcional)
# nome do serviço no Easypanel (o container tem esse pedaço no nome)
BANCOS=("syn-central-db" "n8n-db" "evolution-api-db")

DATA="$(date +%F_%H%M)"
mkdir -p "$PASTA"
falhas=0

for servico in "${BANCOS[@]}"; do
  container="$(docker ps --format '{{.Names}}' | grep -E "_${servico}(\.|$)" | head -n1)"
  if [ -z "$container" ]; then
    echo "[$(date +%T)] ⚠️  $servico: container não encontrado (o serviço está ligado no Easypanel?)"
    falhas=$((falhas + 1))
    continue
  fi
  arquivo="$PASTA/${servico}_${DATA}.sql.gz"
  # pg_dumpall copia tudo (bancos, usuários e permissões) com o usuário do próprio banco
  if docker exec "$container" sh -c 'pg_dumpall --clean --if-exists -U "${POSTGRES_USER:-postgres}"' | gzip -9 > "$arquivo.tmp" \
    && [ -s "$arquivo.tmp" ] && gzip -t "$arquivo.tmp" && zcat "$arquivo.tmp" | tail -n 5 | grep -q "PostgreSQL database cluster dump complete"; then
    mv "$arquivo.tmp" "$arquivo"
    echo "[$(date +%T)] ✅ $servico → $(basename "$arquivo") ($(du -h "$arquivo" | cut -f1))"
  else
    rm -f "$arquivo.tmp"
    echo "[$(date +%T)] ❌ $servico: a cópia falhou ou veio incompleta"
    falhas=$((falhas + 1))
  fi
done

# guarda só os últimos N dias no servidor
find "$PASTA" -name '*.sql.gz' -mtime +"$DIAS" -delete

# cópia fora do servidor (se o rclone estiver configurado com o destino)
if command -v rclone >/dev/null 2>&1 && rclone listremotes 2>/dev/null | grep -q "^${DESTINO_REMOTO%%:*}:"; then
  if rclone copy "$PASTA" "$DESTINO_REMOTO" --include "*_${DATA}.sql.gz" --quiet; then
    echo "[$(date +%T)] ☁️  cópias enviadas para $DESTINO_REMOTO"
    rclone delete "$DESTINO_REMOTO" --min-age "$((DIAS * 2))d" --quiet || true
  else
    echo "[$(date +%T)] ❌ não consegui enviar para $DESTINO_REMOTO"
    falhas=$((falhas + 1))
  fi
else
  echo "[$(date +%T)] ℹ️  sem cópia fora do servidor (rclone/R2 ainda não configurado)"
fi

echo "[$(date +%T)] fim: $falhas problema(s)"
exit "$falhas"
