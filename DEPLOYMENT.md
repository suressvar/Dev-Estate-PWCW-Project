# Dev Estates — Hostinger VPS & Dokploy Deployment Guide

This guide covers deploying **Dev Estates** (Plot-Wise and Crop-Wise Estate Management System) on a **Hostinger VPS** using **Dokploy**, **Docker Compose**, **PostgreSQL 17**, and **Traefik** with HTTPS—completely isolated from any existing Ranga Estates deployment on the same VPS.

---

## 1. Hostinger VPS Prerequisites

- Ubuntu/Debian Hostinger VPS with **Docker Engine**, **Docker Compose v2**, and **Dokploy** installed.
- At least **2 GB RAM** (or 2 GB swap enabled) for building the Next.js production image.
- Firewall ports `80` (HTTP) and `443` (HTTPS) open to Traefik; SSH restricted to administrative access.
- PostgreSQL (`5432`) **must never** be published on a public host port.
- Independent DNS `A` record pointing your Dev Estates domain (e.g. `app.devestates.example`) to the VPS IP.

---

## 2. Coexistence & Isolation Guarantees (Ranga Estates vs. Dev Estates)

Dev Estates and Ranga Estates never share:
- **Compose project / stack:** `dev-estates` (or `dev-estates-staging`) with project-scoped volumes (`postgres`).
- **PostgreSQL server & credentials:** Dedicated `db` container (`postgres:17-bookworm`) on a private `default` Docker network, with unique `POSTGRES_PASSWORD` and `ESTATE_DB_PASSWORD`.
- **Session signing & admin credentials:** Unique `ESTATE_SESSION_SECRET` and `ESTATE_ADMIN_PASSWORD_HASH` (scrypt) so session cookies from one app are rejected by the other.
- **Domains, TLS certificates, and backups:** Independent custom domain routed by Traefik, and separate backup destinations.

---

## 3. Generate Unique Credentials Locally

Never copy `.env*` or `.auth/` from Ranga Estates. Generate fresh secrets on your workstation:

```bash
node deploy/init-env.mjs production app.devestates.example 203.0.113.10
```

Copy the generated values from `.env.vps-production` and `.auth/VPS-production.txt` into your password manager and Dokploy's **Environment** tab, then delete the temporary local `.env.vps-production` and `.auth/` directory. See [.env.example](.env.example) for a safe placeholder template.

---

## 4. Dokploy Project & Compose Setup

1. In Dokploy, create a new **Project** (e.g., `dev-estates`).
2. Add a **Compose** service connected to your private GitHub repository and branch.
3. Set **Compose Path** to `compose.dokploy.yaml`.
4. Ensure the external `dokploy-network` exists on the VPS (created automatically by Dokploy).
5. In the **Environment** tab, configure:
   ```dotenv
   COMPOSE_PROJECT_NAME=dev-estates
   ESTATE_DOMAIN=app.devestates.example
   ESTATE_PUBLIC_ORIGIN=https://app.devestates.example
   POSTGRES_PASSWORD=<generated-64-char-hex>
   ESTATE_DB_PASSWORD=<generated-64-char-hex>
   ESTATE_ADMIN_USERNAME=Admin
   ESTATE_ADMIN_PASSWORD_HASH=<generated-salt:scrypt-hash>
   ESTATE_SESSION_SECRET=<generated-64-char-hex>
   # Optional invoice / legal branding overrides (applied at image build time):
   NEXT_PUBLIC_BRAND_LEGAL_NAME=Dev Estates
   NEXT_PUBLIC_BRAND_ADDRESS=Plot-Wise & Crop-Wise Estate Management
   NEXT_PUBLIC_BRAND_PHONE=
   NEXT_PUBLIC_BRAND_TAX_ID=
   ```
