#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ $# -ne 2 || "$1" != .env.vps-* || ! -f "$1" ]]; then
  echo "Usage: bash deploy/backup.sh .env.vps-environment /private/path/dev-farms.dump" >&2
  exit 2
fi
project=$(grep -E '^COMPOSE_PROJECT_NAME=' "$1" | tail -n 1 | cut -d= -f2- | tr -d '\r')
if [[ ! "$project" =~ ^dev-farms(-[a-z0-9-]+)?$ ]]; then
  echo "Refusing to back up unexpected project '$project'. Expected dev-farms, dev-farms-staging, or dev-farms-*." >&2
  exit 2
fi
compose=(docker compose --env-file "$1")
target=$2
temporary=$(mktemp "${target}.XXXXXX")
trap 'rm -f -- "$temporary"' EXIT
"${compose[@]}" exec -T db pg_dump -U postgres -Fc --dbname=estate > "$temporary"
"${compose[@]}" exec -T db pg_restore --list < "$temporary" > /dev/null
ln -T -- "$temporary" "$target"
