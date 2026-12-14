#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ $# -lt 2 || $# -gt 3 || ( "$1" != .env.vps-* && "$1" != .env.dokploy* ) || ! -f "$1" ]]; then
  echo "Usage: bash deploy/backup.sh .env.vps-environment|/path/.env.dokploy /private/path/dev-estates.dump [compose-file]" >&2
  exit 2
fi
project=$(grep -E '^COMPOSE_PROJECT_NAME=' "$1" | tail -n 1 | cut -d= -f2- | tr -d '\r')
if [[ ! "$project" =~ ^(dev-estates|dev-farms)(-[a-z0-9-]+)?$ ]]; then
  echo "Refusing to back up unexpected project '$project'. Expected dev-estates* or dev-farms*." >&2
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
target=$2
temporary=$(mktemp "${target}.XXXXXX")
trap 'rm -f -- "$temporary"' EXIT
"${compose[@]}" exec -T db pg_dump -U postgres -Fc --dbname=estate > "$temporary"
"${compose[@]}" exec -T db pg_restore --list < "$temporary" > /dev/null
ln -T -- "$temporary" "$target"
