#!/usr/bin/env bash
set -euo pipefail
umask 077

# Automated daily PostgreSQL backup for Dev Estates with 7-daily / 4-weekly retention,
# read-back integrity verification, optional rclone crypt offsite upload, and Healthchecks.io ping.
# Note: Dev Estates stores all operational data in PostgreSQL (no uploaded files on disk).

ENV_FILE=${1:-.env.dokploy}
BACKUP_ROOT=${BACKUP_DIR:-"$HOME/dev-estates-backups"}
COMPOSE_FILE=${COMPOSE_FILE:-"docker-compose.dokploy.yml"}
DAILY_DIR="$BACKUP_ROOT/daily"
WEEKLY_DIR="$BACKUP_ROOT/weekly"
DAILY_RETENTION=${DAILY_RETENTION:-7}
WEEKLY_RETENTION=${WEEKLY_RETENTION:-4}
PING_URL=${HEALTHCHECKS_PING_URL:-}
RCLONE_REMOTE=${RCLONE_REMOTE:-}
RCLONE_CONFIG=${RCLONE_CONFIG:-}

ping_hc() {
  local suffix=$1
  if [[ -n "$PING_URL" ]]; then
    curl -fsS -m 10 --retry 3 "${PING_URL}${suffix}" > /dev/null || true
  fi
}

on_error() {
  ping_hc "/fail"
}
trap on_error EXIT

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Environment file not found: $ENV_FILE" >&2
  exit 2
fi

project=$(grep -E '^COMPOSE_PROJECT_NAME=' "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r')
if [[ ! "$project" =~ ^(dev-estates|dev-farms)(-[a-z0-9-]+)?$ ]]; then
  echo "Refusing to back up unexpected project '$project'. Expected dev-estates* or dev-farms*." >&2
  exit 2
fi

ping_hc "/start"
mkdir -p "$DAILY_DIR" "$WEEKLY_DIR"
chmod 700 "$BACKUP_ROOT" "$DAILY_DIR" "$WEEKLY_DIR"

stamp=$(date -u +%Y%m%d-%H%M%S)
target="$DAILY_DIR/dev-estates-${stamp}.dump"
temporary=$(mktemp "${target}.XXXXXX")
trap 'rm -f -- "$temporary"; on_error' EXIT

compose=(docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE")
io_prefix=()
if command -v ionice >/dev/null 2>&1; then
  io_prefix+=(ionice -c 2 -n 7)
fi
if command -v nice >/dev/null 2>&1; then
  io_prefix+=(nice -n 10)
fi
"${io_prefix[@]}" "${compose[@]}" exec -T db pg_dump -U postgres -Fc --dbname=estate > "$temporary"

# Read-back integrity check before promoting archive
"${compose[@]}" exec -T db pg_restore --list < "$temporary" > /dev/null
mv -f -- "$temporary" "$target"
chmod 600 "$target"

# Promote Sunday backups (or first weekly) to weekly retention
if [[ "$(date -u +%u)" == "7" ]] || [[ -z "$(ls -A "$WEEKLY_DIR" 2>/dev/null)" ]]; then
  cp -p -- "$target" "$WEEKLY_DIR/dev-estates-weekly-${stamp}.dump"
fi

# Apply retention (7 daily, 4 weekly)
ls -1t "$DAILY_DIR"/dev-estates-*.dump 2>/dev/null | tail -n +$((DAILY_RETENTION + 1)) | xargs -r rm -f --
ls -1t "$WEEKLY_DIR"/dev-estates-weekly-*.dump 2>/dev/null | tail -n +$((WEEKLY_RETENTION + 1)) | xargs -r rm -f --

# Optional encrypted offsite upload via rclone crypt
if [[ -n "$RCLONE_REMOTE" ]]; then
  rclone_args=(copy "$BACKUP_ROOT" "$RCLONE_REMOTE")
  if [[ -n "$RCLONE_CONFIG" ]]; then
    rclone_args+=(--config "$RCLONE_CONFIG")
  fi
  rclone "${rclone_args[@]}"
fi

trap - EXIT
ping_hc ""
echo "Backup verified and stored at $target"
