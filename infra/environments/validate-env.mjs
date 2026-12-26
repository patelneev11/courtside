import { readFileSync } from "node:fs";
import { parseArgs, parseEnv } from "node:util";

const required = [
  "APP_ENV", "DATABASE_URL", "DATABASE_POOL_MAX", "AUTH_URL", "AUTH_SECRET",
  "AUTH_RESEND_KEY", "AUTH_EMAIL_FROM", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET",
  "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "ANTHROPIC_API_KEY", "GOOGLE_MAPS_API_KEY",
  "SENTRY_DSN", "NEXT_PUBLIC_SENTRY_DSN", "SENTRY_ORG", "SENTRY_PROJECT",
  "SENTRY_ENVIRONMENT", "SENTRY_AUTH_TOKEN",
];

try {
  const { values: { env, file } } = parseArgs({
    options: { env: { type: "string" }, file: { type: "string" } },
  });
  if (!["dev", "staging", "prod"].includes(env)) {
    throw new Error("Usage: node validate-env.mjs --env <dev|staging|prod> [--file <path>]");
  }

  const input = file === undefined ? process.env : parseEnv(readFileSync(file, "utf8"));
  const errors = required.filter((key) => !input[key]?.trim()).map((key) => key + " is required");
  const stripe = input.STRIPE_SECRET_KEY?.trim();
  if (env === "prod" && stripe?.startsWith("sk_test_")) {
    errors.push("STRIPE_SECRET_KEY must not be a Stripe test key in prod");
  } else if (env !== "prod" && stripe?.startsWith("sk_live_")) {
    errors.push("STRIPE_SECRET_KEY must not be a Stripe live key in " + env);
  }
  const auth = input.AUTH_URL?.trim();
  if (env !== "dev" && auth && (!auth.startsWith("https://") || URL.parse(auth)?.protocol !== "https:")) {
    errors.push("AUTH_URL must be a valid https:// URL in " + env);
  }
  if (input.SENTRY_ENVIRONMENT?.trim() && input.SENTRY_ENVIRONMENT.trim() !== env) {
    errors.push("SENTRY_ENVIRONMENT must match --env (" + env + ")");
  }
  if (errors.length > 0) {
    throw new Error("Environment validation failed:\n- " + errors.join("\n- "));
  }

  console.log("Environment validation passed for " + env);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
