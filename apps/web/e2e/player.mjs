// End-to-end check of the Player App in a real browser (Playwright).
//
// Run against a running server (dev or `next start`) whose AUTH_URL matches BASE:
//   BASE=http://localhost:3000 node e2e/player.mjs /tmp/courtside-shots
// It seeds a test coach, makes real Anthropic and Stripe (test mode) calls, and cleans up after itself.
import { chromium } from "playwright";
import postgres from "postgres";

process.loadEnvFile(".env.local");
const sql = postgres(process.env.DATABASE_URL, { prepare: false });
const BASE = process.env.BASE ?? "http://localhost:3000";
const SHOTS = process.argv[2];
const stamp = Date.now();
const email = `player+${stamp}@example.com`;
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);

// --- Seed a coach near the player, with open availability, one free class and one paid class ---
const coachId = `e2e-coach-${stamp}`;
const freeCode = `F${String(stamp).slice(-5)}`;
const paidCode = `P${String(stamp).slice(-5)}`;
await sql`insert into "user" (id, name, email) values (${coachId}, 'E2E Coach', ${`coach+${stamp}@example.com`})`;
await sql`insert into coach_profile (user_id, display_name, city, timezone, bio, hourly_rate_cents, lat, lng, certifications)
  values (${coachId}, 'Jordan Vega', 'Arlington Heights, IL', 'America/Chicago', 'Former D1 player. Footwork first.', 8000, 42.0884, -87.9806, ${sql.json([{ body: "USPTA", detail: "Elite" }])})`;
for (let d = 0; d < 7; d++) await sql`insert into availability_slot (coach_id, day_of_week, start_time, end_time) values (${coachId}, ${d}, '06:00', '22:00')`;
await sql`insert into coach_class (coach_id, name, location, days_of_week, start_time, duration_minutes, starts_on, player_cap, price_per_session_cents, join_code)
  values (${coachId}, 'Free Drop-in Drills', 'Recreation Park Courts', ${[0, 1, 2, 3, 4, 5, 6]}, '23:30', 30, '2026-01-01', 2, 0, ${freeCode})`;
await sql`insert into coach_class (coach_id, name, location, days_of_week, start_time, duration_minutes, starts_on, player_cap, price_per_session_cents, join_code)
  values (${coachId}, 'Cardio Tennis', 'Recreation Park Courts', ${[0, 1, 2, 3, 4, 5, 6]}, '23:30', 60, '2026-01-01', 8, 2500, ${paidCode})`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ colorScheme: "light", viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
page.on("pageerror", (e) => consoleErrors.push(String(e)));

const waitUrl = async (url, timeout = 20000) => {
  const src = url instanceof RegExp ? url.source : url;
  await page.waitForFunction((s) => new RegExp(s).test(location.href), src, { timeout });
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(400);
};
const text = () => page.locator("main:visible").innerText();
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

