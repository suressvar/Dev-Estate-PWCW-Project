#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ $# -ne 2 || "$1" != .env.vps-* ]]; then
  echo "Usage: bash deploy/backup.sh .env.vps-environment /private/path/estate.dump" >&2
  exit 2
fi
compose=(docker compose --env-file "$1")
target=$2
temporary=$(mktemp "${target}.XXXXXX")
trap 'rm -f -- "$temporary"' EXIT
"${compose[@]}" exec -T db pg_dump -U postgres -Fc --dbname=estate > "$temporary"
"${compose[@]}" exec -T db pg_restore --list < "$temporary" > /dev/null
ln -T -- "$temporary" "$target"
