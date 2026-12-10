import postgres from "postgres";
import { restartStoppedLocalDatabase } from "./postgres";

let pool: ReturnType<typeof postgres> | undefined;

export async function queryEstate(statement: string, parameters: (string | boolean)[] = []) {
  const uri = process.env.DATABASE_URL;
  if (!uri || !/^postgres(?:ql)?:\/\//u.test(uri)) throw new Error("Set DATABASE_URL to the PostgreSQL connection URI.");
  pool ??= postgres(uri, { max: 10, connect_timeout: 5, idle_timeout: 30, connection: { statement_timeout: 15000 } });
  try {
    const rows = await pool.unsafe<{ value: string }[]>(statement, parameters);
    return rows[0]?.value;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ECONNREFUSED") restartStoppedLocalDatabase(new URL(uri), "connection refused");
    throw error;
  }
}
