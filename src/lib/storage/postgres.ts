import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

let lastConnectionFailure: { url: string; client: string; retryAfter: number; message: string } | undefined;

let nextLocalRecovery = 0;

export function restartStoppedLocalDatabase(connection: URL, diagnostic: string) {
  if (process.platform !== "win32" || process.env.NODE_ENV !== "development" ||
      process.env.ESTATE_LOCAL_RECOVERY === "0" || connection.hostname !== "127.0.0.1" ||
      connection.port !== "55439" || !/connection refused|10061/iu.test(diagnostic) ||
      !existsSync("data/postgres-local/PG_VERSION")) {
    return false;
  }
  if (Date.now() >= nextLocalRecovery) {
    nextLocalRecovery = Date.now() + 15_000;
    const recovery = spawn(process.execPath, ["scripts/start-local-postgres.mjs"], {
      env: { ...process.env, ESTATE_LOCAL_RECOVERY: "0" },
      stdio: "ignore",
      windowsHide: true,
    });
    recovery.on("error", () => console.error("Could not launch local PostgreSQL recovery."));
    recovery.unref();
  }
  return true;
}

export function estateSql(sql: string): string {
  const url = process.env.DATABASE_URL;
  if (!url || !/^postgres(?:ql)?:\/\//u.test(url)) {
    throw new Error("Set DATABASE_URL to the PostgreSQL connection URI.");
  }

  const client = process.env.ESTATE_PSQL || "psql";
  const failure = lastConnectionFailure;
  if (failure?.url === url && failure.client === client && Date.now() < failure.retryAfter) {
    throw new Error(failure.message);
  }

  const connection = new URL(url);
  const password = decodeURIComponent(connection.password) || connection.searchParams.get("password");
  connection.password = "";
  connection.searchParams.delete("password");

  const result = spawnSync(/*turbopackIgnore: true*/ client, [
    "-X", "-qAt", "-w", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-d", connection.toString(),
  ], {
    env: { ...process.env, PGPASSWORD: password || process.env.PGPASSWORD, PGCLIENTENCODING: "UTF8", PGCONNECT_TIMEOUT: "5" },
    input: sql,
    encoding: "utf8",
    windowsHide: true,
    timeout: 15_000,
    maxBuffer: 64 * 1024 * 1024,
  });

  const launchError = result.error as NodeJS.ErrnoException | undefined;
  if (launchError?.code === "ENOENT") {
    throw new Error("PostgreSQL client (psql) was not found. Install it or set ESTATE_PSQL to its full path.");
  }
  if (launchError?.code === "ETIMEDOUT") {
    throw new Error("PostgreSQL timed out. Check database availability before retrying.");
  }
  if (result.error || result.status !== 0) {
    const diagnostic = result.stderr || "";
    if (/password authentication failed|no password supplied|role .* does not exist|\b28P01\b/i.test(diagnostic)) {
      throw new Error("PostgreSQL rejected the configured login. Check the credentials in DATABASE_URL.");
    }
    if (/\b42P01\b/u.test(diagnostic)) {
      throw new Error("PostgreSQL storage tables are missing. Run the estate migration against the configured database.");
    }
    if (/\b42501\b/u.test(diagnostic)) {
      throw new Error("The configured PostgreSQL account lacks access to the estate database objects.");
    }
    if (result.status === 2) {
      let message = "Cannot connect to PostgreSQL. Start the database and check the host and port in DATABASE_URL.";
      if (/Permission denied|10013/i.test(diagnostic)) {
        message = "The environment blocked the PostgreSQL connection. Check network permissions for the app process.";
      } else if (restartStoppedLocalDatabase(connection, diagnostic)) {
        message = "Local PostgreSQL stopped. The app is attempting to restart it. Retry in a few seconds.";
      }
      // During an outage, parallel page requests must not each block Node on a connection attempt.
      lastConnectionFailure = { url, client, message, retryAfter: Date.now() + 2_000 };
      throw new Error(message);
    }
    throw new Error("PostgreSQL could not complete the request. Check the database server logs.");
  }
  lastConnectionFailure = undefined;
  return result.stdout.trim();
}

export function jsonbSql(value: unknown): string {
  const encoded = Buffer.from(JSON.stringify(value), "utf8").toString("base64");
  return `convert_from(decode('${encoded}', 'base64'), 'UTF8')::jsonb`;
}
