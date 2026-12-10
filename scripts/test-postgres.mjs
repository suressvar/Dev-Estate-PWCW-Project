import { readFileSync } from "node:fs";
import { estateSql, jsonbSql } from "../src/lib/storage/postgres.ts";
import { defaultSeedData } from "../src/lib/storage/defaults.ts";

export function seedTestDatabase() {
  const testUrl = process.env.ESTATE_TEST_DATABASE_URL;
  if (!testUrl || new URL(testUrl).pathname !== "/estate_test" || new URL(testUrl).search) {
    throw new Error("Set ESTATE_TEST_DATABASE_URL to a dedicated PostgreSQL database named estate_test, with no URI parameters.");
  }
  process.env.DATABASE_URL = testUrl;
  if (estateSql("SELECT current_database();") !== "estate_test") {
    throw new Error("The connection did not open the dedicated estate_test database.");
  }
  const schema = readFileSync(new URL("../prisma/estate-storage.sql", import.meta.url), "utf8");
  estateSql(`
    BEGIN;
    ${schema}
    TRUNCATE public.estate_state, public.estate_reset_history;
    INSERT INTO public.estate_state (payload) VALUES (${jsonbSql(defaultSeedData)});
    COMMIT;
  `);
}