let playerId;
try {
  // 1. Signed-out players go to sign-in, and come back to the Player App
  await page.goto(`${BASE}/home`);
  await waitUrl(/\/login\?next=%2Fhome|\/login\?next=\/home/);
  check("signed-out /home redirects to /login?next=/home", true);
  check("Google sign-in offered", await page.getByRole("button", { name: "Continue with Google" }).isVisible());

  // Sign in with a database session (the email-link flow itself is covered by e2e/coach.mjs).
  const userId = `e2e-player-${stamp}`;
  const token = `e2e-${stamp}-${Math.random().toString(36).slice(2)}`;
  await sql`insert into "user" (id, name, email, "emailVerified") values (${userId}, null, ${email}, now())`;
  await sql`insert into session ("sessionToken", "userId", expires) values (${token}, ${userId}, now() + interval '1 day')`;
  await ctx.addCookies([{ name: "authjs.session-token", value: token, url: BASE, httpOnly: true, sameSite: "Lax" }]);
  await page.goto(`${BASE}/home`);
  await waitUrl(/\/welcome/);
  check("new player lands on /welcome", true);

  // 2. Stepped Player Card
  await page.getByRole("button", { name: "Next" }).click();
  check("step 1 blocks without a name", (await page.locator("#displayName").evaluate((el) => !el.validity.valid)));
  await page.fill("#displayName", "Alex Kim");
  await page.fill("#utr", "6.25");
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator("label.chip", { hasText: "Right" }).click();
  await page.locator("label.chip", { hasText: "Two-handed" }).click();
  await page.locator("label.chip", { hasText: "Hard" }).click();
  await shot("01-welcome-step2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.fill("#homeLocation", "Arlington Heights, IL");
  await page.waitForFunction(() => document.querySelector("#timezone")?.value);
  await page.getByRole("button", { name: "Create my Player Card" }).click();
  await waitUrl(/\/home$/);
  [{ user_id: playerId }] = await sql`select user_id from player_profile p join "user" u on u.id = p.user_id where u.email = ${email}`;
  const [geo] = await sql`select lat, lng from player_profile where user_id = ${playerId}`;
  check("Player Card saved and home location geocoded", geo.lat !== null, `${geo.lat?.toFixed(3)}, ${geo.lng?.toFixed(3)}`);

  // 3. Home dashboard
  let t = await text();
  check("home greets the player", /Good (morning|afternoon|evening), Alex/.test(t));
  check("Qualis shows 3 AI analyses left", /AI analyses\s*3/i.test(t));
  check("weather locked on Qualis", t.includes("come with Masters and Grand Slam"));
  check("UTR in the sidebar uses mono", (await page.locator("aside .font-mono", { hasText: "6.25" }).count()) === 1);
  await shot("02-home-qualis");

  // 4. Book: nearby coach, lesson blocked without payouts
  await page.getByRole("link", { name: "Book", exact: true }).first().click();
  await waitUrl(/\/book$/);
  t = await text();
  check("seeded coach listed with distance", t.includes("Jordan Vega") && / mi/.test(t));
  await shot("03-book");
  await page.getByRole("link", { name: /Jordan Vega/ }).click();
  await waitUrl(/\/book\/coach\//);
  t = await text();
  check("coach page shows quote with 8% fee", t.includes("Courtside booking fee") && t.includes("$6.40"));
  await page.locator("label.chip").first().click();
  await shot("04-coach");
  await page.getByRole("button", { name: /^Pay / }).click();
  await page.getByText("isn’t taking payments yet").waitFor({ timeout: 10000 });
  check("lesson with an unconnected coach is refused", true);

  // 5. Join a free class by code and book a session
  await page.goto(`${BASE}/book`);
  await waitUrl(/\/book$/);
  await page.fill("#code", "nope12");
  await page.getByRole("button", { name: "Find" }).click();
  await page.getByText("No class has that code").waitFor();
  check("unknown class code shows an error", true);
  await page.fill("#code", freeCode.toLowerCase());
  await page.getByRole("button", { name: "Find" }).click();
  await waitUrl(new RegExp(`/book/class/${freeCode}`));
  check("class code opens the class", (await text()).includes("Free Drop-in Drills"));
  await page.locator("label.chip").first().click();
  await page.getByRole("button", { name: "Book free session" }).click();
  await waitUrl(/\/book\/confirmed/);
  check("free class session booked", (await text()).includes("You’re booked"));
  await shot("05-confirmed");
  await page.goto(`${BASE}/book/class/${freeCode}`);
  await waitUrl(/\/book\/class\//);
  check("booked session shows as booked", (await page.locator("label.chip").first().innerText()).includes("booked"));
  await page.goto(`${BASE}/home`);
  await waitUrl(/\/home$/);
  check("home lists the upcoming class", (await text()).includes("Free Drop-in Drills"));

  // 6. Paid class needs the coach's payouts too
  await page.goto(`${BASE}/book/class/${paidCode}`);
  await waitUrl(/\/book\/class\//);
  await page.locator("label.chip").first().click();
  await page.getByRole("button", { name: /^Pay / }).click();
  await page.getByText("isn’t taking payments yet").waitFor({ timeout: 10000 });
  check("paid class with an unconnected coach is refused", true);

  // 7. AI Coach: chat, drill, workout use the 3 Qualis analyses; the 4th is blocked
  await page.goto(`${BASE}/ai-coach`);
  await waitUrl(/\/ai-coach$/);
  await page.fill("#message", "Give me one quick tip for a better split step.");
  await page.getByRole("button", { name: "Send" }).click();
  const answer = page.locator("ul li.self-start:not([aria-live])").first();
  await answer.waitFor({ timeout: 90000 });
  const reply = await answer.innerText();
  check("AI Coach replies", reply.length > 20, reply.slice(0, 60).replace(/\n/g, " "));
  await shot("06-ai-chat");

  await page.goto(`${BASE}/ai-coach/drills`);
  await waitUrl(/\/ai-coach\/drills/);
  await page.fill("#focus", "Backhand consistency under pressure");
  await page.getByRole("button", { name: "Generate drill" }).click();
  await waitUrl(/drills\?drill=/, 120000);
  check("drill generated with a court diagram", (await page.locator("svg[aria-label^='Court diagram']").count()) === 1);
  check("drill has steps", (await page.locator("ol li").count()) >= 3);
  await shot("07-drill");

  await page.goto(`${BASE}/ai-coach/workouts`);
  await waitUrl(/\/ai-coach\/workouts/);
  await page.fill("#equipment", "Resistance bands, two 20 lb dumbbells, agility ladder");
  await page.getByRole("button", { name: "Build my plan" }).click();
  await page.getByText("3-day plan from").waitFor({ timeout: 120000 });
  check("3-day workout plan generated", (await page.locator("ol > li.panel").count()) === 3);
  await shot("08-workouts");

  await page.goto(`${BASE}/ai-coach`);
  await waitUrl(/\/ai-coach$/);
  await page.fill("#message", "One more question?");
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByText("used your 3 AI analyses").waitFor({ timeout: 15000 });
  check("4th AI analysis blocked on Qualis", true);
  const [{ n }] = await sql`select count(*)::int n from ai_usage where player_id = ${playerId}`;
  check("server recorded exactly 3 analyses", n === 3, `${n}`);

  // 8. Profile: bag
  await page.goto(`${BASE}/profile`);
  await waitUrl(/\/profile$/);
  await page.fill("#racket", "Babolat Pure Aero 98");
  await page.fill("#strings", "RPM Blast 17");
  await page.fill("#mainsLbs", "52");
  await page.fill("#crossesLbs", "50");
  await page.fill("#strungOn", "2026-08-01");
  await page.getByRole("button", { name: "Add to bag" }).click();
  await page.getByText("time to restring").waitFor();
  check("racket added with restring reminder", true);
  await shot("09-profile");

  // 9. Membership: buy Masters with a Stripe test card
  await page.goto(`${BASE}/profile/membership`);
  await waitUrl(/\/profile\/membership/);
  await shot("10-membership");
  await page.getByRole("button", { name: "Get Masters" }).click();
  await waitUrl(/checkout\.stripe\.com/, 30000);
  check("Masters goes to Stripe Checkout", true);
  // Checkout's card form sits behind a bot check, so pay through Stripe's API with a test card instead,
  // then let the app read the subscription back from Stripe.
  const { default: Stripe } = await import("stripe");
  const st = new Stripe(process.env.STRIPE_SECRET_KEY.trim());
  const [{ stripe_customer_id: customer }] = await sql`select stripe_customer_id from player_profile where user_id = ${playerId}`;
  const pm = await st.paymentMethods.attach("pm_card_visa", { customer });
  const [price] = (await st.prices.list({ lookup_keys: ["courtside_masters_month"], limit: 1 })).data;
  const sub = await st.subscriptions.create({ customer, items: [{ price: price.id }], default_payment_method: pm.id, metadata: { userId: playerId } });
  await sql`update player_profile set stripe_subscription_id = ${sub.id} where user_id = ${playerId}`;
  await page.goto(`${BASE}/profile/membership`);
  await waitUrl(/\/profile\/membership/);
  const [tier] = await sql`select tier, subscription_status from player_profile where user_id = ${playerId}`;
  check("subscription applied: tier is masters", tier.tier === "masters", tier.subscription_status);
  check("membership page shows Masters", (await page.locator("h1:visible").innerText()).includes("Masters"));
  check("saved card listed", (await text()).includes("4242"));

  // 10. Masters unlocks weather on Home
  await page.goto(`${BASE}/home`);
  await waitUrl(/\/home$/);
  t = await text();
  check("weather unlocked on Masters", !t.includes("come with Masters and Grand Slam") && /°/.test(t));
  check("Masters shows unlimited analyses", t.includes("∞"));
  await shot("11-home-masters");

  // 11. Night Session and phone layout
  const dark = await browser.newPage({ colorScheme: "dark", viewport: { width: 1280, height: 900 } });
  await dark.context().addCookies(await ctx.cookies());
  await dark.goto(`${BASE}/home`);
  await dark.waitForTimeout(2500);
  const bg = await dark.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check("Night Session background", bg === "rgb(17, 19, 21)", bg);
  await dark.screenshot({ path: `${SHOTS}/12-home-dark.png`, fullPage: true });
  await dark.goto(`${BASE}/ai-coach/drills`);
  await dark.waitForTimeout(2500);
  await dark.screenshot({ path: `${SHOTS}/13-drill-dark.png`, fullPage: true });
  await dark.close();

  const phone = await browser.newPage({ colorScheme: "light", viewport: { width: 390, height: 844 } });
  await phone.context().addCookies(await ctx.cookies());
  await phone.goto(`${BASE}/home`);
  await phone.waitForTimeout(2500);
  check("phone shows bottom tabs", await phone.locator("nav.fixed").isVisible());
  check("phone hides sidebar", !(await phone.locator("aside").isVisible()));
  await phone.screenshot({ path: `${SHOTS}/14-home-phone.png`, fullPage: true });
  await phone.close();

  check("no browser console errors", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
} catch (e) {
  check("run finished", false, String(e).split("\n")[0]);
  await shot("zz-failure").catch(() => {});
} finally {
  await browser.close();
  // Cleanup: cancel the test subscription, then delete test rows.
  if (playerId) {
    const [p] = await sql`select stripe_subscription_id from player_profile where user_id = ${playerId}`;
    if (p?.stripe_subscription_id && process.env.STRIPE_SECRET_KEY) {
      const { default: Stripe } = await import("stripe");
      await new Stripe(process.env.STRIPE_SECRET_KEY.trim()).subscriptions.cancel(p.stripe_subscription_id).catch(() => {});
    }
  }
  await sql`delete from "user" where email in (${email}, ${`coach+${stamp}@example.com`})`;
  await sql.end();
  console.log(results.join("\n"));
  console.log(`\n${results.filter((r) => r.startsWith("PASS")).length}/${results.length} passed`);
}
