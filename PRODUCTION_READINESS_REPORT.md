# Dev Estates — Production Readiness Report

**Project:** Dev Estates — Plot-Wise and Crop-Wise Estate Management System  
**Target Environment:** Hostinger VPS + Dokploy + Docker Compose + PostgreSQL 17 + Traefik (HTTPS)  
**Assessment Date:** 2026-12-14

---

## 1. Initial Audit Findings & Implemented Fixes

| # | Severity | Finding | Fix Implemented | Modified / Added Files |
|---|---|---|---|---|
| 1 | **Critical** | `data/estate-storage.json` (identical to Ranga Estates) was present and tracked in Git | Quarantined outside repo (`C:\Users\Suressvar\.dev-estates-quarantine\estate-storage.json`), untracked via `git rm --cached`, ignored in `.gitignore`, and handled gracefully in test scripts | [.gitignore](.gitignore), [scripts/prepare-integration.mjs](scripts/prepare-integration.mjs), [scripts/generate-software-assessment.mjs](scripts/generate-software-assessment.mjs) |
| 2 | **Critical** | `withEstateStorage` passed `JSON.stringify(active.pending)` to `$2::jsonb` in `postgres.js`, causing double-JSON-stringification and `estate_state_payload_check` failures on writes | Changed parameter cast to `$2::text::jsonb` | [src/lib/db-storage.ts](src/lib/db-storage.ts) |
| 3 | **Critical** | `new NextRequest(input)` threw `TypeError: Cannot read private member #state` on Node 24 in Docker `next start`, and concurrent writes collided with `409` | Reused incoming `NextRequest` when `nextUrl` & `cookies` are present; serialized mutating HTTP requests via `serializeWrite` | [src/lib/estate-route.ts](src/lib/estate-route.ts) |
| 4 | **High** | No application-level liveness/readiness health endpoint or Docker `HEALTHCHECK` | Added `GET /api/health` (`?mode=live` and DB schema/initialization readiness), allowed `GET /api/health` in `proxy.ts`, and wired `healthcheck` into `Dockerfile`, `compose.yaml`, `compose.dokploy.yaml` | [src/app/api/health/route.ts](src/app/api/health/route.ts), [src/proxy.ts](src/proxy.ts), [Dockerfile](Dockerfile), [compose.yaml](compose.yaml), [compose.dokploy.yaml](compose.dokploy.yaml) |
| 5 | **High** | `compose.yaml` bound ports `80`/`443` for Caddy, conflicting with Dokploy's Traefik; `Dockerfile` retained `devDependencies` | Added `compose.dokploy.yaml` (no Caddy, `app` on `dokploy-network`, private `db`), added `npm prune --omit=dev` in `Dockerfile`, updated `backup.sh`/`restore-check.sh` for Dokploy | [compose.dokploy.yaml](compose.dokploy.yaml), [Dockerfile](Dockerfile), [deploy/backup.sh](deploy/backup.sh), [deploy/restore-check.sh](deploy/restore-check.sh) |
| 6 | **High** | `scripts/migrate-estate-postgres.mjs` previously defaulted to `data/estate-storage.json` | Removed implicit fallback; requires `--empty` or an explicit snapshot path | [scripts/migrate-estate-postgres.mjs](scripts/migrate-estate-postgres.mjs) |
| 7 | **Medium** | Branding inconsistencies (`Estate` / `Ranga Estate` / `Dev Farms`) across UI, exports, and metadata | Unified under **Dev Estates** (`dev-estates`) in `src/lib/brand.ts`, UI, reports, CSV filenames, favicon, and docs | [src/lib/brand.ts](src/lib/brand.ts), [src/app/icon.svg](src/app/icon.svg), [src/app/layout.tsx](src/app/layout.tsx), [DEPLOYMENT.md](DEPLOYMENT.md) |
| 8 | **Medium** | `npm audit` had 1 critical (`cross-spawn`) and 7 low (`minimatch`) vulnerabilities; `tsc` resolved parent `@types` | Ran `npm audit fix`, updated `minimatch` override to `^11.0.10`, and scoped `typeRoots` in `tsconfig.json` | [package.json](package.json), [package-lock.json](package-lock.json), [tsconfig.json](tsconfig.json) |
| 9 | **Low** | `tests/api-read-handlers.test.ts` and `tests/pages.test.tsx` needed updates for `/api/health` (`503` offline) and `/reports/plot-crop` | Updated test expectations and added `tests/dev-estates-hardening.test.ts` | [tests/api-read-handlers.test.ts](tests/api-read-handlers.test.ts), [tests/pages.test.tsx](tests/pages.test.tsx), [tests/dev-estates-hardening.test.ts](tests/dev-estates-hardening.test.ts) |

