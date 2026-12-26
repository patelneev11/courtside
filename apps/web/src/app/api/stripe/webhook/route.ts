import {
  createStripeClient,
  createStripeWebhookHandler,
  InMemoryIdempotencyStore,
  IntegrationError,
} from "@courtside/integrations";
import { applyCheckoutSession } from "@/lib/booking";
import { applySubscription } from "@/lib/billing";

const idempotencyStore = new InMemoryIdempotencyStore();

function configureWebhook() {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secretKey || !webhookSecret) return;

  try {
    return createStripeWebhookHandler({
      stripe: createStripeClient({ secretKey }),
      webhookSecret,
      idempotencyStore,
      handlers: {
        "checkout.session.completed": ({ data }) => applyCheckoutSession(data.object),
        "checkout.session.async_payment_succeeded": ({ data }) => applyCheckoutSession(data.object),
        "customer.subscription.created": ({ data }) => applySubscription(data.object),
        "customer.subscription.updated": ({ data }) => applySubscription(data.object),
        "customer.subscription.deleted": ({ data }) => applySubscription(data.object),
      },
    });
  } catch (error) {
    if (!(error instanceof IntegrationError)) throw error;
  }
}

const handleWebhook = configureWebhook();

// Locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook` and put its whsec_ in STRIPE_WEBHOOK_SECRET.
export async function POST(req: Request) {
  if (!handleWebhook) return new Response("Webhooks not configured", { status: 503 });
  const result = await handleWebhook(await req.text(), req.headers.get("stripe-signature") ?? "");
  return new Response(result.status === 200 ? "ok" : result.message, { status: result.status });
}
