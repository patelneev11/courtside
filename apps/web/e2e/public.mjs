// Checks the public coach and club pages in a real browser, signed out (Playwright).
//   BASE=http://localhost:3100 node e2e/public.mjs /tmp/shots
// Seeds test coaches and deletes them afterwards. No external API calls.
import { chromium } from "playwright";
import postgres from "postgres";

process.loadEnvFile(".env.local");
const sql = postgres(process.env.DATABASE_URL, { prepare: false });
const BASE = process.env.BASE ?? "http://localhost:3000";
const SHOTS = process.argv[2];
const stamp = Date.now();
const fullId = `e2e-public-full-${stamp}`;
const emptyId = `e2e-public-empty-${stamp}`;
const brokenId = `e2e-public-broken-${stamp}`;
const joinCode = `Q${String(stamp).slice(-5)}`;
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);

const PRIVATE = [`private+${stamp}@example.com`, `acct_private_${stamp}`, joinCode, "42.0884123", "tourPro", "Ended Clinic"];

for (const [id, email] of [[fullId, PRIVATE[0]], [emptyId, `empty+${stamp}@example.com`], [brokenId, `broken+${stamp}@example.com`]]) {
  await sql`insert into "user" (id, email) values (${id}, ${email})`;
}
await sql`insert into coach_profile (user_id, display_name, city, timezone, bio, playing_background, hourly_rate_cents, certifications, tier, stripe_account_id, lat, lng)
  values (${fullId}, 'Jordan Vega', 'Arlington Heights, IL', 'America/Chicago', 'Footwork first. I coach 3.0 to 4.5 players who want to move better and compete.', 'Four years of D1 college tennis.', 8000,
  ${sql.json([{ body: "USPTA", detail: "Elite" }, { body: "PTR", detail: "" }])}, 'tourPro', ${PRIVATE[1]}, 42.0884123, -87.9806)`;
await sql`insert into coach_class (coach_id, name, description, location, days_of_week, start_time, duration_minutes, starts_on, ends_on, player_cap, price_per_session_cents, join_code)
  values (${fullId}, 'Cardio Tennis', 'High-energy drills for all levels.', 'Recreation Park Courts', ${[2, 4]}, '18:00', 60, '2026-01-01', null, 8, 2500, ${joinCode}),
  (${fullId}, 'Ended Clinic', '', 'Recreation Park Courts', ${[1]}, '09:00', 60, '2020-01-01', '2020-02-01', 8, 2500, ${`Z${joinCode}`})`;
await sql`insert into coach_profile (user_id, display_name, city, timezone, hourly_rate_cents) values (${emptyId}, 'Sam Lee', 'Palatine, IL', 'America/Chicago', 6000)`;
// An impossible timezone makes the page throw, which shows the error state.
await sql`insert into coach_profile (user_id, display_name, city, timezone, hourly_rate_cents) values (${brokenId}, 'Broken Coach', 'Palatine, IL', 'Not/AZone', 6000)`;

const browser = await chromium.launch();
const sizes = { phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1280, height: 900 } };
const pages = { coach: `/coaches/${fullId}`, "coach-empty": `/coaches/${emptyId}`, club: "/clubs/c1", "not-found": "/coaches/nobody", error: `/coaches/${brokenId}` };
const expected = {
  coach: ["Jordan Vega", "USPTA · Elite", "Playing background", "Cardio Tennis", "$25.00", "Sign in to book"],
  "coach-empty": ["Sam Lee", "hasn’t added a bio yet", "No group classes right now", "Sign in to book"],
  club: ["Forest View Racquet Club", "Sample data", "Indoor", "Sign in to book"],
  "not-found": ["Page not found"],
  error: ["We couldn’t load this page", "Try again"],
};

try {
  for (const scheme of ["light", "dark"]) {
    for (const [size, viewport] of Object.entries(sizes)) {
      const ctx = await browser.newContext({ colorScheme: scheme, viewport, isMobile: size === "phone" });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      const shot = (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}-${size}-${scheme}.png`, fullPage: true });

      for (const [name, path] of Object.entries(pages)) {
        errors.length = 0;
        await page.goto(`${BASE}${path}`);
        await page.waitForLoadState("networkidle");
        const text = (await page.locator("main:visible").innerText()).toLowerCase();
        const missing = expected[name].filter((e) => !text.includes(e.toLowerCase()));
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        check(`${scheme} ${size} ${name}`, missing.length === 0 && overflow <= 1, missing.length ? `missing: ${missing.join(", ")}` : overflow > 1 ? `${overflow}px sideways scroll` : "");
        if (name !== "error" && errors.length) check(`${scheme} ${size} ${name} has no browser errors`, false, errors[0]);
        await shot(name);
      }

      // Loading state: hold a table lock so the query waits.
      await sql.begin(async (tx) => {
        await tx`lock table coach_profile in access exclusive mode`;
        await page.goto(`${BASE}${pages.coach}`, { waitUntil: "commit" });
        await page.getByLabel("Loading").waitFor({ timeout: 10000 });
        await shot("loading");
      });
      check(`${scheme} ${size} loading skeleton`, true);
      await ctx.close();
    }
  }

  // What search engines and anyone reading the source get.
  for (const [name, path, title] of [["coach", pages.coach, "Jordan Vega, tennis coach in Arlington Heights, IL"], ["club", pages.club, "Forest View Racquet Club"]]) {
    const res = await fetch(`${BASE}${path}`, { headers: { "user-agent": "Googlebot" } });
    const html = await res.text();
    check(`${name} is in the server HTML`, res.status === 200 && html.includes(`<title>${title}`) && html.includes("Sign in to book"), `HTTP ${res.status}`);
    const leaked = PRIVATE.filter((p) => html.includes(p));
    check(`${name} HTML has no private data`, leaked.length === 0, leaked.join(", "));
    check(`${name} indexing`, html.includes('content="noindex') === (name === "club"));
  }
  for (const path of [pages["not-found"], "/clubs/nope"]) {
    const html = await (await fetch(`${BASE}${path}`)).text();
    check(`${path} is noindex`, html.includes('content="noindex'));
  }

  // Signing in from a coach page comes back to booking that coach.
  const page = await browser.newPage();
  await page.goto(`${BASE}${pages.coach}`);
  await page.getByRole("link", { name: "Sign in to book" }).click();
  await page.waitForURL(/\/login\?next=/);
  check("sign-in keeps the coach to book", new URL(page.url()).searchParams.get("next") === `/book/coach/${fullId}`);
} catch (e) {
  check("run finished", false, String(e).slice(0, 300));
} finally {
  await browser.close();
  await sql`delete from "user" where id in (${fullId}, ${emptyId}, ${brokenId})`;
  await sql.end();
  console.log(results.join("\n"));
  console.log(`\n${results.filter((r) => r.startsWith("PASS")).length}/${results.length} passed`);
  process.exitCode = results.some((r) => r.startsWith("FAIL")) ? 1 : 0;
}
