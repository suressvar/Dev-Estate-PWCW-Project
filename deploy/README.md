# Hostinger VPS deployment

Use Docker Engine with Compose v2 on the VPS. Run the commands from the extracted project directory. Add DNS records for the staging and production names pointing to the VPS, allow HTTPS and HTTP in the VPS firewall, and restrict SSH to your administrative access. Neither PostgreSQL nor Next.js publishes a host port. Caddy is the public entry point.

## Package

Create the upload from the project root with this explicit file list. The repository tracks a legacy estate snapshot, so avoid cloning it to the VPS for this deployment.

```bash
tar -czf estate-vps.tar.gz Dockerfile .dockerignore compose.yaml deploy package.json package-lock.json next.config.ts tsconfig.json postcss.config.mjs src public prisma/estate-storage.sql scripts/migrate-estate-postgres.mjs
```

Transfer the archive over SSH. Keep private migration data separate from the archive and Docker image.

## Staging

Replace the example hostname and IP with your staging domain and public IP. Run the credential generator on the VPS with Node 24. The IP restriction stays enabled while you verify the hosted application.

```bash
node deploy/init-env.mjs staging staging.example.com 203.0.113.10
docker compose --env-file .env.vps-staging build
docker compose --env-file .env.vps-staging up -d --wait db
printf '{}\n' | docker compose --env-file .env.vps-staging run --rm -T app npm run db:migrate -- /dev/stdin
docker compose --env-file .env.vps-staging up -d app proxy
```

Run the following from the IP allowed in the staging configuration. If running from your workstation, transfer the staging login to its expected path `.auth/VPS-staging.txt` over SSH and keep it private. Choose a unique staging token and use it in both commands.

```bash
node deploy/staging-check.mjs write https://staging.example.com STAGE-first-check
# On the VPS
docker compose --env-file .env.vps-staging restart app
# From the allowed IP, once the app is responding
node deploy/staging-check.mjs verify https://staging.example.com STAGE-first-check
```

Check the monthly inventory report with a purchase of 5 units and an issue of 2. Confirm closing stock is 3 and becomes the following month's opening. Check the valuation and payroll totals using agreed sample data.

```bash
umask 077
mkdir -p "$HOME/estate-backups"
bash deploy/backup.sh .env.vps-staging "$HOME/estate-backups/staging.dump"
bash deploy/restore-check.sh .env.vps-staging "$HOME/estate-backups/staging.dump"
docker compose --env-file .env.vps-staging stop
```

The restore drill uses a new disposable database. Staging port bindings must be released before starting the production proxy on this VPS.

## Production

Generate independent credentials, then build and start PostgreSQL. Pause edits in the old app. Transfer the **final** approved snapshot privately, using a file readable only by the deployment operator. If the old app has received new PostgreSQL writes, export its current snapshot from PostgreSQL.

```bash
node deploy/init-env.mjs production estate.example.com 203.0.113.10
docker compose --env-file .env.vps-production build
docker compose --env-file .env.vps-production up -d --wait db
docker compose --env-file .env.vps-production run --rm -T app npm run db:migrate -- /dev/stdin < /private/path/final-estate.json
docker compose --env-file .env.vps-production up -d app proxy
```

Require the import confirmation, an HTTPS sign-in, and correct voucher, stock and payroll totals while production access is still restricted. Run and restore a production backup before go-live. Configure a daily scheduler to run the backup script under a dedicated operator from this directory, with a unique dated output path. Keep encrypted off-VPS copies with retention and monitor failed backups. The backup script refuses to overwrite an existing archive.

Share the production administrator login privately. Set `ESTATE_ALLOWED_IPS` to the client's approved space-separated IP addresses or CIDRs. Use `0.0.0.0/0 ::/0` only if public HTTPS access is intended. Apply the change with:

```bash
docker compose --env-file .env.vps-production up -d proxy
```

Keep the old app read-only and retain the pre-cutover backup. If issues appear after new writes have occurred, preserve the production database before switching back.
