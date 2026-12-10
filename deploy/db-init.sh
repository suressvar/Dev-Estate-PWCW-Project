#!/usr/bin/env bash
psql -X --set=ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set=app_password="$ESTATE_DB_PASSWORD" <<'SQL'
CREATE ROLE estate_app LOGIN PASSWORD :'app_password';
REVOKE CONNECT, TEMPORARY ON DATABASE estate FROM PUBLIC;
GRANT CONNECT ON DATABASE estate TO estate_app;
GRANT USAGE, CREATE ON SCHEMA public TO estate_app;
SQL
