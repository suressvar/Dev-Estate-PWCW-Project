# Dev Farms VPS Deployment Runbook

Use Docker Engine with Compose v2 on the VPS. Run the commands from the extracted Dev Farms project directory. Add DNS records for your staging and production hostnames (for example `staging.devfarms.example` and `app.devfarms.example`), allow HTTPS (`443`) and HTTP (`80`) in the VPS firewall, and restrict SSH to administrative access. Neither PostgreSQL nor Next.js publishes a public host port.

- **Production Compose project:** `dev-farms`
- **Staging Compose project:** `dev-farms-staging`
- **Database service & schema:** `db` (internal only), database `estate`, role `estate_app`

## 1. Package (Exclude Legacy Data & Secrets)

Create the upload archive from the project root using this explicit file list. Never include `data/estate-storage.json`, `.env*`, `.auth/`, or local database directories in the archive or Docker image.

```bash
tar -czf dev-farms-vps.tar.gz \
  Dockerfile .dockerignore compose.yaml compose.shared-proxy.yaml compose.local.yaml \
  deploy package.json package-lock.json next.config.ts tsconfig.json postcss.config.mjs \
  src public prisma/estate-storage.sql scripts/migrate-estate-postgres.mjs
```

Transfer `dev-farms-vps.tar.gz` over SSH and extract it into a dedicated directory for Dev Farms (separate from any other application).

## 2. Environment & Credential Generation

Generate independent PostgreSQL credentials, an initial administrator password and scrypt hash, and a strong session secret per environment. See [deploy/.env.example](.env.example) for a safe placeholder template.

```bash
# Staging
node deploy/init-env.mjs staging staging.devfarms.example 203.0.113.10

# Production
node deploy/init-env.mjs production app.devfarms.example 203.0.113.10
```

- Private environment files are written to `.env.vps-staging` and `.env.vps-production` (`0600`).
- Initial admin credentials are written to `.auth/VPS-staging.txt` and `.auth/VPS-production.txt` (`0600`).
- Keep `.env.vps-*` and `.auth/` private and out of Git.
- Optional legal/invoice brand details (`NEXT_PUBLIC_BRAND_LEGAL_NAME`, `NEXT_PUBLIC_BRAND_ADDRESS`, `NEXT_PUBLIC_BRAND_PHONE`, `NEXT_PUBLIC_BRAND_TAX_ID`) can be added to `.env.vps-*` before `docker compose build`.

## 3. Staging Deployment & Verification

### 3a. Initialize a Clean Dev Farms Database

Start PostgreSQL first, then explicitly import `{}` so the fresh instance has zero legacy plots, people, users, suppliers, vouchers, stock movements, wage entries, or reset snapshots:

```bash
docker compose --env-file .env.vps-staging build
docker compose --env-file .env.vps-staging up -d --wait db
docker compose --env-file .env.vps-staging run --rm -T app npm run db:migrate -- --empty
```

Repeating the same import is idempotent; attempting to import a different snapshot into an already initialized database is rejected.

### 3b. Start App & Proxy (Choose One Proxy Mode)

#### Mode A: Standalone Caddy (Dev Farms owns ports 80 and 443)

```bash
docker compose --env-file .env.vps-staging up -d app proxy
```

#### Mode B: Same-VPS Existing HTTPS Proxy (ports 80/443 owned by existing proxy)

1. Set `DEV_FARMS_PROXY_NETWORK=<existing_proxy_docker_network>` in `.env.vps-staging`.
2. Start only `app` (and `db`), attaching `app` to the external proxy network with alias `dev-farms-staging-app` while keeping `db` on the project-private network:

```bash
docker compose -f compose.yaml -f compose.shared-proxy.yaml --env-file .env.vps-staging up -d app
```

3. Add the site block from [deploy/Caddyfile.shared-proxy](Caddyfile.shared-proxy) to your existing Caddyfile (pointing `reverse_proxy dev-farms-staging-app:3000`, or `127.0.0.1:3108` if using `compose.local.yaml` with a host-level Caddy). Validate before reloading:

```bash
caddy validate --config /etc/caddy/Caddyfile
caddy reload --config /etc/caddy/Caddyfile
```

#### Local Loopback Testing (No Public Ports)

For local Docker testing on an available loopback port (`3108`), set `ESTATE_PUBLIC_ORIGIN=http://127.0.0.1:3108` in your scratch env file and start:

```bash
docker compose -f compose.yaml -f compose.local.yaml --env-file .env.vps-local up -d app
```

### 3c. Run HTTPS & Restart Smoke Check

Run from an IP listed in `ESTATE_ALLOWED_IPS`, with `.auth/VPS-staging.txt` present:

```bash
node deploy/staging-check.mjs write https://staging.devfarms.example STAGE-first-check
# On the VPS:
docker compose --env-file .env.vps-staging restart app
# From the allowed IP:
node deploy/staging-check.mjs verify https://staging.devfarms.example STAGE-first-check
```

## 4. Backup, Restore Drill & Stopping Services

