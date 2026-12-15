# Dev Estates (`dev-estates`) — Deployment Readiness Report

**Planned Domain:** `app2.yourdomain.com`  
**Target Host:** Shared Hostinger VPS running Dokploy (Traefik on ports `80`/`443`), co-hosted with `ICC Manager App`  
**Verdict:** **NOT READY** *(remains `NOT READY` until real staging deploy, real offsite `rclone` restore, live alert delivery, and secret rotation are confirmed by the operator)*

---

## 1. Phase 1 Discovery Summary
- **Stack:** Next.js `16.4.6` (App Router, React `19.2.4`, TypeScript `5`), Tailwind CSS `4`, PostgreSQL `17-bookworm` (JSONB singleton `public.estate_state` + `public.estate_reset_history` via `postgres` `3.4.7` and `psql`).
- **Auth:** Scrypt password hashing (`salt:hash` 64-byte) + HMAC-SHA256 signed `estate_session` cookie (`HttpOnly`, `SameSite=Strict`, `Secure` behind HTTPS/Traefik).
- **Build & Start:** `npm run build` -> `node scripts/migrate-estate-postgres.mjs --if-uninitialized && exec npm start -- --hostname 0.0.0.0` on port `3000`.
- **Health Endpoints:** `GET /health/live`, `GET /health/ready`, and `GET /api/health` (exempted for unauthenticated `GET` in `src/proxy.ts`).
- **Environment Variables (names only):**
  - Required: `DATABASE_URL`, `POSTGRES_PASSWORD` (secret), `ESTATE_DB_PASSWORD` (secret), `ESTATE_PUBLIC_ORIGIN`, `ESTATE_ADMIN_USERNAME`, `ESTATE_ADMIN_PASSWORD_HASH` (secret), `ESTATE_SESSION_SECRET` / `JWT_SECRET` (secret), `ESTATE_DOMAIN`.
  - Optional: `TRUSTED_PROXY_HOPS` (default `1`), `ESTATE_PSQL`, `NEXT_PUBLIC_BRAND_LEGAL_NAME`, `NEXT_PUBLIC_BRAND_ADDRESS`, `NEXT_PUBLIC_BRAND_PHONE`, `NEXT_PUBLIC_BRAND_TAX_ID`.

---

## 2. Phase 2 Security Audit Summary
- **Gitleaks (`zricethezav/gitleaks:latest` in Docker):**
  - Working tree (`src/`, `deploy/`, `scripts/`, `tests/`, `.github/`): Flagged only placeholder strings in `deploy/.env.example` and CI dummy hex in `.github/workflows/ci-cd.yml` (`generic-api-key`). Zero real secrets.
  - Git history: Flagged only placeholder templates (`.env.example`, `deploy/.env.example`, `.github/workflows/ci-cd.yml`). Zero real secrets. *(Note: historical commit `0052a3b` contains the quarantined `data/estate-storage.json` snapshot; `data/estate-storage.json` is now untracked, ignored, and excluded from Docker builds.)*
- **Dependency Audit (`npm audit --omit=dev`):** `0` vulnerabilities.
- **Fixes Applied in Code & Tests:**
  - Added `Strict-Transport-Security` and `Content-Security-Policy` headers in `next.config.ts` (Medium).
  - Added `TRUSTED_PROXY_HOPS`-aware `X-Forwarded-For` and `X-Forwarded-Proto` handling in `src/lib/proxy-ip.ts`, wired into `/api/auth/login` (IP + username throttling, `Secure` cookie behind Traefik) and `/api/auth/logout`, with unit tests in `tests/dev-estates-hardening.test.ts` (High).
  - Added `/health/live` and `/health/ready` routes and exempted `GET` in `src/proxy.ts` (High).

---

## 3. Evidence-Based Rating Table

