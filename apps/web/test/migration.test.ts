import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, dropDatabase, runSqlFile, SERVER_URL } from "./db";

const NAME = `courtside_migration_test_${process.pid}`;

describe.skipIf(!SERVER_URL)("migration 0002 (user_role)", () => {
  let sql: postgres.Sql;
  const roles = () => sql`select user_id, role from user_role order by user_id, role`;

  beforeAll(async () => {
    sql = postgres(await createDatabase(NAME), { max: 1, onnotice: () => {} });
    await runSqlFile(sql, "0000_blue_speed.sql");
    await runSqlFile(sql, "0001_slim_betty_ross.sql");
    await sql`insert into "user" (id, email) values ('p', 'p@x.test'), ('c', 'c@x.test'), ('both', 'b@x.test'), ('none', 'n@x.test')`;
    await sql`insert into player_profile (user_id, display_name, dominant_hand, backhand, preferred_surface, home_location, radius_miles, timezone)
      select id, id, 'right', 'two', 'hard', 'Chicago, IL', 10, 'America/Chicago' from "user" where id in ('p', 'both')`;
    await sql`insert into coach_profile (user_id, display_name, city, timezone, hourly_rate_cents)
      select id, id, 'Chicago, IL', 'America/Chicago', 8000 from "user" where id in ('c', 'both')`;
    await runSqlFile(sql, "0002_user_role.sql");
  });
  afterAll(async () => {
    await sql?.end();
    await dropDatabase(NAME);
  });

  it("backfills roles from existing profiles and never grants club_admin", async () => {
    expect(await roles()).toEqual([
      { user_id: "both", role: "coach" },
      { user_id: "both", role: "player" },
      { user_id: "c", role: "coach" },
      { user_id: "p", role: "player" },
    ]);
  });

  it("rejects unknown roles", async () => {
    await expect(sql`insert into user_role (user_id, role) values ('p', 'admin')`).rejects.toThrow(/user_role_role_check/);
  });

  it("turns on row level security", async () => {
    const [{ relrowsecurity }] = await sql`select relrowsecurity from pg_class where relname = 'user_role'`;
    expect(relrowsecurity).toBe(true);
  });

  it("reverses and re-applies", async () => {
    await runSqlFile(sql, "down/0002_user_role.sql");
    const [{ t }] = await sql`select to_regclass('user_role') as t`;
    expect(t).toBeNull();
    await runSqlFile(sql, "0002_user_role.sql");
    expect(await roles()).toHaveLength(4);
  });
});