Keep backups in separate environment-specific directories. Both `backup.sh` and `restore-check.sh` validate that `COMPOSE_PROJECT_NAME` is a `dev-farms*` project before running.

```bash
umask 077
mkdir -p "$HOME/dev-farms-backups/staging"
bash deploy/backup.sh .env.vps-staging "$HOME/dev-farms-backups/staging/staging-$(date -u +%Y%m%d%H%M%S).dump"
bash deploy/restore-check.sh .env.vps-staging "$HOME/dev-farms-backups/staging/staging-*.dump"
```

`restore-check.sh` restores the dump into a new disposable database, verifies `public.estate_state` (singleton row, `revision >= 0`, valid JSONB) and `public.estate_reset_history`, and drops the disposable database on exit.

To stop **only** the Dev Farms staging services while retaining their PostgreSQL and Caddy volumes (and releasing standalone ports 80/443 before starting production):

```bash
docker compose --env-file .env.vps-staging stop
```

## 5. Production Cutover

Generate independent production credentials, build, start `db`, and initialize with `--empty` (or an explicit approved Dev Farms master-data JSON file):

```bash
docker compose --env-file .env.vps-production build
docker compose --env-file .env.vps-production up -d --wait db
# Clean start:
docker compose --env-file .env.vps-production run --rm -T app npm run db:migrate -- --empty
# Or explicit approved Dev Farms master-data import:
# docker compose --env-file .env.vps-production run --rm -T app npm run db:migrate -- /dev/stdin < /private/path/approved-dev-farms.json
```

Start production in Standalone mode (`up -d app proxy`) or Same-VPS mode (`-f compose.yaml -f compose.shared-proxy.yaml up -d app` with `dev-farms-app:3000` in the shared Caddyfile after `caddy validate`).

Verify sign-in, vouchers, stock, and payroll while `ESTATE_ALLOWED_IPS` is restricted. Run a production backup and restore drill before opening access:

```bash
umask 077
mkdir -p "$HOME/dev-farms-backups/production"
bash deploy/backup.sh .env.vps-production "$HOME/dev-farms-backups/production/pre-golive.dump"
bash deploy/restore-check.sh .env.vps-production "$HOME/dev-farms-backups/production/pre-golive.dump"
```

To update `ESTATE_ALLOWED_IPS` (use `0.0.0.0/0 ::/0` only when public HTTPS access is intended), edit `.env.vps-production` and reload the proxy:

```bash
# Standalone mode:
docker compose --env-file .env.vps-production up -d proxy
# Same-VPS mode: update the shared Caddyfile, then:
caddy validate --config /etc/caddy/Caddyfile && caddy reload --config /etc/caddy/Caddyfile
```

## 6. Safe Rollback (Preserving New Dev Farms Records)

If an issue is found after production writes have occurred:

1. Back up the current Dev Farms production database **before** stopping or switching back:
   ```bash
   bash deploy/backup.sh .env.vps-production "$HOME/dev-farms-backups/production/rollback-$(date -u +%Y%m%d%H%M%S).dump"
   ```
2. Stop only the Dev Farms app/proxy containers while retaining the `dev-farms_postgres` volume (`docker compose --env-file .env.vps-production stop` — never pass `-v`).
3. Keep the backup and volume intact until records are reconciled or re-deployed.

## 7. Dokploy Deployment (Hostinger VPS)

When deploying with **Dokploy** (where Dokploy's Traefik already owns ports `80` and `443`), use [compose.dokploy.yaml](../compose.dokploy.yaml) instead of `compose.yaml`. It omits the Caddy `proxy` service, keeps `db` private on `default`, and attaches `app` to `dokploy-network`.

1. **Create a Compose service in Dokploy** pointing to your GitHub repository and branch, and set **Compose Path** to `compose.dokploy.yaml`.
2. **Generate secrets locally** (never reuse another app's secrets):
   ```bash
   node deploy/init-env.mjs production app.devfarms.example 203.0.113.10
   ```
   Copy `POSTGRES_PASSWORD`, `ESTATE_DB_PASSWORD`, `ESTATE_ADMIN_USERNAME`, `ESTATE_ADMIN_PASSWORD_HASH`, `ESTATE_SESSION_SECRET`, and `ESTATE_PUBLIC_ORIGIN=https://app.devfarms.example` (plus optional `NEXT_PUBLIC_BRAND_*` vars) into Dokploy's **Environment** tab, then remove the local `.env.vps-production` and `.auth/VPS-production.txt` files once saved in Dokploy.
3. **Configure the Domain in Dokploy:** Point your domain to service `app`, container port `3000`, with HTTPS (Let's Encrypt) enabled.
4. **Deploy**, then open the `app` container **Terminal** in Dokploy once to initialize the clean database:
   ```bash
   npm run db:migrate -- --empty
   ```
5. **Backups:** Configure Dokploy's scheduled PostgreSQL backup (or `pg_dump -U postgres -Fc --dbname=estate`) against the `db` service.

