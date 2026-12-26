import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test as base } from "@playwright/test";
import postgres from "postgres";
import Stripe from "stripe";

export const city = "Arlington Heights, IL";
export const playerName = "Alex QA";

export const test = base.extend({
  sql: [async ({}, use) => {
    const sql = postgres(process.env.DATABASE_URL, { prepare: false, onnotice: () => {} });
    try {
      await use(sql);
    } finally {
      await sql.end();
    }
  }, { scope: "worker" }],
  email: async ({}, use) => {
    await use(`player+${randomUUID()}@example.com`);
  },
  stripe: async ({ email }, use) => {
    const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY, { timeout: 15_000 }) : null;
    try {
      await use(stripe);
    } finally {
      if (stripe) {
        for await (const customer of stripe.customers.list({ email })) {
          for await (const session of stripe.checkout.sessions.list({ customer: customer.id, status: "open" })) {
            await stripe.checkout.sessions.expire(session.id);
          }
          await stripe.customers.del(customer.id);
        }
      }
    }
  },
  signedUp: async ({ page, email, sql }, use) => {
    await page.goto("/home");
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await shot(page, "01-check-email");

    let link;
    await expect.poll(async () => {
      const log = await readFile(process.env.E2E_LINK_LOG, "utf8").catch((error) => {
        if (error.code === "ENOENT") return "";
        throw error;
      });
      link = log.trim().split("\n").filter(Boolean).map((line) => JSON.parse(line))
        .find((entry) => entry.email === email)?.link;
      return Boolean(link);
    }, { message: "The app should issue a dev email link for the new signup" }).toBe(true);
    const callback = new URL(link);
    expect(callback.origin).toBe(process.env.AUTH_URL);
    expect(callback.pathname).toBe("/api/auth/callback/resend");
    // Use the actual dev email link without logging or attaching the verification token.
    await page.goto(link).catch(() => { throw new Error("The email verification link did not open"); });
    await expect(page).toHaveURL(/\/welcome$/);
    const [user] = await sql`select id, "emailVerified" as verified from "user" where email = ${email}`;
    expect(user?.verified).toBeTruthy();
    await use(user.id);
  },
  player: async ({ context, sql, email }, use) => {
    const id = randomUUID();
    const session = randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into "user" (id, name, email, "emailVerified") values (${id}, ${playerName}, ${email}, now())`;
      await tx`insert into session ("sessionToken", "userId", expires) values (${session}, ${id}, now() + interval '1 day')`;
      await tx`insert into player_profile (user_id, display_name, dominant_hand, backhand, preferred_surface, home_location, lat, lng, radius_miles, timezone)
        values (${id}, ${playerName}, 'right', 'two-handed', 'hard', ${city}, 42.0884, -87.9806, 15, 'America/Chicago')`;
    });
    await context.addCookies([{ name: "authjs.session-token", value: session, url: process.env.AUTH_URL, httpOnly: true, sameSite: "Lax" }]);
    await use({
      bookings: () => sql`select id, status, stripe_checkout_session_id as session_id, total_cents
        from booking where player_id = ${id} order by created_at`,
      customer: async () => {
        const [row] = await sql`select stripe_customer_id from player_profile where user_id = ${id}`;
        return row?.stripe_customer_id;
      },
    });
  },
  classes: async ({ sql }, use) => {
    const coachId = randomUUID();
    const seed = async (tx, name, prefix, price) => {
      const code = prefix + randomUUID().slice(0, 5).toUpperCase();
      await tx`insert into coach_class
        (coach_id, name, location, days_of_week, start_time, duration_minutes, starts_on, player_cap, price_per_session_cents, join_code)
        values (${coachId}, ${name}, 'Recreation Park Courts', ${[0, 1, 2, 3, 4, 5, 6]}, '18:00', 45,
          current_date + 1, 4, ${price}, ${code})`;
      return { code, name };
    };
    const classes = await sql.begin(async (tx) => {
      await tx`insert into "user" (id, name, email) values (${coachId}, 'QA Coach', ${`coach+${coachId}@example.com`})`;
      await tx`insert into coach_profile (user_id, display_name, city, timezone, hourly_rate_cents, stripe_account_id, lat, lng)
        values (${coachId}, 'QA Coach', ${city}, 'America/Chicago', 8000, ${process.env.E2E_STRIPE_ACCOUNT_ID || null}, 42.0884, -87.9806)`;
      return { free: await seed(tx, "QA Free Clinic", "F", 0), paid: await seed(tx, "QA Paid Clinic", "P", 3500) };
    });
    try {
      await use(classes);
    } finally {
      await sql`delete from "user" where id = ${coachId}`;
    }
  },
});

export async function shot(page, name) {
  const info = test.info();
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ path, caret: "initial", fullPage: true });
  await info.attach(name, { path, contentType: "image/png" });
}
