// Needs a PostgreSQL superuser connection; creates and drops its own databases.
// TEST_DATABASE_URL=postgres://postgres:pg@localhost:5432/postgres npm test -w @courtside/db
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, down, migrations, seed, up } from "../src/migrate.mjs";

const url = process.env.TEST_DATABASE_URL;
const dbUrl = (name) => Object.assign(new URL(url), { pathname: `/${name}` }).href;

const P = (n) => `seed-player-${String(n).padStart(2, "0")}`;

/** Everything a migration can change, as comparable text. */
async function snapshot(sql) {
  const rows = await sql.unsafe(`
    SELECT concat_ws(' ', 'column', table_schema, table_name, column_name, data_type, is_nullable, column_default) AS x
      FROM information_schema.columns WHERE table_schema IN ('public', 'app')
    UNION ALL SELECT concat_ws(' ', 'constraint', conrelid::regclass, conname, pg_get_constraintdef(oid))
      FROM pg_constraint WHERE connamespace IN (SELECT oid FROM pg_namespace WHERE nspname IN ('public', 'app'))
    UNION ALL SELECT concat_ws(' ', 'index', indexdef) FROM pg_indexes WHERE schemaname = 'public'
    UNION ALL SELECT concat_ws(' ', 'table', relname, relkind, relrowsecurity,
        CASE WHEN relkind = 'r' THEN coalesce(relacl, acldefault('r', relowner)) END)
      FROM pg_class WHERE relnamespace = 'public'::regnamespace
    UNION ALL SELECT concat_ws(' ', 'columnacl', attrelid::regclass, attname, attacl) FROM pg_attribute WHERE attacl IS NOT NULL
    UNION ALL SELECT concat_ws(' ', 'policy', tablename, policyname, cmd, roles::text, qual, with_check) FROM pg_policies
    UNION ALL SELECT concat_ws(' ', 'function', p.oid::regprocedure, p.proacl) FROM pg_proc p
      WHERE pronamespace IN (SELECT oid FROM pg_namespace WHERE nspname IN ('public', 'app'))
    UNION ALL SELECT concat_ws(' ', 'trigger', pg_get_triggerdef(oid)) FROM pg_trigger WHERE NOT tgisinternal
    UNION ALL SELECT concat_ws(' ', 'schema', nspname) FROM pg_namespace WHERE nspname IN ('public', 'app')
    UNION ALL SELECT concat_ws(' ', 'extension', extname) FROM pg_extension
    ORDER BY 1`);
  return rows.map((r) => r.x);
}

