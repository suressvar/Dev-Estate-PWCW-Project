import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, join, resolve } from "node:path";

export function singleUserEstateSql(sql: string): string {
  const directory = resolve(process.env.ESTATE_TEST_PGDATA || "");
  const executable = process.env.ESTATE_TEST_POSTGRES;
  if (!executable || !basename(directory).startsWith("estate-pg-integration-") || !existsSync(join(directory, ".test-only"))) {
    throw new Error("Standalone integration requires an explicitly marked disposable PostgreSQL cluster.");
  }
  const result = spawnSync(executable, ["--single", "-D", directory, "estate_test"], {
    input: sql.replace(/\r?\n/g, " ") + "\n",
    encoding: "utf8",
    timeout: 30_000,
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error || result.status !== 0 || /\b(?:ERROR|FATAL|PANIC):/u.test(result.stderr)) {
    throw new Error(`Standalone PostgreSQL check failed: ${result.error?.message || result.stderr.trim()}`);
  }
  return Array.from(result.stdout.matchAll(/^\s*\d+:\s+[^\r\n]*? = "(.*)"\s+\(typeid[^\r\n]+$/gmu), match => match[1]).join("\n");
}
