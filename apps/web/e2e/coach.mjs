// End-to-end check of the thin Coach Portal in a real browser (Playwright).
//
// Run against the dev server with its output saved to a log, because sign-in links
// are printed there when AUTH_RESEND_KEY is empty:
//   npm run dev > /tmp/courtside-dev.log 2>&1 &
//   npm run test:e2e -- /tmp/courtside-dev.log /tmp/courtside-shots
// The second argument is a folder for screenshots.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const LOG = process.argv[2];
const SHOTS = process.argv[3];
const email = `coach+${Date.now()}@example.com`;
const results = [];
const check = (name, ok, extra = "") => {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);
};

const browser = await chromium.launch();
const page = await browser.newPage({ colorScheme: "light", viewport: { width: 1200, height: 900 } });
const consoleErrors = [];
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
page.on("pageerror", (e) => consoleErrors.push(String(e)));

const waitUrl = async (p, url) => {
  // Works for both full loads and Next's client-side navigations (history.pushState).
  const src = url instanceof RegExp ? url.source : `^${url.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}$`;
  await p.waitForFunction((s) => new RegExp(s).test(location.href), src, { timeout: 15000 });
  await p.waitForLoadState("domcontentloaded");
  await p.waitForTimeout(300); // let the streamed content render
};

try {
  // 1. Protected page sends signed-out users to /login
  await page.goto(`${BASE}/coach`);
  await waitUrl(page, /\/login/);
  check("signed-out /coach redirects to /login", page.url().includes("/login"));

  // 2. Request a magic link, then read it from the server log (dev fallback)
  await page.fill("#email", email);
  await page.click("button[type=submit]");
  await waitUrl(page, /check-email/);
  check("magic link requested", true);
  await page.waitForTimeout(500);
  const log = readFileSync(LOG, "utf8");
  const link = [...log.matchAll(new RegExp(`Sign-in link for ${email.replace(/[+.]/g, "\\$&")}:\\n(\\S+)`, "g"))].pop()?.[1];
  check("sign-in link printed to server log", !!link);

  // 3. Following the link signs in and lands on onboarding (no profile yet)
  await page.goto(link);
  await waitUrl(page, /\/coach\/onboarding/);
  check("new coach lands on onboarding", true);
  await page.waitForFunction(() => document.querySelector("#timezone")?.value);
  const tz = await page.inputValue("#timezone");
  check("timezone pre-filled from browser", !!tz, tz);

  // 4. Validation error keeps typed values
  await page.fill("#displayName", "Sam Rivera");
  await page.fill("#city", "Arlington Heights, IL");
  await page.fill("#hourlyRate", "eighty");
  await page.check("input[name=cert_USPTA]");
  await page.fill("input[name=cert_USPTA_detail]", "Elite Professional");
  await page.fill("#bio", "Former D1 player.");
  await page.click("text=Create profile");
  await page.waitForSelector(".field-error");
  check("bad hourly rate shows an error", true);
  check("typed values survive the error", (await page.inputValue("#displayName")) === "Sam Rivera" && (await page.inputValue("#bio")) === "Former D1 player.");

  // 5. Fix and submit -> dashboard
  await page.fill("#hourlyRate", "80");
  await page.click("text=Create profile");
  await waitUrl(page, `${BASE}/coach`);
  check("profile created, dashboard shown", (await page.textContent("h1"))?.includes("Hi, Sam"));
  await page.screenshot({ path: `${SHOTS}/dashboard-day.png`, fullPage: true });

  // 6. Create a class that meets every day, so it shows on today's dashboard
  await page.goto(`${BASE}/coach/schedule/classes/new`);
  await page.fill("#name", "Cardio Clinic");
  await page.fill("#location", "Court 3");
  for (let d = 0; d < 7; d++) await page.check(`input[name=daysOfWeek][value="${d}"]`);
  await page.fill("#startTime", "18:00");
  await page.fill("#durationMinutes", "90");
  await page.fill("#startsOn", "2026-01-01");
  await page.fill("#playerCap", "8");
  await page.fill("#pricePerSession", "35");
  await page.click("text=Create class");
  await waitUrl(page, `${BASE}/coach/schedule`);
  const sched = await page.textContent("main, body");
  check("class listed on schedule", sched.includes("Cardio Clinic") && sched.includes("$35.00"));

  // 7. Add 1-on-1 availability
  await page.selectOption("#dayOfWeek", "1");
  await page.fill("#slotStart", "09:00");
  await page.fill("#slotEnd", "12:00");
  await page.click("text=Add hours");
  await page.waitForSelector("text=9:00 AM–12:00 PM");
  check("availability added to week view", true);

  // 8. Bad availability is rejected
  await page.fill("#slotStart", "12:00");
  await page.fill("#slotEnd", "11:00");
  await page.click("text=Add hours");
  await page.waitForSelector("text=End time must be after start time");
  check("end-before-start availability rejected", true);
  await page.screenshot({ path: `${SHOTS}/schedule-day.png`, fullPage: true });

  // 9. Today's dashboard shows the class
  await page.goto(`${BASE}/coach`);
  check("dashboard shows today's class", (await page.textContent("body")).includes("Cardio Clinic"));

  // 10. Edit the class
  await page.click("text=Cardio Clinic");
  await waitUrl(page, /classes\/[0-9a-f-]{36}/);
  await page.fill("#playerCap", "10");
  await page.click("text=Save class");
  await waitUrl(page, `${BASE}/coach/schedule`);
  check("class edit saved", (await page.textContent("body")).includes("cap 10"));

  // 11. Bad class id -> 404, not a crash
  const r = await page.goto(`${BASE}/coach/schedule/classes/not-a-uuid`);
  // Streaming sends 200 before notFound() runs; Next then renders its not-found screen.
  await page.waitForTimeout(500);
  check("bad class id shows not-found screen", (await page.textContent("body")).includes("could not be found"), String(r.status()));

  // 12. Earnings & Profile
  await page.goto(`${BASE}/coach/account`);
  const acct = await page.textContent("body");
  check("account shows Starter 10% commission", acct.includes("Starter Coach") && acct.includes("10%"));
  check("account shows payouts not configured (no Stripe key)", acct.includes("configured yet"));
  await page.fill("#bio", "Former D1 player. USPTA Elite.");
  await page.click("text=Save profile");
  await page.waitForSelector("text=Profile saved.");
  check("profile edit saved", true);

  // 13. Delete the class
  await page.goto(`${BASE}/coach/schedule`);
  await page.click("text=Cardio Clinic >> nth=-1");
  await page.click("text=Delete class");
  await waitUrl(page, `${BASE}/coach/schedule`);
  check("class deleted", (await page.textContent("body")).includes("No classes yet."));

  // 14. Night Session screenshot
  const dark = await browser.newPage({ colorScheme: "dark", viewport: { width: 1200, height: 900 } });
  await dark.context().addCookies(await page.context().cookies());
  await dark.goto(`${BASE}/coach/account`);
  await dark.screenshot({ path: `${SHOTS}/account-night.png`, fullPage: true });

  // 15. Sign out
  await page.click("text=Sign out");
  await waitUrl(page, /\/login/);
  await page.goto(`${BASE}/coach`);
  await waitUrl(page, /\/login/);
  check("signed out and blocked again", true);
} catch (e) {
  check("run completed", false, String(e).split("\n")[0] + " at " + page.url());
  await page.screenshot({ path: `${SHOTS}/failure.png`, fullPage: true });
}
check("no browser console errors", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
await browser.close();
console.log(results.join("\n"));
