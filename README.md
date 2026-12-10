This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Administrator sign-in

Run `npm run setup:security` once before starting a fresh installation. It creates a random administrator password and signing key, preserves other existing environment settings, and saves the initial login in `.auth/INITIAL_LOGIN.txt`. These files are ignored by Git. The old demonstration password and client-created cookie no longer grant access. Restart an existing development server after setup or dependency updates.

The app currently supports one administrator account. Role templates in the interface are read-only; additional accounts are not enabled. Production hosting should use HTTPS and securely supplied `ESTATE_ADMIN_USERNAME`, `ESTATE_ADMIN_PASSWORD_HASH` (scrypt salt:hash), and `ESTATE_SESSION_SECRET` (at least 32 characters).

See [FINAL_SOFTWARE_REPORT.md](FINAL_SOFTWARE_REPORT.md) for the latest verified results and remaining limits. Earlier assessment documents describe the pre-fix baseline.

## Unit testing

Install the locked dependencies with `npm ci`.

- `npm test` runs all isolated unit, component, and direct request-handler tests.
- `npm run test:watch` reruns tests during editing.
- `npm run test:coverage` creates an HTML coverage report at `coverage/index.html`.
- `npm run test:coverage -- --reporter=default --reporter=json --outputFile=test-results.json` also writes machine-readable test results.

Unit tests use isolated in-memory records and mock PostgreSQL queries. Browser tests use a dedicated PostgreSQL database.

Set `ESTATE_TEST_DATABASE_URL` to a dedicated PostgreSQL database named `estate_test` before running browser tests. The test runner replaces records in that database with synthetic data at the start of each run. To run the opt-in storage integration test, set the same variable in the shell, set `ESTATE_RUN_POSTGRES_TESTS=1`, and run `npx vitest run tests/storage-real.test.ts`. You can also set `ESTATE_PSQL` in the shell when the client is outside PATH.

The storage integration test covers exact and repeatable imports, a purchase voucher, stock issue, analytics, stale writes, rollback, reset authorization and recovery. If the environment blocks database sockets, it can also use the real PostgreSQL standalone server in a disposable cluster. Initialize a separate cluster with a directory named `estate-pg-integration-<suffix>`, create its `.test-only` marker, and create `estate_test` with `postgres --single -D <directory> template1`. Set `ESTATE_TEST_PGDATA` to that directory and `ESTATE_TEST_POSTGRES` to the server binary, alongside the integration variables above. This mode verifies database behavior without testing the live `psql` connection or the VPS deployment.

The regression tests retain the original expectations for the defects identified in the baseline assessment. Keep these assertions when making future changes. Storage tests verify atomic commits, rollback, reset backups, and stale-write rejection.

## Integration and validation testing

Run the complete regression suite with one command:

```text
npm run test:all
```

This runs unit coverage, refreshes and builds a disposable application copy when code or copied tests are out of date, then runs production integration, legacy and Firefox/WebKit suites sequentially. It uses `.black-box-app` on port 3117 by default, with separate authentication and synthetic records. Stale builds and unsafe direct legacy launches are rejected before they can use estate records.

The individual commands also refresh stale builds automatically:

```text
npm run test:integration
npm run test:integration:legacy
npm run test:cross-browser
npm run test:integration:report
```

Do not run all projects together through the raw Playwright command. The legacy suite imports storage directly and must run through its wrapper in the marked disposable working directory. Advanced test copies can be selected with `TEST_APP_DIR` and `TEST_SERVER_PORT`; occupied test servers are left running.

The legacy wrapper runs direct-storage tests from inside the isolated copy. Use this wrapper to keep their writes away from working estate records. Reports are available in `integration-report/index.html`, `legacy-browser-report/index.html`, `cross-browser-report/index.html`, and [FINAL_SOFTWARE_REPORT.md](FINAL_SOFTWARE_REPORT.md). The suites share a port and test data, so run them sequentially. Install the matching browsers with `npx playwright install chromium firefox webkit` if missing. The test server uses separate test-only authentication settings; it does not copy real passwords or estate records.

## PostgreSQL storage

Install the PostgreSQL client (`psql`) on the app server. Set `DATABASE_URL` in `.env.local` or the server environment. Set `ESTATE_PSQL` to the full client path if it is outside PATH. The app uses PostgreSQL JSONB to preserve the existing estate record structure. Configure HTTPS for the app and TLS for a remote database connection.

Stop any previous app servers before importing the existing file. Run `npm run db:migrate` from the project root. You can pass a different source with `npm run db:migrate -- path/to/snapshot.json`. The import creates the storage tables and checks the imported value against the entire source. Re-running it with identical data is safe. It rejects a different snapshot when the target already has estate records. Keep the original JSON file as a migration backup.

Start or restart the app after importing. PostgreSQL is required for reads and writes. Changes commit atomically, and a stale write is rejected so it cannot overwrite a newer revision. Reset saves the previous snapshot in `public.estate_reset_history` in the same transaction. Use PostgreSQL backups for ongoing recovery.

## Getting Started

On Windows, `npm run dev` starts and checks the configured local PostgreSQL cluster under `data/postgres-local` when the connection points to `127.0.0.1:55439`. If the configured local cluster stops during development, the app attempts to restart it after a refused connection. You can also run `npm run db:local` from PowerShell to start PostgreSQL and verify the snapshot and database permissions.

Then start the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Hostinger VPS

See [the VPS deployment runbook](deploy/README.md) for the isolated staging build, HTTPS access restriction, backup and the production cutover.
