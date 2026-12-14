#!/usr/bin/env bash
set -euo pipefail
if [[ $# -lt 2 || $# -gt 3 || ( "$1" != .env.vps-* && "$1" != .env.dokploy* ) || ! -f "$1" || ! -s "$2" ]]; then
  echo "Usage: bash deploy/restore-check.sh .env.vps-environment|/path/.env.dokploy /private/path/dev-estates.dump [compose-file]" >&2
  exit 2
fi
project=$(grep -E '^COMPOSE_PROJECT_NAME=' "$1" | tail -n 1 | cut -d= -f2- | tr -d '\r')
if [[ ! "$project" =~ ^(dev-estates|dev-farms)(-[a-z0-9-]+)?$ ]]; then
  echo "Refusing to run restore check for unexpected project '$project'. Expected dev-estates* or dev-farms*." >&2
  exit 2
fi
compose_file=${3:-}
if [[ -z "$compose_file" && "$1" == .env.dokploy* ]]; then
  compose_file="compose.dokploy.yaml"
fi
compose=(docker compose)
if [[ -n "$compose_file" ]]; then
  compose+=(-f "$compose_file")
fi
compose+=(--env-file "$1")
database="dev_estates_restore_$(date -u +%Y%m%d%H%M%S)_${BASHPID}"
"${compose[@]}" exec -T db createdb -U postgres "$database"
trap '"${compose[@]}" exec -T db dropdb -U postgres "$database"' EXIT
"${compose[@]}" exec -T db pg_restore -U postgres --exit-on-error --dbname="$database" < "$2"
state_info=$("${compose[@]}" exec -T db psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d "$database" -c "SELECT count(*) || ':' || COALESCE(MAX(revision), -1) FROM public.estate_state WHERE singleton AND revision >= 0 AND jsonb_typeof(payload) = 'object';")
[[ "$state_info" == 1:* ]]
revision=${state_info#1:}
[[ "$revision" -ge 0 ]]
history_count=$("${compose[@]}" exec -T db psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d "$database" -c "SELECT count(*) FROM public.estate_reset_history WHERE revision >= 0 AND jsonb_typeof(payload) = 'object';")
invalid_history=$("${compose[@]}" exec -T db psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d "$database" -c "SELECT count(*) FROM public.estate_reset_history WHERE revision < 0 OR jsonb_typeof(payload) <> 'object';")
[[ "$invalid_history" == "0" ]]
echo "Restored and verified Dev Estates snapshot in disposable database $database (revision=$revision, reset_history=$history_count)."