describe.skipIf(!url)("database", () => {
  let admin;
  let sql;
  const opened = [];

  async function freshDb(name) {
    for (const [other, db] of opened) if (other === name) await db.end();
    await admin.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.unsafe(`CREATE DATABASE ${name}`);
    const db = connect(dbUrl(name));
    opened.push([name, db]);
    return db;
  }

  /** Run `query` as a signed-in user (or anon), then roll back. */
  async function as(user, query) {
    const rollback = new Error("rollback");
    let result;
    await sql
      .begin(async (tx) => {
        await tx.unsafe(`SET LOCAL ROLE ${user ? "authenticated" : "anon"}`);
        if (user) await tx`SELECT set_config('request.jwt.claims', ${JSON.stringify({ sub: user })}, true)`;
        result = await query(tx);
        throw rollback;
      })
      .catch((e) => {
        if (e !== rollback) throw e;
      });
    return result;
  }

  const count = async (user, table, where = "true") =>
    as(user, async (tx) => Number((await tx.unsafe(`SELECT count(*) AS n FROM ${table} WHERE ${where}`))[0].n));
  const run = (user, statement) => as(user, async (tx) => (await tx.unsafe(statement)).count);
  const cards = (user) => as(user, async (tx) => (await tx`SELECT user_id FROM player_cards()`).map((r) => r.user_id));

  beforeAll(async () => {
    admin = connect(url);
    sql = await freshDb("courtside_test");
    // Supabase grants everything on new public tables to the API roles; the migrations must undo that.
    await sql.unsafe(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
      END $$;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;`);
    await up(sql);
    await seed(sql);
  }, 60_000);

  afterAll(async () => {
    for (const [name, db] of opened) {
      await db.end();
      await admin.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    }
    await admin?.end();
  });

  describe("migrations", () => {
    it("each one reverses exactly, and all reapply after a full rollback", async () => {
      const db = await freshDb("courtside_test_updown");
      const empty = await snapshot(db);
      for (const name of migrations) {
        const before = await snapshot(db);
        expect(await up(db, 1)).toEqual([name]);
        expect(await snapshot(db)).not.toEqual(before);
        expect(await down(db)).toEqual([name]);
        expect(await snapshot(db)).toEqual(before);
        await up(db, 1);
      }
      const full = await snapshot(db);
      await down(db, Infinity);
      expect(await snapshot(db)).toEqual(empty);
      await up(db);
      expect(await snapshot(db)).toEqual(full);
    }, 60_000);

    it("leaves other tables in the database alone", async () => {
      const db = await freshDb("courtside_test_other");
      await db.unsafe(`
        CREATE TABLE other_secured (id int);
        ALTER TABLE other_secured ENABLE ROW LEVEL SECURITY;
        CREATE POLICY other_policy ON other_secured USING (true);
        GRANT SELECT ON other_secured TO authenticated;
        CREATE TABLE other_open (id int);
        GRANT SELECT ON other_open TO anon;`);
      const others = async () => (await snapshot(db)).filter((x) => x.includes("other_"));
      const before = await others();
      await up(db);
      expect(await others()).toEqual(before);
      await down(db, Infinity);
      expect(await others()).toEqual(before);
    }, 60_000);

    it("seeds beside existing records without touching them", async () => {
      const db = await freshDb("courtside_test_existing");
      await up(db);
      const id = (n) => `eeeeeeee-0000-4000-8000-00000000000${n}`;
      await db.unsafe(`
        INSERT INTO city VALUES ('${id(1)}', 'Elsewhere', 'WI', 'America/Chicago');
        INSERT INTO "user" (id, email) VALUES ('real-a', 'a@real.test'), ('real-b', 'b@real.test');
        INSERT INTO player_profile (user_id, display_name, dominant_hand, backhand, preferred_surface, home_location,
          radius_miles, timezone) VALUES ('real-a', 'A', 'right', 'two-handed', 'hard', 'x', 10, 'America/Chicago'),
          ('real-b', 'B', 'right', 'two-handed', 'hard', 'x', 10, 'America/Chicago');
        INSERT INTO coach_profile (user_id, display_name, city, timezone, hourly_rate_cents)
          VALUES ('real-b', 'B', 'x', 'America/Chicago', 100);
        INSERT INTO booking (player_id, coach_id, kind, starts_at, duration_minutes, price_cents, player_fee_cents,
          stripe_fee_cents, total_cents, coach_commission_cents)
          VALUES ('real-a', 'real-b', 'lesson', now(), 60, 100, 0, 0, 100, 0);
        INSERT INTO club (id, city_id, name, address, lat, lng, booking_system)
          VALUES ('${id(2)}', '${id(1)}', 'Real Club', 'x', 0, 0, 'manual');
        INSERT INTO court (id, club_id, name, surface, price_per_hour_cents) VALUES ('${id(3)}', '${id(2)}', '1', 'hard', 100);
        INSERT INTO court_availability (club_id, court_id, starts_at, ends_at, price_cents)
          VALUES ('${id(2)}', '${id(3)}', '2030-01-01', '2030-01-02', 100);
        INSERT INTO court_booking (court_id, booked_by, starts_at, ends_at, price_cents, player_fee_cents, stripe_fee_cents,
          total_cents) VALUES ('${id(3)}', 'real-a', '2030-01-01', '2030-01-02', 100, 0, 0, 100);
        INSERT INTO league VALUES ('${id(4)}', '${id(1)}', 'Real League');
        INSERT INTO season (id, league_id, name, starts_on, weeks) VALUES ('${id(5)}', '${id(4)}', 'S', current_date, 6);
        INSERT INTO division (id, season_id, name, level, format) VALUES ('${id(6)}', '${id(5)}', 'D', 3.5, 'singles');
        INSERT INTO player_private (user_id, birth_date) VALUES ('real-a', '1990-01-01'), ('real-b', '1990-01-01');
        INSERT INTO division_player (division_id, player_id) VALUES ('${id(6)}', 'real-a'), ('${id(6)}', 'real-b');
        INSERT INTO match (id, division_id, status, score, winner_side, confirmed_at)
          VALUES ('${id(7)}', '${id(6)}', 'confirmed', '[[6,0]]', 1, now());
        INSERT INTO match_player VALUES ('${id(7)}', 'real-a', 1), ('${id(7)}', 'real-b', 2);
        INSERT INTO player_rating (player_id, format, rating, confidence) VALUES ('real-a', 'singles', 1500, 1);
        INSERT INTO gauntlet_post (id, author_id, city_id, kind, level_min, level_max, starts_at)
          VALUES ('${id(8)}', 'real-a', '${id(1)}', 'casual', 3, 4, now());`);
      const tables = (await db`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`).map((r) => r.tablename);
      const existing = async () => {
        const rows = [];
        for (const t of tables) {
          const found = await db.unsafe(`SELECT r::text AS x FROM "${t}" r WHERE r::text ~ 'real-|eeeeeeee-' ORDER BY 1`);
          rows.push(...found.map((r) => `${t} ${r.x}`));
        }
        return rows;
      };
      const before = await existing();
      await seed(db);
      expect(await existing()).toEqual(before);
    }, 60_000);

    it.each([
      ["installed before the migrations", "CREATE EXTENSION btree_gist", ""],
      ["used by another table", "", "CREATE TABLE other (a int, EXCLUDE USING gist (a WITH =))"],
    ])("keeps btree_gist when it was %s", async (_, before, after) => {
      const db = await freshDb("courtside_test_ext");
      await db.unsafe(before);
      await up(db);
      await db.unsafe(after);
      await down(db, Infinity);
      expect(await db`SELECT FROM pg_extension WHERE extname = 'btree_gist'`).toHaveLength(1);
    }, 60_000);

    it("reverses with data in every table", async () => {
      const db = await freshDb("courtside_test_data");
      await up(db);
      await seed(db);
      await down(db, Infinity);
      expect(await db`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`).toHaveLength(0);
    }, 60_000);

    it("keeps every column, constraint and index the web app's Drizzle migrations create", async () => {
      const db = await freshDb("courtside_test_web");
      const dir = new URL("../../../apps/web/drizzle/", import.meta.url);
      for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
        await db.unsafe(readFileSync(new URL(file, dir), "utf8").replaceAll("--> statement-breakpoint", ""));
      }
      const wanted = (await snapshot(db)).filter((x) => /^(column|constraint|index) /.test(x));
      const have = new Set(await snapshot(sql));
      expect(wanted.filter((x) => !have.has(x))).toEqual([]);
    });
  });

  describe("row-level security", () => {
    let tables;
    beforeAll(async () => {
      tables = await sql`SELECT relname AS name, relrowsecurity AS rls FROM pg_class
        WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' ORDER BY 1`;
    });

    it("is enabled on every table, and every table has seed data", async () => {
      expect(tables.filter((t) => !t.rls)).toEqual([]);
      for (const { name } of tables) {
        if (["account", "session", "verificationToken"].includes(name)) continue;
        const [{ n }] = await sql.unsafe(`SELECT count(*) AS n FROM "${name}"`);
        expect(Number(n), name).toBeGreaterThan(0);
      }
    });

    it("gives anon nothing", async () => {
      for (const { name } of tables) await expect(count(null, `"${name}"`), name).rejects.toThrow(/permission denied/);
      await expect(as(null, (tx) => tx`SELECT * FROM player_cards()`)).rejects.toThrow(/permission denied/);
    });

    it("never exposes sign-in tables", async () => {
      for (const t of ["account", "session", '"verificationToken"']) {
        await expect(count(P(1), t), t).rejects.toThrow(/permission denied/);
      }
    });

    const privateTables = {
      player_profile: "user_id", player_private: "user_id", bag_racket: "player_id", ai_usage: "player_id",
      ai_message: "player_id", drill: "player_id", workout_plan: "player_id", workout_log: "player_id",
      clip: "player_id", ai_analysis: "player_id", player_rating: "player_id", rating_history: "player_id",
      honor_rating: "rater_id", payment: "payer_id", consent: "user_id", connected_app: "user_id",
      report: "reporter_id", block: "blocker_id", payout: "coach_id", coach_subscription: "coach_id",
    };
    it.each(Object.entries(privateTables))("%s shows only the user's own rows", async (table, column) => {
      const [{ owner }] = await sql.unsafe(`SELECT ${column} AS owner FROM ${table} LIMIT 1`);
      expect(await count(owner, table)).toBeGreaterThan(0);
      expect(await count(owner, table, `${column} <> '${owner}'`)).toBe(0);
      expect(await count("nobody", table)).toBe(0);
    });

    it("shows a stranger no user data", async () => {
      for (const t of ["booking", "court_booking", "court_booking_share", "class_enrollment", "match", "match_player",
        "standing", "division_player", "activity_session", "activity_health", "feed_post", "kudos", "follow",
        "gauntlet_post", "gauntlet_post_meet", "gauntlet_response", "challenge_participant", "court_leaderboard_entry"]) {
        expect(await count("nobody", t), t).toBe(0);
      }
      expect(await cards("nobody")).toEqual([]);
    });

    it("keeps injury history and location out of reach of others, including coaches and admins", async () => {
      for (const who of ["seed-coach-01", "seed-admin-01", P(1)]) {
        expect(await count(who, "player_private", `user_id = '${P(2)}'`)).toBe(0);
        expect(await count(who, "player_profile", `user_id = '${P(2)}'`)).toBe(0);
      }
      const [card] = await as(P(1), (tx) => tx`SELECT * FROM player_cards() LIMIT 1`);
      expect(Object.keys(card).filter((k) => /lat|lng|location|birth|injury|stripe|tier/.test(k))).toEqual([]);
    });

    it("shows a coach their own roster and bookings only", async () => {
      const enrolled = await as("seed-coach-01", (tx) => tx`SELECT DISTINCT player_id FROM class_enrollment ORDER BY 1`);
      expect(enrolled.map((r) => r.player_id)).toEqual([P(1), P(2), P(6), P(12)]);
      expect(await cards("seed-coach-01")).toEqual(expect.arrayContaining([P(1), P(2), P(6)]));
      expect(await cards("seed-coach-01")).not.toContain(P(13));
      expect(await count("seed-coach-01", "booking", "coach_id <> 'seed-coach-01'")).toBe(0);
      expect(await count("seed-coach-02", "payout", "coach_id = 'seed-coach-01'")).toBe(0);
    });

    it("hides Stripe account ids and class join codes", async () => {
      expect(await count(P(1), "coach_profile")).toBe(2);
      await expect(run(P(1), "SELECT stripe_account_id FROM coach_profile")).rejects.toThrow(/permission denied/);
      await expect(run(P(1), "SELECT join_code FROM coach_class")).rejects.toThrow(/permission denied/);
    });

    it.each([
      ["change their own tier", `UPDATE player_profile SET tier = 'grandSlam'`],
      ["set a Stripe id", `UPDATE player_profile SET stripe_customer_id = 'cus_x'`],
      ["mark a booking paid", `UPDATE booking SET status = 'paid'`],
      ["insert a payment", `INSERT INTO payment (payer_id, amount_cents, season_id) VALUES ('${P(2)}', 0, '5e000000-0000-4000-8000-000000000001')`],
      ["reset their AI usage", `DELETE FROM ai_usage`],
      ["confirm a score", `UPDATE match SET status = 'confirmed'`],
      ["edit standings", `UPDATE standing SET points = 99`],
      ["edit their rating", `UPDATE player_rating SET rating = 9999`],
      ["change their birth date", `UPDATE player_private SET birth_date = '1990-01-01'`],
      ["grant guardian consent", `INSERT INTO consent (user_id, kind, source) VALUES ('${P(2)}', 'guardian', 'x')`],
    ])("does not let a player %s", async (_, statement) => {
      await expect(run(P(2), statement)).rejects.toThrow(/permission denied|row-level security|birth date/);
    });

    it("limits writes to the user's own rows", async () => {
      expect(await run(P(2), `UPDATE bag_racket SET racket = 'x'`)).toBe(0);
      expect(await run(P(1), `UPDATE bag_racket SET racket = 'x'`)).toBe(1);
      await expect(run(P(2), `INSERT INTO bag_racket (player_id, racket) VALUES ('${P(1)}', 'x')`)).rejects.toThrow(/row-level/);
      expect(await run(P(2), `UPDATE coach_class SET name = 'x'`)).toBe(0);
      expect(await run("seed-coach-01", `UPDATE coach_class SET name = 'x'`)).toBe(1);
      expect(await run(P(1), `UPDATE court SET name = name || '!'`)).toBe(0);
      expect(await run("seed-admin-01", `UPDATE court SET name = name || '!'`)).toBe(3);
    });

    it.each([
      ["move city", 1, `UPDATE player_profile SET city_id = NULL`],
      ["edit their injury history", 1, `UPDATE player_private SET injury_history = 'x'`],
      ["post to the Gauntlet", 1, `INSERT INTO gauntlet_post (author_id, city_id, kind, level_min, level_max, starts_at)
        SELECT '${P(2)}', id, 'casual', 3, 4, now() FROM city RETURNING id`],
      ["log a session", 1, `INSERT INTO activity_session (player_id, kind, started_at, duration_minutes)
        VALUES ('${P(2)}', 'practice', now(), 60) RETURNING id`],
      ["post to the feed", 1, `INSERT INTO feed_post (author_id, body) VALUES ('${P(2)}', 'x') RETURNING id`],
      ["accept a follow", 0, `UPDATE follow SET status = 'accepted' WHERE status = 'pending'`],
      ["give kudos", 1, `INSERT INTO kudos (post_id, player_id) VALUES ('f0000000-0000-4000-8000-000000000003', '${P(2)}')
        ON CONFLICT DO NOTHING`],
      ["report a player", 1, `INSERT INTO report (reporter_id, target_type, target_id, reason)
        VALUES ('${P(2)}', 'profile', '${P(11)}', 'x')`],
      ["block a player", 1, `INSERT INTO block (blocker_id, blocked_id) VALUES ('${P(2)}', '${P(11)}')`],
      ["join a challenge", 0, `INSERT INTO challenge_participant (challenge_id, player_id)
        SELECT id, '${P(2)}' FROM challenge ON CONFLICT DO NOTHING`],
    ])("lets a player %s", async (_, rows, statement) => {
      expect(await run(P(2), statement)).toBe(rows);
    });

    it("lets a followee accept and a user revoke consent", async () => {
      expect(await run(P(1), `UPDATE follow SET status = 'accepted' WHERE follower_id = '${P(5)}'`)).toBe(1);
      expect(await run(P(5), `UPDATE follow SET status = 'accepted' WHERE followee_id = '${P(1)}'`)).toBe(0);
      expect(await run(P(1), `UPDATE consent SET revoked_at = now() WHERE kind = 'health'`)).toBe(1);
    });

    it("shows a match to its players and standings to its division", async () => {
      expect(await count(P(1), "match")).toBe(4);
      expect(await count(P(7), "match")).toBe(2);
      expect(await count(P(1), "standing", "division_id = 'd1000000-0000-4000-8000-000000000001'")).toBe(6);
      expect(await count(P(7), "standing", "division_id = 'd1000000-0000-4000-8000-000000000001'")).toBe(0);
    });

    it("shares court bookings with split partners and the club admin only", async () => {
      for (const who of [P(1), P(2), "seed-admin-01"]) expect(await count(who, "court_booking")).toBe(1);
      expect(await count(P(3), "court_booking")).toBe(0);
    });

    const setAge = (player, years) => sql`UPDATE player_private
      SET birth_date = current_date - make_interval(years => ${years}) WHERE user_id = ${player}`;

    it("stops showing junior teammates' cards once one of them turns 18", async () => {
      expect(await cards(P(14))).toContain(P(13));
      await setAge(P(14), 18);
      try {
        expect(await cards(P(14))).not.toContain(P(13));
        expect(await cards(P(13))).not.toContain(P(14));
      } finally {
        await setAge(P(14), 15);
      }
    });

    it.each([["respondent", P(14)], ["author", P(13)]])(
      "hides a matched Gauntlet post and meeting club once the %s turns 18", async (_, turnsAdult) => {
        const post = "90000000-0000-4000-8000-000000000005";
        const seen = async () => [
          await count(P(14), "gauntlet_post", `id = '${post}'`),
          await count(P(14), "gauntlet_post_meet", `post_id = '${post}'`),
        ];
        await sql`INSERT INTO gauntlet_response VALUES (${post}, ${P(14)}, 'accepted')`;
        await sql`UPDATE gauntlet_post SET status = 'matched' WHERE id = ${post}`;
        try {
          expect(await seen()).toEqual([1, 1]);
          await setAge(turnsAdult, 18);
          expect(await seen()).toEqual([0, 0]);
        } finally {
          await setAge(turnsAdult, 15);
          await sql`DELETE FROM gauntlet_response WHERE post_id = ${post}`;
          await sql`UPDATE gauntlet_post SET status = 'open' WHERE id = ${post}`;
        }
      });

    it("lets only paid tiers write workout logs", async () => {
      const log = (who) => run(who, `INSERT INTO workout_log (player_id, performed_on) VALUES ('${who}', current_date)`);
      await expect(log(P(2))).rejects.toThrow(/row-level/); // qualis
      expect(await log(P(3))).toBe(1); // masters
      expect(await log(P(1))).toBe(1); // grandSlam
      await sql`UPDATE player_profile SET tier = 'qualis' WHERE user_id = ${P(1)}`;
      try {
        await expect(run(P(1), `UPDATE workout_log SET notes = 'x'`)).rejects.toThrow(/row-level/);
        expect(await count(P(1), "workout_log")).toBe(1);
        expect(await run(P(1), "DELETE FROM workout_log")).toBe(1);
      } finally {
        await sql`UPDATE player_profile SET tier = 'grandSlam' WHERE user_id = ${P(1)}`;
      }
    });

    it("shows posts by visibility and follow status, never health data", async () => {
      const posts = (who) => as(who, async (tx) =>
        (await tx`SELECT body FROM feed_post WHERE author_id = ${P(1)} ORDER BY body`).map((r) => r.body));
      expect(await posts(P(1))).toEqual(["Good win today.", "Private notes."]);
      expect(await posts(P(2))).toEqual(["Good win today."]); // accepted follower
      expect(await posts(P(5))).toEqual([]); // request still pending
      expect(await count(P(2), "activity_session", `player_id = '${P(1)}'`)).toBe(1);
      expect(await count(P(2), "activity_health")).toBe(0);
      expect(await count(P(1), "activity_health")).toBe(1);
    });

    it("does not let a user attach someone else's session to a post", async () => {
      await expect(run(P(5), `INSERT INTO feed_post (author_id, activity_session_id, visibility)
        VALUES ('${P(5)}', 'a5000000-0000-4000-8000-000000000002', 'public')`)).rejects.toThrow(/row-level/);
    });

    it("keeps adults and minors from discovering each other", async () => {
      expect(await count(P(2), "feed_post", `author_id = '${P(13)}'`)).toBe(0);
      expect(await count(P(2), "gauntlet_post", `author_id = '${P(13)}'`)).toBe(0);
      expect(await count(P(14), "gauntlet_post", `author_id = '${P(13)}'`)).toBe(1);
      expect(await count(P(14), "gauntlet_post", `author_id <> '${P(13)}'`)).toBe(0);
      expect(await count(P(14), "feed_post", `author_id = '${P(13)}'`)).toBe(1);
      await expect(run(P(2), `INSERT INTO follow (follower_id, followee_id) VALUES ('${P(2)}', '${P(13)}')`))
        .rejects.toThrow(/row-level/);
    });

    it("treats unknown age as not discoverable", async () => {
      await sql`UPDATE player_private SET birth_date = NULL WHERE user_id = ${P(12)}`;
      try {
        expect(await count(P(2), "gauntlet_post", `author_id = '${P(12)}'`)).toBe(0);
        expect(await count(P(12), "gauntlet_post", `author_id <> '${P(12)}'`)).toBe(0);
      } finally {
        await sql`UPDATE player_private SET birth_date = current_date - interval '31 years' WHERE user_id = ${P(12)}`;
      }
    });

    it("hides blocked users from each other", async () => {
      expect(await count(P(9), "gauntlet_post", `author_id = '${P(11)}'`)).toBe(0);
      expect(await count(P(2), "gauntlet_post", `author_id = '${P(11)}'`)).toBe(1);
      expect(await cards(P(9))).not.toContain(P(11));
      await expect(run(P(11), `INSERT INTO follow (follower_id, followee_id) VALUES ('${P(11)}', '${P(9)}')`))
        .rejects.toThrow(/row-level/);
    });

    it("reveals a Gauntlet meeting club only to the author and the accepted player", async () => {
      const post = "post_id = '90000000-0000-4000-8000-000000000004'";
      expect(await count(P(3), "gauntlet_post_meet", post)).toBe(1);
      expect(await count(P(4), "gauntlet_post_meet", post)).toBe(1);
      expect(await count(P(2), "gauntlet_post_meet", post)).toBe(0);
      expect(await count(P(7), "gauntlet_post_meet", "post_id = '90000000-0000-4000-8000-000000000001'")).toBe(0); // pending
    });

    it("lets a player respond to a post but not accept themselves", async () => {
      const post = "90000000-0000-4000-8000-000000000002";
      expect(await run(P(2), `INSERT INTO gauntlet_response (post_id, player_id) VALUES ('${post}', '${P(2)}')`)).toBe(1);
      expect(await run(P(7), `UPDATE gauntlet_response SET status = 'accepted'`)).toBe(0);
    });

    it("shows an Honor Score only after five ratings, without raters", async () => {
      const score = (who, about) => as(who, async (tx) => (await tx`SELECT honor_score(${about}) AS s`)[0].s);
      expect(Number(await score(P(8), P(7)))).toBeCloseTo(4.67);
      expect(await score(P(2), P(1))).toBeNull();
      expect(await count(P(7), "honor_rating")).toBe(0);
    });

    it("accepts an Honor rating only for a confirmed match the rater played", async () => {
      const rate = (rater, ratee, n) => run(rater, `INSERT INTO honor_rating (match_id, rater_id, ratee_id, score)
        VALUES (md5('match${n}')::uuid, '${rater}', '${ratee}', 1)`);
      expect(await rate(P(1), P(2), 1)).toBe(1);
      await expect(rate(P(3), P(2), 1)).rejects.toThrow(/row-level/);
      await expect(rate(P(2), P(5), 5)).rejects.toThrow(/row-level/); // only reported
    });
  });

  describe("integrity", () => {
    it("rejects a double-booked court", async () => {
      await expect(sql`INSERT INTO court_booking (court_id, booked_by, starts_at, ends_at, price_cents, player_fee_cents,
          stripe_fee_cents, total_cents)
        SELECT court_id, ${P(3)}, starts_at + interval '30 minutes', ends_at + interval '30 minutes', 1, 0, 0, 1
        FROM court_booking`).rejects.toThrow(/exclusion constraint/);
    });

    it("does not let a club admin delete a booked court and its payment history", async () => {
      await expect(run("seed-admin-01", "DELETE FROM court WHERE id IN (SELECT court_id FROM court_booking)"))
        .rejects.toThrow(/foreign key/);
      expect(await run("seed-admin-01", `DELETE FROM court
        WHERE club_id = 'c1000000-0000-4000-8000-000000000001' AND name <> (SELECT name FROM court c
          JOIN court_booking b ON b.court_id = c.id)`)).toBe(2);
    });

    it("keeps junior and adult divisions and matches apart", async () => {
      await expect(sql`INSERT INTO division_player VALUES ('d1000000-0000-4000-8000-000000000001', ${P(13)})`)
        .rejects.toThrow(/does not fit/);
      await expect(sql`INSERT INTO division_player VALUES ('d1000000-0000-4000-8000-000000000003', ${P(1)})`)
        .rejects.toThrow(/does not fit/);
      await expect(sql`INSERT INTO match_player VALUES (md5('match7')::uuid, ${P(13)}, 2)`)
        .rejects.toThrow(/cannot be matched/);
    });

    it("applies the age rules to a server role that cannot use schema app", async () => {
      await sql
        .begin(async (tx) => {
          await tx.unsafe(`CREATE ROLE courtside_test_service NOLOGIN BYPASSRLS;
            GRANT ALL ON ALL TABLES IN SCHEMA public TO courtside_test_service;
            SET LOCAL ROLE courtside_test_service`);
          await expect(tx.savepoint((sp) => sp`INSERT INTO division_player
            VALUES ('d1000000-0000-4000-8000-000000000001', ${P(13)})`)).rejects.toThrow(/does not fit/);
          await tx`INSERT INTO division_player VALUES ('d1000000-0000-4000-8000-000000000001', ${P(11)})`;
          throw new Error("rollback");
        })
        .catch((e) => {
          if (e.message !== "rollback") throw e;
        });
    });

    it("keeps the matchmaking city in step with the profile", async () => {
      await sql
        .begin(async (tx) => {
          await tx`UPDATE player_profile SET city_id = NULL WHERE user_id = ${P(1)}`;
          const rows = await tx`SELECT city_id FROM player_rating WHERE player_id = ${P(1)}`;
          expect(rows.map((r) => r.city_id)).toEqual([null, null]);
          throw new Error("rollback");
        })
        .catch((e) => {
          if (e.message !== "rollback") throw e;
        });
    });
  });

  describe("indexes serve the main queries", () => {
    const city = "c0000000-0000-4000-8000-000000000001";
    it.each([
      ["court_availability_club_time_idx", `SELECT * FROM court_availability
        WHERE club_id = 'c1000000-0000-4000-8000-000000000001' AND status = 'open' AND starts_at > now() ORDER BY starts_at`],
      ["player_rating_matchmaking_idx", `SELECT * FROM player_rating
        WHERE city_id = '${city}' AND format = 'singles' AND rating BETWEEN 1300 AND 1400`],
      ["standing_division_rank_idx", `SELECT * FROM standing
        WHERE division_id = 'd1000000-0000-4000-8000-000000000001' ORDER BY points DESC`],
      ["gauntlet_post_city_level_idx", `SELECT * FROM gauntlet_post
        WHERE city_id = '${city}' AND status = 'open' AND level_min <= 3.5 AND level_max >= 3.5`],
      ["follow_pkey", `SELECT followee_id FROM follow WHERE follower_id = '${P(2)}'`],
      ["feed_post_author_idx", `SELECT * FROM feed_post WHERE author_id = '${P(1)}' ORDER BY created_at DESC LIMIT 20`],
    ])("%s", async (index, query) => {
      const plan = await sql.begin(async (tx) => {
        await tx`SET LOCAL enable_seqscan = off`;
        return tx.unsafe(`EXPLAIN ${query}`);
      });
      expect(plan.map((r) => r["QUERY PLAN"]).join("\n")).toContain(index);
    });
  });
});
