import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const cluster = resolve("data/postgres-local");
const log = resolve("data/postgres-local.log");
if (process.platform !== "win32" || !existsSync(join(cluster, "PG_VERSION"))) process.exit(0);

const url = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
if (url?.hostname !== "127.0.0.1" || url.port !== "55439") process.exit(0);

const client = process.env.ESTATE_PSQL;
const control = client ? join(dirname(client), "pg_ctl.exe") : "pg_ctl.exe";
const run = args => spawnSync(control, ["-D", cluster, ...args], {
  stdio: "ignore", windowsHide: true, timeout: 70_000,
});
const status = run(["status"]);
if (status.error) throw new Error("Could not run pg_ctl. Set ESTATE_PSQL to the installed PostgreSQL client's full path.");
if (status.status !== 0) {
  const start = run(["-l", log, "-o", "-p 55439 -h 127.0.0.1", "-w", "start"]);
  if (start.status !== 0 && run(["status"]).status !== 0) {
    throw new Error("Could not start local PostgreSQL. Check data/postgres-local.log.");
  }
}
process.env.ESTATE_LOCAL_RECOVERY = "0";
const { estateSql } = await import("../src/lib/storage/postgres.ts");
if (estateSql("SELECT count(*) FROM public.estate_state WHERE singleton;") !== "1") {
  throw new Error("Local PostgreSQL is running but has no estate records. Import the approved snapshot before starting the app.");
}
const permissions = estateSql(`
  SELECT (has_table_privilege('public.estate_state', 'UPDATE')
    AND has_table_privilege('public.estate_reset_history', 'INSERT'))::int;
`);
if (permissions !== "1") {
  throw new Error("The configured PostgreSQL account cannot update estate records or save reset backups.");
}
console.log("Local PostgreSQL is reachable. Estate records and write permissions are ready.");