6. In the **Domains** tab, add your custom domain (`app.devestates.example`), select service `app`, container port `3000`, and enable **HTTPS (Let's Encrypt)**.

---

## 5. First-Time Database Initialization & Health Verification

1. Click **Deploy** in Dokploy. `db` will start and become healthy, and `app` will start.
2. Open the `app` container **Terminal** in Dokploy (once) and run:
   ```bash
   npm run db:migrate -- --empty
   ```
   - This creates `public.estate_state` and `public.estate_reset_history` and initializes an empty `{}` Dev Estates database (zero legacy records).
   - Repeating `npm run db:migrate -- --empty` on an empty database is safe and idempotent.
   - Once real Dev Estates records exist, `db:migrate` rejects conflicting imports and **never** overwrites or resets existing data on redeploy.
3. Verify health endpoints:
   - Liveness: `GET https://app.devestates.example/api/health?mode=live` -> `200 {"status":"ok","mode":"live",...}`
   - Readiness: `GET https://app.devestates.example/api/health` -> `200 {"status":"ready","database":"ok","initialized":true,...}`
4. Sign in at `https://app.devestates.example/login` using `Admin` and your generated initial password.

---

## 6. Backups, Restore Verification & Retention

- Configure Dokploy's scheduled PostgreSQL backups for the `db` service (`estate` database), **or** run [deploy/backup.sh](deploy/backup.sh) via cron on the VPS into a private `077` directory (e.g., `/root/dev-estates-backups/`):
  ```bash
  umask 077
  mkdir -p "$HOME/dev-estates-backups/production"
  bash deploy/backup.sh /private/path/.env.dokploy-production "$HOME/dev-estates-backups/production/dev-estates-$(date -u +%Y%m%d%H%M%S).dump" compose.dokploy.yaml
  ```
- Verify backup integrity against a disposable database (never against production):
  ```bash
  bash deploy/restore-check.sh /private/path/.env.dokploy-production "$HOME/dev-estates-backups/production/dev-estates-LATEST.dump" compose.dokploy.yaml
  ```
- Retain encrypted off-VPS copies (e.g., daily for 14 days, weekly for 8 weeks).

---

## 7. Updates, Troubleshooting & Rollback

- **Updates:** Push tested changes to GitHub and click **Redeploy** in Dokploy. The `postgres` volume is persistent; existing Dev Estates records are preserved across rebuilds.
- **Health returns `503 uninitialized`:** Run `npm run db:migrate -- --empty` in the `app` container terminal.
- **Health returns `503 database_unreachable`:** Check `db` container logs and verify `ESTATE_DB_PASSWORD` matches `db-init.sh` role creation.
- **Rollback:**
  1. Take a pre-rollback backup of `db` (`deploy/backup.sh` or `pg_dump -U postgres -Fc --dbname=estate`).
  2. Never run `docker compose down -v` (which deletes volumes).
  3. Redeploy the previous Git commit in Dokploy; if schema/data rollback is needed, restore the pre-rollback dump into a verified database.

## 8. In-App JSON Backup & Disaster Recovery

Dev Estates includes an administrator-only **JSON Data Backup & Restoration** module under **System Settings** (`/settings`):

- **Format (`formatVersion: "1.0.0"`, `schemaVersion: 1`):** UTF-8 JSON containing `applicationId` (`"dev-estates"`), `estateId`, `backupId`, `createdAt`, `recordCounts`, SHA-256 `checksum`, and all business collections (`data`). Passwords (`userAccounts`), tokens, and server secrets are excluded.
- **Filenames:** `dev-estates-backup-YYYY-MM-DD-HHMMSS.json`.
- **Restoration Modes:**
  1. **Merge Data (`MERGE`):** Inserts missing records without overwriting existing records.
  2. **Update & Merge (`UPDATE_MERGE`):** Updates matching IDs and inserts missing records while preserving unrelated records.
  3. **Full Restore (`FULL_RESTORE`):** Replaces business records after Administrator password re-authentication and explicit confirmation, while preserving `userAccounts` and saving an automatic pre-restoration recovery snapshot in `public.estate_reset_history`.
- **Disaster Recovery on a Fresh Redeploy:** Deploy Dev Estates with a fresh empty PostgreSQL database (`--if-uninitialized`), sign in as `Admin`, open **Settings -> JSON Data Backup & Restoration**, upload your verified JSON backup, inspect the validation preview, and run **Full Restore**. *(Infrastructure-level `pg_dump` backups remain the primary full-database DR mechanism.)*

