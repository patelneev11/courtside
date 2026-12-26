// Checks the frontend-only screens (sample data) render for each tier, with the right locks.
//   BASE=http://localhost:3100 node e2e/screens.mjs /tmp/shots
// Seeds a player and a coach, and deletes them afterwards. No external API calls.
import { chromium } from "playwright";
import postgres from "postgres";

process.loadEnvFile(".env.local");
const sql = postgres(process.env.DATABASE_URL, { prepare: false });
const BASE = process.env.BASE ?? "http://localhost:3000";
const SHOTS = process.argv[2];
const stamp = Date.now();
const userId = `e2e-screens-${stamp}`;
const coachId = `e2e-screens-coach-${stamp}`;
const token = `e2e-${stamp}-${Math.random().toString(36).slice(2)}`;
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);

await sql`insert into "user" (id, email, "emailVerified") values (${userId}, ${`screens+${stamp}@example.com`}, now()), (${coachId}, ${`screens-coach+${stamp}@example.com`}, now())`;
await sql`insert into player_profile (user_id, display_name, utr, dominant_hand, backhand, preferred_surface, home_location, lat, lng, radius_miles, timezone)
  values (${userId}, 'Alex Kim', 6.25, 'right', 'two-handed', 'hard', 'Arlington Heights, IL', 42.0884, -87.9806, 15, 'America/Chicago')`;
await sql`insert into coach_profile (user_id, display_name, city, timezone, bio, hourly_rate_cents, lat, lng, certifications)
  values (${coachId}, 'Jordan Vega', 'Arlington Heights, IL', 'America/Chicago', 'Footwork first.', 8000, 42.0884, -87.9806, ${sql.json([])})`;
await sql`insert into session ("sessionToken", "userId", expires) values (${token}, ${userId}, now() + interval '1 day')`;
const setTier = (tier) => sql`update player_profile set tier = ${tier} where user_id = ${userId}`;

