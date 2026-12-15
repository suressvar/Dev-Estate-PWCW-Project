#!/usr/bin/env bash
set -euo pipefail

# Restore the newest Dev Estates backup into a disposable PostgreSQL database and print key table/collection counts.

ENV_FILE=${1:-.env.dokploy}
BACKUP_ROOT=${BACKUP_DIR:-"$HOME/dev-estates-backups"}
COMPOSE_FILE=${COMPOSE_FILE:-"docker-compose.dokploy.yml"}

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Usage: bash scripts/restore-drill.sh /private/path/.env.dokploy [archive.dump]" >&2
  exit 2
fi

project=$(grep -E '^COMPOSE_PROJECT_NAME=' "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r')
if [[ ! "$project" =~ ^(dev-estates|dev-farms)(-[a-z0-9-]+)?$ ]]; then
  echo "Refusing restore drill for unexpected project '$project'. Expected dev-estates* or dev-farms*." >&2
  exit 2
fi

archive=${2:-}
temp_remote_dir=""
cleanup_all() {
  "${compose[@]}" exec -T db dropdb -U postgres --if-exists "$database" 2>/dev/null || true
  if [[ -n "$temp_remote_dir" && -d "$temp_remote_dir" ]]; then
    rm -rf -- "$temp_remote_dir"
  fi
}

if [[ "$archive" == "--from-remote" ]]; then
  if [[ -z "${RCLONE_REMOTE:-}" ]]; then
    echo "Set RCLONE_REMOTE when using --from-remote." >&2
    exit 2
  fi
  temp_remote_dir=$(mktemp -d)
  rclone_args=(copy "$RCLONE_REMOTE/daily" "$temp_remote_dir")
  if [[ -n "${RCLONE_CONFIG:-}" ]]; then
    rclone_args+=(--config "$RCLONE_CONFIG")
  fi
  rclone "${rclone_args[@]}"
  archive=$(ls -1t "$temp_remote_dir"/dev-estates-*.dump 2>/dev/null | head -n 1 || true)
fi

if [[ -z "$archive" ]]; then
  archive=$(ls -1t "$BACKUP_ROOT"/daily/dev-estates-*.dump "$BACKUP_ROOT"/weekly/dev-estates-weekly-*.dump 2>/dev/null | head -n 1 || true)
fi
if [[ -z "$archive" || ! -s "$archive" ]]; then
  echo "No non-empty Dev Estates dump archive found." >&2
  exit 2
fi

compose=(docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE")
database="dev_estates_drill_$(date -u +%Y%m%d%H%M%S)_${BASHPID}"

"${compose[@]}" exec -T db createdb -U postgres "$database"
trap cleanup_all EXIT

"${compose[@]}" exec -T db pg_restore -U postgres --exit-on-error --dbname="$database" < "$archive"

"${compose[@]}" exec -T db psql -X -v ON_ERROR_STOP=1 -U postgres -d "$database" -c "
SELECT
  revision,
  jsonb_array_length(COALESCE(payload->'plots', '[]'::jsonb)) AS plots,
  jsonb_array_length(COALESCE(payload->'crops', '[]'::jsonb)) AS crops,
  jsonb_array_length(COALESCE(payload->'employees', '[]'::jsonb)) AS employees,
  jsonb_array_length(COALESCE(payload->'workers', '[]'::jsonb)) AS workers,
  jsonb_array_length(COALESCE(payload->'generalPurchaseLogs', '[]'::jsonb)) AS purchases,
  jsonb_array_length(COALESCE(payload->'salesLogs', '[]'::jsonb)) AS sales,
  jsonb_array_length(COALESCE(payload->'expenses', '[]'::jsonb)) AS expenses,
  jsonb_array_length(COALESCE(payload->'godownItems', '[]'::jsonb)) AS godown_items,
  jsonb_array_length(COALESCE(payload->'userAccounts', '[]'::jsonb)) AS users,
  (SELECT count(*) FROM public.estate_reset_history) AS reset_history
FROM public.estate_state
WHERE singleton;
"

echo "Restore drill succeeded from $archive in disposable database $database."