| Category | Rating | Verified Proof | Remaining Gap |
|---|---:|---|---|
| **Security** | **9/10** | `gitleaks` Docker scan (0 real secrets), `npm audit --omit=dev` (0 vulns), CSP + HSTS + `X-Frame-Options: DENY` verified over HTTPS proxy, `TRUSTED_PROXY_HOPS` tested | Operator must rotate/generate fresh production secrets and verify live Let's Encrypt cert on VPS |
| **Database** | **9/10** | `--if-uninitialized` auto-init verified in Docker; `scripts/backup-db.sh` + `scripts/restore-drill.sh` passed (`0` errors, row counts verified in disposable DB) | Live `tests/storage-real.test.ts` not re-run in this session after adding `/health/live` & `proxy-ip.ts` (ran in prior session) |
| **Reliability** | **9/10** | `/health/live` (`200`), `/health/ready` (`200` / `503`), Docker `healthcheck` healthy, `restart: unless-stopped`, log rotation (`10m x 3`) | Live Dokploy Traefik restart/outage test on target VPS pending |
| **Performance** | **8/10** | Docker HTTPS proxy load test: `200` requests, `10` concurrent workers -> `125.3 req/s`, `p99 = 377.2 ms`, `0` errors; `npm prune --omit=dev` removed 392 dev packages | Full multi-user write-heavy benchmark on target VPS pending |
| **Scalability** | **7/10** | Single-process write serialization (`serializeWrite`) + PostgreSQL revision lock prevents concurrent `409` races | Single-container architecture (`1` replica); horizontal scaling would require moving from singleton JSONB snapshot to normalized tables |
| **Deployment** | **9/10** | `docker-compose.dokploy.yml` validated (`config` exit 0), built, booted (`dev-estates-phase4`), no host ports bound, `private` internal DB network, memory/CPU caps | Real staging/production deploy on Hostinger Dokploy pending |
| **Monitoring** | **8/10** | `/health/live` and `/health/ready` live-tested; `docs/MONITORING.md` and Healthchecks.io hooks in `scripts/backup-db.sh` implemented | Live UptimeRobot + Healthchecks.io alert delivery not yet triggered |
| **Testing** | **9/10** | `npm run lint` (0), `npx tsc --noEmit` (0), `npm test` (`710` passed, `1` skipped in `storage-real.test.ts`), `docker-compose.dokploy.yml` live boot & proxy test passed | Playwright `npm run test:all` and `ESTATE_RUN_POSTGRES_TESTS=1` not re-run in this final session (**NOT VERIFIED** for this diff) |
| **Maintainability** | **9/10** | Clean modular `src/lib/*`, `docs/DEPLOY_DOKPLOY.md`, `docs/MONITORING.md`, `.github/workflows/ci.yml` | Legacy `data/estate-storage.json` still exists in historical commit `0052a3b` |

---

## 4. Manual Steps Required (In Order)
1. **Review & Commit:** Review `git status` and commit/push the prepared changes (never committing `.env.local` or `.auth/`).
2. **DNS:** Create the `A` record for `app2.yourdomain.com` pointing to your Hostinger VPS IP.
3. **Generate Fresh Production Secrets:** Run `node deploy/init-env.mjs production app2.yourdomain.com <YOUR_IP>`, copy secrets into Dokploy, and delete local `.env.vps-production` and `.auth/VPS-production.txt`.
4. **Deploy in Dokploy:** Create a Compose service using `docker-compose.dokploy.yml`, set env vars (`TRUSTED_PROXY_HOPS=1`, etc.), configure Domains (`app:3000`, HTTPS Let's Encrypt), and deploy.
5. **Verify Live Endpoints & Shared VPS:** Confirm `https://app2.yourdomain.com/health/ready` returns `200`, sign in and create a personal `ADMIN` account, and confirm `ICC Manager App` containers and URL are unaffected.
6. **Configure Offsite Backups & Alerts:** Set up `rclone crypt` (`RCLONE_REMOTE`, `RCLONE_CONFIG`), cron for `scripts/backup-db.sh`, Healthchecks.io ping, and UptimeRobot on `/health/ready`, then run a real offsite `scripts/restore-drill.sh` test.

---

## 5. Proposed Commit Message & File List
**Proposed Commit Message:**
```text
feat: harden Dev Estates for shared-VPS Dokploy deployment, security, and backups
```

**Modified / Added Files:**
- `src/app/health/live/route.ts` (new)
- `src/app/health/ready/route.ts` (new)
- `src/lib/proxy-ip.ts` (new)
- `src/proxy.ts`
- `src/app/api/auth/login/route.ts`
- `src/app/api/auth/logout/route.ts`
- `next.config.ts`
- `docker-compose.dokploy.yml` (new)
- `scripts/backup-db.sh` (new)
- `scripts/restore-drill.sh` (new)
- `docs/MONITORING.md` (new)
- `docs/DEPLOY_DOKPLOY.md` (new)
- `.github/workflows/ci.yml` (new)
- `tests/dev-estates-hardening.test.ts`
- `DEPLOYMENT_READINESS_REPORT.md` (updated)
