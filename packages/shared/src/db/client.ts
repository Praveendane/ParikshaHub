import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

export function createDb(url: string) {
  const pool = new Pool({ connectionString: url });
  const db = drizzle({ client: pool });
  return { db, pool };
}

export type Db = ReturnType<typeof createDb>["db"];
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];