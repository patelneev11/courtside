import { expect } from "@playwright/test";
import { city, playerName, shot, test } from "./fixtures.mjs";

async function findClass(page, cls) {
  await page.goto("/book");
  await page.getByLabel("Class code").fill(cls.code.toLowerCase());
  await page.getByRole("button", { name: "Find", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/book/class/${cls.code}$`));
  await expect(page.getByRole("heading", { name: cls.name })).toBeVisible();
}

async function pickSession(page) {
  await page.locator('label.chip:has(input[name="time"]:enabled)').first().click();
}

async function confirmation(page, cls) {
  await expect(page).toHaveURL(/\/book\/confirmed\?/);
  await expect(page.getByRole("heading", { name: "You’re booked" })).toBeVisible();
  await expect(page.getByText(`${cls.name} with QA Coach`, { exact: true })).toBeVisible();
}

test("Sign up: verify an email link and reach the Player Card", async ({ page, signedUp }) => {
  expect(signedUp).toBeTruthy();
  await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  await shot(page, "02-verified-signup");
});

test("Sign up: complete the Player Card and reach Home", async ({ page, signedUp, sql }) => {
  await page.getByLabel("Name", { exact: true }).fill(playerName);
  const next = page.getByRole("button", { name: "Next", exact: true });
  await next.click();
  for (const name of ["Right", "Two-handed", "Hard"]) await page.getByText(name, { exact: true }).click();
  await next.click();
  await page.getByLabel("Home location").fill(city);
  await expect(page.getByLabel("Timezone")).toHaveValue("America/Chicago");
  await shot(page, "02-player-card-before-submit");
  await page.getByRole("button", { name: "Create my Player Card" }).click();
  await expect(page, "A valid location should save and finish signup (requires sandbox Google Places configuration)").toHaveURL(/\/home$/);
  await expect(page.getByRole("heading", { name: /Good (morning|afternoon|evening), Alex/ })).toBeVisible();
  const [profile] = await sql`select display_name, lat, lng from player_profile where user_id = ${signedUp}`;
  expect(profile).toMatchObject({ display_name: playerName, lat: expect.any(Number), lng: expect.any(Number) });
  await shot(page, "03-player-home");
});

test("Join a class by code and confirm a free session", async ({ page, classes, player }) => {
  await test.step("Find the coach's class by its code", async () => {
    await findClass(page, classes.free);
    await shot(page, "01-class-found");
  });
  await test.step("Book a session and verify confirmation", async () => {
    await pickSession(page);
    await page.getByRole("button", { name: "Book free session" }).click();
    await confirmation(page, classes.free);
    expect(await player.bookings()).toMatchObject([{ status: "paid", total_cents: 0 }]);
    await shot(page, "02-free-confirmation");
    await page.getByRole("link", { name: "Back to Home" }).click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole("listitem").getByText(classes.free.name, { exact: true })).toBeVisible();
    await shot(page, "03-home-upcoming");
  });
});

test("No network: booking shows a recoverable error and can be retried", async ({ page, context, classes, player }) => {
  await findClass(page, classes.free);
  await pickSession(page);
  await shot(page, "01-ready-before-offline");
  await context.setOffline(true);
  try {
    const failed = page.waitForEvent("requestfailed", {
      predicate: (request) => request.method() === "POST" && /\/book\/class\//.test(request.url()),
    });
    await page.getByRole("button", { name: "Book free session" }).click();
    expect((await failed).failure()?.errorText).toBe("net::ERR_INTERNET_DISCONNECTED");
    await expect(page).not.toHaveURL(/\/book\/confirmed/);
    expect(await player.bookings()).toEqual([]);
    await expect.soft(
      page.locator("main").getByText(/offline|network|connection|try again/i),
      "The booking page should explain the network failure and allow a retry",
    ).toBeVisible({ timeout: 5_000 });
    await shot(page, "02-after-offline-submit");
  } finally {
    await context.setOffline(false);
  }
  await findClass(page, classes.free);
  await pickSession(page);
  await page.getByRole("button", { name: "Book free session" }).click();
  await confirmation(page, classes.free);
  expect(await player.bookings()).toMatchObject([{ status: "paid", total_cents: 0 }]);
  await shot(page, "03-confirmed-after-reconnect");
});

async function openCheckout(page, cls, twice = false) {
  await findClass(page, cls);
  await pickSession(page);
  await shot(page, "01-class-quote");
  const pay = page.getByRole("button", { name: /^Pay \$/ });
  if (twice) await pay.dblclick();
  else await pay.click();

  const origin = "https://checkout.stripe.com";
  const appError = page.locator("form").getByRole("status").filter({ hasText: /set up yet|taking payments yet/ });
  const message = "Pay should open Stripe Checkout (requires a test Stripe key and charges-enabled sandbox Connect account)";
  let outcome;
  await expect.poll(async () => {
    outcome = new URL(page.url()).origin === origin ? "Stripe Checkout" : await appError.textContent({ timeout: 500 }).catch(() => "");
    return outcome;
  }, { message, timeout: 20_000 }).toBeTruthy();
  expect(outcome, message).toBe("Stripe Checkout");
  await shot(page, "02-stripe-checkout");
}

async function fillCard(page, number) {
  const cardNumber = page.locator("#cardNumber");
  const cardOption = page.getByRole("button", { name: /^Card$/i });
  await expect(cardNumber.or(cardOption).first()).toBeVisible();
  if (!(await cardNumber.isVisible())) await cardOption.click();
  await cardNumber.fill(number);
  await page.locator("#cardExpiry").fill("1234");
  await page.locator("#cardCvc").fill("123");
  await page.locator("#billingName").fill(playerName);
  const email = page.locator("#email");
  if (await email.isVisible() && await email.isEditable() && !(await email.inputValue())) await email.fill("courtside-e2e@example.com");
  const postal = page.locator("#billingPostalCode");
  if (await postal.isVisible()) await postal.fill("60005");
}

async function verifyPaid(page, cls, player, stripe) {
  await confirmation(page, cls);
  const rows = await player.bookings();
  expect(rows).toMatchObject([{ status: "paid", session_id: expect.stringMatching(/^cs_test_/) }]);
  expect(new URL(page.url()).searchParams.get("session_id")).toBe(rows[0].session_id);
  await shot(page, "03-paid-confirmation");
  const customer = await player.customer();
  expect(customer).toBeTruthy();
  const sessions = await stripe.checkout.sessions.list({ customer });
  expect(sessions.data).toMatchObject([{ id: rows[0].session_id, livemode: false, payment_status: "paid", amount_total: rows[0].total_cents }]);
  const charges = await stripe.charges.list({ customer });
  expect(charges.data.filter((charge) => charge.paid)).toMatchObject([{ livemode: false, amount: rows[0].total_cents }]);
}

test("Pay for a class on Stripe test Checkout and get confirmation", async ({ page, classes, player, stripe }) => {
  await test.step("Open Stripe Checkout from the class quote", () => openCheckout(page, classes.paid));
  await test.step("Pay with a Stripe test card and reconcile the booking", async () => {
    await fillCard(page, "4242424242424242");
    await page.getByRole("button", { name: /^Pay(?:\s|$)/ }).click();
    await verifyPaid(page, classes.paid, player, stripe);
  });
});

test("Expired card: Stripe rejects the payment and no booking is confirmed", async ({ page, classes, player, stripe }) => {
  await openCheckout(page, classes.paid);
  await fillCard(page, "4000000000000069");
  await page.getByRole("button", { name: /^Pay(?:\s|$)/ }).click();
  await expect(page.getByText(/(?:card.{0,40}expired|expired.{0,40}card)/i)).toBeVisible();
  await shot(page, "03-expired-card-rejected");
  expect(new URL(page.url()).origin).toBe("https://checkout.stripe.com");
  const rows = await player.bookings();
  expect(rows).toMatchObject([{ status: "pending", session_id: expect.stringMatching(/^cs_test_/) }]);
  const session = await stripe.checkout.sessions.retrieve(rows[0].session_id);
  expect(session).toMatchObject({ livemode: false, payment_status: "unpaid" });
  const charges = await stripe.charges.list({ customer: await player.customer() });
  expect(charges.data.filter((charge) => charge.paid)).toEqual([]);
});

test("Double tap on Pay creates only one booking and one charge", async ({ page, classes, player, stripe }) => {
  await openCheckout(page, classes.paid, true);
  await fillCard(page, "4242424242424242");
  await page.getByRole("button", { name: /^Pay(?:\s|$)/ }).dblclick();
  await verifyPaid(page, classes.paid, player, stripe);
});
