import "server-only";
import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY;

/** null until STRIPE_SECRET_KEY is set; pages show a "not configured" state instead of failing. */
export const stripe = key ? new Stripe(key) : null;
