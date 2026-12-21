import "server-only";

/** The site's public origin, for links Stripe sends people back to. */
export function appOrigin() {
  const url = process.env.AUTH_URL;
  if (!url) {
    if (process.env.NODE_ENV === "production") throw new Error("AUTH_URL is not set");
    return "http://localhost:3000";
  }
  return new URL(url).origin; // AUTH_URL may include a path like /api/auth
}
