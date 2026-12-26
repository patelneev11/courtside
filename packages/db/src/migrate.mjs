// Usage: DATABASE_URL=... node src/migrate.mjs up | down [count|all] | seed
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const dir = new URL("../migrations/", import.meta.url);
export const migrations = readdirSync(dir)
  .filter((f) => f.endsWith(".up.sql"))
  .map((f) => f.slice(0, -".up.sql".length))
  .sort();

const read = (name) => readFileSync(new URL(name, dir), "utf8");

export const connect = (url) => postgres(url, { max: 1, prepare: false, onnotice: () => {} });

async function inTransaction(sql, fn) {
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext('courtside_migrations'))`;
    await tx`CREATE SCHEMA IF NOT EXISTS db_migrations`;
    await tx`CREATE TABLE IF NOT EXISTS db_migrations.applied (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
    const applied = (await tx`SELECT name FROM db_migrations.applied ORDER BY name`).map((r) => r.name);
    return fn(tx, applied);
  });
}

/** Apply pending migrations, at most `count`. Each run is one transaction. */
export function up(sql, count = Infinity) {
  return inTransaction(sql, async (tx, applied) => {
    const pending = migrations.filter((m) => !applied.includes(m)).slice(0, count);
    for (const name of pending) {
      await tx.unsafe(read(`${name}.up.sql`));
      await tx`INSERT INTO db_migrations.applied (name) VALUES (${name})`;
    }
    return pending;
  });
}

/** Revert the newest `count` applied migrations. */
export function down(sql, count = 1) {
  return inTransaction(sql, async (tx, applied) => {
    const reverted = applied.reverse().slice(0, count);
    for (const name of reverted) {
      await tx.unsafe(read(`${name}.down.sql`));
      await tx`DELETE FROM db_migrations.applied WHERE name = ${name}`;
    }
    return reverted;
  });
}

/** Fake pilot-city data. Development and staging only. */
export function seed(sql) {
  return sql.begin((tx) => tx.unsafe(readFileSync(new URL("../seed/pilot.sql", import.meta.url), "utf8")));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, arg] = process.argv.slice(2);
  const count = arg === "all" ? Infinity : arg === undefined ? 1 : Number(arg);
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  if (!["up", "down", "seed"].includes(command) || !(count >= 1)) {
    throw new Error("Usage: migrate.mjs up | down [count|all] | seed");
  }
  const sql = connect(process.env.DATABASE_URL);
  try {
    if (command === "up") console.log("applied:", (await up(sql)).join(", ") || "nothing");
    if (command === "down") console.log("reverted:", (await down(sql, count)).join(", ") || "nothing");
    if (command === "seed") {
      await seed(sql);
      console.log("seeded");
    }
  } finally {
    await sql.end();
  }
}
