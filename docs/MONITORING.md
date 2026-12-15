# Dev Estates — Monitoring & Alerting Guide

## 1. Uptime Monitoring (UptimeRobot)
- **Monitor Type:** HTTPS
- **URL:** `https://app2.yourdomain.com/health/ready`
- **Interval:** 5 minutes (or 1 minute on paid plans)
- **Expected Status:** `200 OK`
- **Keyword Check (optional):** `"status":"ready"`
- **Liveness Endpoint:** `https://app2.yourdomain.com/health/live` (returns `200` if Next.js is serving, even if PostgreSQL is down; use `/health/ready` for external uptime alerts).

### What `/health/ready` Alerts Mean
| HTTP Status | `reason` Field | Meaning & Action |
|---|---|---|
| `200` | *(none)* | App and PostgreSQL are healthy and initialized. |
| `503` | `database_unreachable` | `app` cannot connect to `db`. Check `db` container status, `DATABASE_URL`, and `ESTATE_DB_PASSWORD`. |
| `503` | `schema_missing` | `public.estate_state` or `public.estate_reset_history` is missing. Run `npm run db:migrate -- --empty`. |
| `503` | `uninitialized` | Tables exist but singleton row is missing. Run `npm run db:migrate -- --empty`. |
| `502` / `504` | *(Traefik)* | `app` container is down, restarting, or overloaded. Check Dokploy container logs and memory limits. |

## 2. Automated Backup Dead-Man's Switch (Healthchecks.io)
- Create a check in [Healthchecks.io](https://healthchecks.io) with a **24-hour** period and **2-hour** grace time.
- Set `HEALTHCHECKS_PING_URL=https://hc-ping.com/<your-uuid>` in your backup cron environment.
- `scripts/backup-db.sh` pings:
  - `/start` when the dump begins
  - `/fail` immediately if `pg_dump`, `pg_restore --list`, or `rclone` fails
  - Base URL only after the read-back integrity check passes
- **Alert meaning:** If Healthchecks.io alerts, either the cron did not run, disk space filled up, PostgreSQL was unreachable, or offsite `rclone` upload failed.

## 3. Error Tracking (Optional Sentry)
- If you enable Sentry later, inject `SENTRY_DSN` via Dokploy environment variables and ensure `beforeSend` scrubs `Cookie`, `Authorization`, and `password` fields.

## 4. Shared VPS Resource Watch
- `docker-compose.dokploy.yml` caps `db` at `512m` RAM / `1.0` CPU and `app` at `768m` RAM / `1.0` CPU, with `10m x 3` log rotation, preventing Dev Estates from starving the co-hosted ICC Manager App.
- Check live usage anytime on the VPS: `docker stats --no-stream`.
