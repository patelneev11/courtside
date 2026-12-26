import { readFileSync } from "node:fs";
import { parseArgs, parseEnv } from "node:util";

const required = [
  "APP_ENV", "DATABASE_URL", "DATABASE_POOL_MAX", "AUTH_URL", "AUTH_SECRET",
  "AUTH_RESEND_KEY", "AUTH_EMAIL_FROM", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET",
  "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "ANTHROPIC_API_KEY", "GOOGLE_MAPS_API_KEY",
  "SENTRY_DSN", "NEXT_PUBLIC_SENTRY_DSN", "SENTRY_ORG", "SENTRY_PROJECT",
  "SENTRY_ENVIRONMENT",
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
  if (input.APP_ENV?.trim() && input.APP_ENV !== env) {
    errors.push("APP_ENV must match --env (" + env + ")");
  }
  const stripe = input.STRIPE_SECRET_KEY?.trim();
  const mode = env === "prod" ? "live" : "test";
  if (stripe && !new RegExp("^(sk|rk)_" + mode + "_.+").test(stripe)) {
    errors.push("STRIPE_SECRET_KEY must start with sk_" + mode + "_ or rk_" + mode + "_ in " + env);
  }
  const databaseUrl = input.DATABASE_URL?.trim();
  if (databaseUrl && (!/^postgres(?:ql)?:\/\//.test(databaseUrl) || !URL.parse(databaseUrl)?.hostname)) {
    errors.push("DATABASE_URL must be a valid postgres:// or postgresql:// URL");
  }
  const poolMax = input.DATABASE_POOL_MAX?.trim();
  if (poolMax && (!/^\d+$/.test(poolMax) || !Number.isSafeInteger(Number(poolMax)) || Number(poolMax) < 1)) {
    errors.push("DATABASE_POOL_MAX must be a positive integer");
  }
  const auth = input.AUTH_URL?.trim();
  if (auth) {
    const origin = URL.parse(auth);
    if (!/^https?:\/\/[^/?#\\\s]+\/?$/.test(auth) || !origin?.hostname
        || origin.username || origin.password || (env !== "dev" && origin.protocol !== "https:")) {
      const scheme = env === "dev" ? "http:// or https://" : "https://";
      errors.push("AUTH_URL must be a valid " + scheme + " origin without a path, query, or fragment in " + env);
    }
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
