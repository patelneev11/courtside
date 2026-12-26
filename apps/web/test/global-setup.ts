import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { createDatabase, dropDatabase, SERVER_URL } from "./db";

const NAME = `courtside_test_${process.pid}`;

export default async function setup() {
  if (!SERVER_URL) {
    console.warn("\nTEST_DATABASE_URL is not set: database and API tests are SKIPPED.\n");
    return;
  }
  const url = await createDatabase(NAME);
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  await migrate(drizzle(sql), { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
  await sql.end();

  process.env.DATABASE_URL = url;
  process.env.AUTH_SECRET = "test-secret-not-used-outside-tests";
  process.env.AUTH_URL = "http://localhost:3000";
  return () => dropDatabase(NAME);
}
