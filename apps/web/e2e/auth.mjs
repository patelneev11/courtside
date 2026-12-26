// Sign-up and roles in a real browser (Playwright): web sign-up, then the phone app's PKCE sign-in.
//
// Run like coach.mjs, against the dev server with its output saved to a log (AUTH_RESEND_KEY empty):
//   npm run dev > /tmp/courtside-dev.log 2>&1 &
//   npm run test:e2e:auth -- /tmp/courtside-dev.log /tmp/courtside-shots
import { chromium } from "playwright";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const [LOG, SHOTS] = process.argv.slice(2);
const email = `signup+${Date.now()}@example.com`;
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);

const verifier = randomBytes(32).toString("base64url");
const request = new URLSearchParams({
  redirect_uri: "courtside://auth",
  code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  code_challenge_method: "S256",
  state: "e2e-state",
});

const browser = await chromium.launch();
const page = await browser.newPage({ colorScheme: "light", viewport: { width: 390, height: 844 } });
// Chromium can't open courtside://, so read the redirect the app would receive.
let appUrl;
page.on("response", (r) => {
  const location = r.headers().location;
  if (location?.startsWith("courtside://")) appUrl = new URL(location);
});
const me = async (token) => {
  const res = token
    ? await fetch(`${BASE}/api/v1/me`, { headers: { authorization: `Bearer ${token}` } })
    : await page.request.get(`${BASE}/api/v1/me`);
  return { status: token ? res.status : res.status(), body: await res.json() };
};
const shot = (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

try {
  check("signed-out /api/v1/me is 401", (await me()).status === 401);

  await page.goto(`${BASE}/mobile/authorize?${request}`);
  await page.waitForURL(/\/login/);
  check("app sign-in goes to /login first", true);
  await shot("auth-1-login");

  await page.fill("#email", email);
  await page.click("form:has(#email) button[type=submit]");
  await page.waitForURL(/check-email/);
  await page.waitForTimeout(500);
  const link = [...readFileSync(LOG, "utf8").matchAll(new RegExp(`Sign-in link for ${email.replace(/[+.]/g, "\\$&")}:\\n(\\S+)`, "g"))].pop()?.[1];
  check("sign-in link printed to server log", !!link);

  await page.goto(link);
  await page.waitForURL(/\/mobile\/authorize/);
  await page.getByText(`Signed in as ${email}`).waitFor();
  check("new account created and asked to continue to the app", true);
  const headers = (await page.request.get(`${BASE}/mobile/authorize?${request}`)).headers();
  check(
    "the approval page can't be framed",
    headers["x-frame-options"] === "DENY" && headers["content-security-policy"] === "frame-ancestors 'none'",
  );
  await shot("auth-2-continue");

  await page.getByRole("button", { name: "Continue" }).click();
  for (let i = 0; !appUrl && i < 50; i++) await page.waitForTimeout(100);
  check("app receives a code and its state", appUrl?.searchParams.get("state") === "e2e-state" && !!appUrl.searchParams.get("code"));

  const exchange = () =>
    fetch(`${BASE}/api/v1/auth/mobile/token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: appUrl.searchParams.get("code"), codeVerifier: verifier }),
    });
  const res = await exchange();
  const { token } = await res.json();
  check("code exchanges for a session token", res.status === 200 && !!token);
  check("code can't be reused", (await exchange()).status === 400);
  let mine = await me(token);
  check("bearer /me returns the new user with no roles", mine.body.user?.email === email && mine.body.roles.length === 0);

  await page.goto(`${BASE}/coach/onboarding`);
  await page.waitForFunction(() => document.querySelector("#timezone")?.value);
  await page.fill("#displayName", "Sam Rivera");
  await page.fill("#city", "Arlington Heights, IL");
  await page.fill("#hourlyRate", "80");
  await page.locator("form:has(#displayName) button[type=submit]").click();
  await page.waitForURL(/\/coach$/);
  await shot("auth-3-coach");

  mine = await me(token);
  check("coach profile grants the coach role (bearer)", mine.body.roles.join() === "coach", mine.body.roles.join());
  const web = await me();
  check("web session cookie sees the same user and roles", web.body.user?.email === email && web.body.roles.join() === "coach");
} catch (e) {
  check("run completed", false, e.message);
} finally {
  await browser.close();
}
console.log(results.join("\n"));
process.exit(results.every((r) => r.startsWith("PASS")) ? 0 : 1);