const browser = await chromium.launch();
const errors = [];
async function newPage(opts) {
  const ctx = await browser.newContext(opts);
  await ctx.addCookies([{ name: "authjs.session-token", value: token, url: BASE, httpOnly: true, sameSite: "Lax" }]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return page;
}
const text = (page) => page.locator("main:visible").innerText();
async function visit(page, path, expect, shot) {
  const res = await page.goto(`${BASE}${path}`);
  await page.waitForLoadState("networkidle");
  const t = await text(page);
  const missing = expect.filter((e) => !t.toLowerCase().includes(e.toLowerCase()));
  check(`${path} shows ${expect.join(" / ")}`, res.ok() && missing.length === 0, missing.length ? `missing: ${missing.join(", ")}` : `HTTP ${res.status()}`);
  if (SHOTS && shot) await page.screenshot({ path: `${SHOTS}/${shot}.png`, fullPage: true });
  return t;
}

try {
  const light = await newPage({ colorScheme: "light", viewport: { width: 1280, height: 900 } });

  // Qualis: locks
  await setTier("qualis");
  await visit(light, "/analytics", ["See plans", "Masters"], "q-analytics");
  await visit(light, "/analytics/line-calling", ["Grand Slam"]);
  await visit(light, "/analytics/playstyle", ["See plans"]);
  await visit(light, "/ai-coach", ["Text your AI Coach", "See plans"]);
  const qc = await visit(light, "/profile/connections", ["Strava", "Masters", "Grand Slam"], "q-connections");
  check("Qualis: calendar locked to Grand Slam", /Google Calendar[\s\S]*Grand Slam/.test(qc));

  // Grand Slam: everything open
  await setTier("grandSlam");
  await visit(light, "/challenge", ["Strava Challenge", "Matchmaking", "Full ladder", "Invite"], "gs-challenge");
  await visit(light, "/challenge/ladder", ["Leaderboard", "Report a score", "You"], "gs-ladder");
  await visit(light, "/analytics", ["Heart rate", "Recovery", "Sleep, last 14 days", "Strava"], "gs-analytics");
  await visit(light, "/analytics/line-calling", ["Set up on court", "Challenge", "OUT"], "gs-line-calling");
  await visit(light, "/analytics/playstyle", ["Aggressive Baseliner", "Shot mix"], "gs-playstyle");
  await visit(light, "/analytics/swing", ["Unit turn", "Contact", "Follow-through"], "gs-swing");
  await light.getByRole("button", { name: "Follow-through" }).click();
  check("swing HUD switches phase", (await text(light)).includes("Shoulders -64°"));
  await visit(light, "/ai-coach", ["Text your AI Coach", "Second serve"]);
  await visit(light, "/messages", ["Your coaches"], "gs-messages");
  await light.locator("main:visible a[href^='/messages/']").first().click();
  await light.waitForURL(/\/messages\/.+/);
  await light.getByText("Feedback summary").waitFor();
  const th = await text(light);
  check("thread shows summary, pinned and homework", ["Feedback summary", "Pinned to improve", "Homework"].every((s) => th.includes(s)));
  await light.fill("#text", "See you Saturday");
  await light.getByRole("button", { name: "Send" }).click();
  await light.getByText("isn’t connected yet").waitFor({ timeout: 10000 });
  check("stub form replies 'not connected yet'", true);
  if (SHOTS) await light.screenshot({ path: `${SHOTS}/gs-thread.png`, fullPage: true });
  await visit(light, `/book/coach/${coachId}`, ["Reviews", "verified reviews", "Message Jordan"], "gs-coach");
  await visit(light, "/profile/connections", ["Apple Calendar", "Notifications"]);
  await visit(light, "/profile", ["Connected apps"]);
  await visit(light, "/home", ["Messages"]);
  await visit(light, "/book/courts", ["Sample data"]);

  // Dark mode and phone
  const dark = await newPage({ colorScheme: "dark", viewport: { width: 1280, height: 900 } });
  for (const p of ["/challenge", "/analytics", "/analytics/swing", "/profile/connections"]) await visit(dark, p, ["Sample data"], `dark${p.replaceAll("/", "-")}`);
  const phone = await newPage({ colorScheme: "light", viewport: { width: 390, height: 844 }, isMobile: true });
  for (const p of ["/challenge", "/challenge/ladder", "/analytics", "/messages/th1"]) {
    await visit(phone, p, ["Sample data"], `phone${p.replaceAll("/", "-")}`);
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`phone ${p} has no sideways scroll`, overflow <= 1, `${overflow}px`);
  }
  await visit(light, "/book/gear?q=zzz", ["No gear matches your search"]);
  await visit(phone, `/book/coach/${coachId}`, ["Book a 1-on-1 lesson"]);
  const coachOverflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("phone coach page has no sideways scroll", coachOverflow <= 1, `${coachOverflow}px`);

  // Tablet: icon rail instead of the bottom bar
  const tablet = await newPage({ colorScheme: "light", viewport: { width: 820, height: 1180 } });
  for (const p of ["/home", "/book", "/challenge", "/ai-coach", "/analytics", "/profile"]) {
    await tablet.goto(`${BASE}${p}`);
    await tablet.waitForLoadState("networkidle");
    const overflow = await tablet.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const rail = await tablet.locator("aside:visible").boundingBox();
    check(`tablet ${p} has the rail and no sideways scroll`, overflow <= 1 && rail?.width === 80, `${overflow}px, rail ${rail?.width}px`);
  }
  check("no browser errors", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  check("run finished", false, String(e).slice(0, 300));
} finally {
  await browser.close();
  await sql`delete from session where "sessionToken" = ${token}`;
  await sql`delete from "user" where id in (${userId}, ${coachId})`;
  await sql.end();
  console.log(results.join("\n"));
  console.log(`\n${results.filter((r) => r.startsWith("PASS")).length}/${results.length} passed`);
  process.exitCode = results.some((r) => r.startsWith("FAIL")) ? 1 : 0;
}
