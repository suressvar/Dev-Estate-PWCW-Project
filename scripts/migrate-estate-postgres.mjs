import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { estateSql, jsonbSql } from "../src/lib/storage/postgres.ts";
import { emptyDatabaseState } from "../src/lib/storage/defaults.ts";

export function importEstateSnapshot(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      Object.keys(emptyDatabaseState).some(key => key in data && !Array.isArray(data[key]))) {
    throw new Error("Invalid estate snapshot.");
  }

  const schema = readFileSync(new URL("../prisma/estate-storage.sql", import.meta.url), "utf8");
  const payload = jsonbSql(data);
  const verified = estateSql(`
  BEGIN;
  ${schema}
  INSERT INTO public.estate_state (payload) VALUES (${payload}) ON CONFLICT DO NOTHING;
  SELECT (payload = ${payload})::int FROM public.estate_state WHERE singleton;
  COMMIT;
  `);
  if (verified !== "1") {
    throw new Error("PostgreSQL already contains different estate records. Existing data was preserved.");
  }
}

export function ensureInitializedEmpty() {
  const hasTable = estateSql("SELECT (to_regclass('public.estate_state') IS NOT NULL)::int;");
  if (hasTable === "1") {
    const count = estateSql("SELECT count(*)::int FROM public.estate_state WHERE singleton;");
    if (count === "1") {
      console.log("Dev Estates database is already initialized; preserving existing records.");
      return false;
    }
  }
  importEstateSnapshot({});
  console.log("Initialized clean Dev Estates database.");
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = process.argv[2];
  if (!source) {
    throw new Error("Specify --empty to initialize a clean Dev Estates database, or pass an explicit JSON snapshot path.");
  }
  if (source === "--if-uninitialized") {
    ensureInitializedEmpty();
  } else {
    const data = source === "--empty"
      ? {}
      : JSON.parse(readFileSync(source, "utf8").replace(/^\uFEFF/u, ""));
    importEstateSnapshot(data);
    console.log("PostgreSQL contains an exact JSONB match of the source snapshot.");
  }
}
