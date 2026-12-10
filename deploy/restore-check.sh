#!/usr/bin/env bash
set -euo pipefail
if [[ $# -ne 2 || "$1" != .env.vps-* || ! -s "$2" ]]; then
  echo "Usage: bash deploy/restore-check.sh .env.vps-environment /private/path/estate.dump" >&2
  exit 2
fi
compose=(docker compose --env-file "$1")
database="estate_restore_$(date -u +%Y%m%d%H%M%S)_${BASHPID}"
"${compose[@]}" exec -T db createdb -U postgres "$database"
trap '"${compose[@]}" exec -T db dropdb -U postgres "$database"' EXIT
"${compose[@]}" exec -T db pg_restore -U postgres --exit-on-error --dbname="$database" < "$2"
count=$("${compose[@]}" exec -T db psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d "$database" -c "SELECT count(*) FROM public.estate_state WHERE singleton AND jsonb_typeof(payload) = 'object';")
[[ "$count" == 1 ]]
echo "Restored and verified the estate snapshot in a disposable database."