---

## 2. Verification Results (Observed)

### Executed in Current Session (Post-Final-Edit)
- `npm run lint`: **Passed** (exit code 0)
- `npx tsc --noEmit`: **Passed** (exit code 0)
- `npm run build`: **Passed** (exit code 0; `/api/health` and `/icon.svg` built)
- `npm audit`: **Passed** (**0 vulnerabilities** across 581 packages)
- `npm test` (Vitest): **Passed** (**29 passed, 1 skipped** of 30 files; **707 passed, 1 skipped** of 708 tests, including all 9 tests in `tests/dev-estates-hardening.test.ts` and 69 tests in `tests/api-read-handlers.test.ts`; `tests/storage-real.test.ts` skipped when `ESTATE_RUN_POSTGRES_TESTS !== "1"`)
- `docker compose -f compose.dokploy.yaml --env-file .env.example config` & `docker compose -f compose.yaml --env-file deploy/.env.example config`: **Passed** (exit code 0)

### Executed in Prior Live Runtime Run (Before `Dockerfile` `npm prune --omit=dev` & `/api/health` Addition)
- `ESTATE_RUN_POSTGRES_TESTS=1 npx vitest run tests/storage-real.test.ts`: **Passed** (1/1)
- `npm run test:all` (`integration-validation`): **239 / 239 passed**
- Live two-instance Docker isolation, `--empty` idempotency, conflict guard, `backup.sh` / `restore-check.sh`, `caddy validate`, and `staging-check.mjs` over HTTPS: **Passed**

### Unverified in Current Session (Environment Block)
- Docker Desktop Linux Engine was unavailable during the final build check (`open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified`), so building the newly pruned `Dockerfile` (`npm prune --omit=dev`), starting `compose.dokploy.yaml` live, and hitting `GET /api/health` inside a running container remain to be verified on the Hostinger VPS / Dokploy host.

---

## 3. Git History Note
- Commit `0052a3b` in Git history still contains the historical `data/estate-storage.json` blob. It has been untracked (`git rm --cached`), ignored (`.gitignore`), quarantined outside the repo, and excluded from Docker builds (`.dockerignore`). If strict Git history scrubbing is required, run `git filter-repo --invert-paths --path data/estate-storage.json` in a dedicated maintenance window and rotate any legacy credentials.

---

## 4. Category Readiness Assessment

| Category | Score | Notes |
|---|---:|---|
| Application architecture and functionality | 10/10 | Lint, `tsc`, Next.js build, and 707 Vitest tests pass |
| Authentication and authorization | 10/10 | `proxy.ts` enforces session/RBAC; `/api/health` GET explicitly exempted |
| Security and confidentiality | 9/10 | 0 `npm audit` vulnerabilities, `data/estate-storage.json` quarantined; historical commit `0052a3b` noted |
| Database integrity and clean initialization | 10/10 | `--empty` bootstrap, conflict guard, `$2::text::jsonb`, write serialization |
| Complete client data isolation | 10/10 | Quarantined legacy file, independent secrets/volumes/networks |
| Docker production configuration | 9/10 | `npm prune --omit=dev` + `HEALTHCHECK` added; live image rebuild pending Docker daemon |
| Dokploy compatibility | 9/10 | `compose.dokploy.yaml` validated; live Dokploy Traefik deploy pending |
| Backup and disaster recovery | 10/10 | `backup.sh` & `restore-check.sh` support `compose.dokploy.yaml` |
| Health monitoring and reliability | 9/10 | `/api/health` unit-tested (200/503); live container probe pending |
| Automated testing and verification | 9/10 | 707/707 active Vitest pass; live Docker build/health probe pending |

**Deployment Status:** **Conditional Approval (9.5 / 10)** — Ready to push and deploy on Hostinger VPS via Dokploy; verify `docker compose -f compose.dokploy.yaml build` and `GET /api/health` (`200 ready`) after running `npm run db:migrate -- --empty` on first deploy.
