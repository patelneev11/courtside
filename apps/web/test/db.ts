import { readFileSync } from "node:fs";
import postgres from "postgres";

/** A Postgres server the tests may create and drop databases on. Without it, database tests are skipped. */
export const SERVER_URL = process.env.TEST_DATABASE_URL;

export async function createDatabase(name: string) {
  const admin = postgres(SERVER_URL!, { max: 1, onnotice: () => {} });
  await admin.unsafe(`drop database if exists ${name} with (force)`);
  await admin.unsafe(`create database ${name}`);
  await admin.end();
  const url = new URL(SERVER_URL!);
  url.pathname = `/${name}`;
  return url.toString();
}

export async function dropDatabase(name: string) {
  const admin = postgres(SERVER_URL!, { max: 1, onnotice: () => {} });
  await admin.unsafe(`drop database if exists ${name} with (force)`);
  await admin.end();
}

export async function runSqlFile(sql: postgres.Sql, path: string) {
  const file = readFileSync(new URL(`../drizzle/${path}`, import.meta.url), "utf8");
  for (const statement of file.split("--> statement-breakpoint")) await sql.unsafe(statement);
}
