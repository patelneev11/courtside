import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout } from "node:timers/promises";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(here, "../..");
const stripeKey = process.env.E2E_STRIPE_SECRET_KEY?.trim() ?? "";
const stripeAccount = process.env.E2E_STRIPE_ACCOUNT_ID?.trim() ?? "";
if (stripeKey && !/^sk_test_[A-Za-z0-9]+$/.test(stripeKey)) {
  throw new Error("E2E_STRIPE_SECRET_KEY must be a Stripe test-mode secret key (sk_test_…).");
}
if (stripeAccount && !/^acct_[A-Za-z0-9]+$/.test(stripeAccount)) {
  throw new Error("E2E_STRIPE_ACCOUNT_ID must be the sandbox connected coach's acct_ ID.");
}

const id = randomUUID();
const container = `courtside-e2e-${id}`;
const runtime = resolve(here, ".runtime");
mkdirSync(runtime, { recursive: true, mode: 0o700 });
const state = mkdtempSync(resolve(runtime, "run-"));
const docker = (args, options) => execFileSync("docker", args, { encoding: "utf8", ...options }).trim();
let started = false;
let child;
const interrupt = (signal) => child?.kill(signal);
process.on("SIGINT", interrupt);
process.on("SIGTERM", interrupt);

try {
  docker([
    "run", "--rm", "--detach", "--name", container, "--publish", "127.0.0.1::5432",
    "--env", "POSTGRES_PASSWORD", "--env", "POSTGRES_DB=courtside_e2e", "postgres:17-alpine",
  ], { env: { ...process.env, POSTGRES_PASSWORD: id } });
  started = true;
  const binding = docker(["port", container, "5432/tcp"]);
  const databaseUrl = `postgres://postgres:${id}@${binding}/courtside_e2e`;
  const sql = postgres(databaseUrl, { prepare: false, connect_timeout: 2, onnotice: () => {} });
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        await sql`select 1`;
        break;
      } catch (error) {
        if (attempt === 30) throw error;
        await setTimeout(500);
      }
    }
    await migrate(drizzle(sql), { migrationsFolder: resolve(root, "apps/web/drizzle") });
  } finally {
    await sql.end();
  }

  const env = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    AUTH_SECRET: randomUUID(),
    AUTH_URL: "http://localhost:3100",
    AUTH_TRUST_HOST: "true",
    AUTH_RESEND_KEY: "",
    AUTH_EMAIL_FROM: "Courtside QA <login@example.com>",
    GOOGLE_CLIENT_ID: "",
    GOOGLE_CLIENT_SECRET: "",
    GOOGLE_MAPS_API_KEY: process.env.E2E_GOOGLE_MAPS_API_KEY?.trim() ?? "",
    STRIPE_SECRET_KEY: stripeKey,
    STRIPE_PUBLISHABLE_KEY: "",
    STRIPE_WEBHOOK_SECRET: "",
    E2E_STRIPE_ACCOUNT_ID: stripeAccount,
    E2E_LINK_LOG: resolve(state, "magic-links.log"),
    NEXT_TELEMETRY_DISABLED: "1",
  };
  child = spawn(process.execPath, [
    resolve(root, "node_modules/@playwright/test/cli.js"), "test",
    "--config", resolve(here, "playwright.config.mjs"), ...process.argv.slice(2),
  ], { cwd: root, env, stdio: "inherit" });
  process.exitCode = await new Promise((done, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => done(code ?? 1));
  });
} finally {
  try {
    if (started) docker(["rm", "--force", container]);
  } finally {
    rmSync(state, { recursive: true, force: true });
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
  }
}
