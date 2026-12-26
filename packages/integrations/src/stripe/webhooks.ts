import type Stripe from "stripe";
import { IntegrationError } from "../core/errors";

export interface WebhookIdempotencyStore {
  // Atomically run the handler once per event ID. Return false for a completed event; leave failed events retryable.
  processOnce(eventId: string, handler: () => Promise<void>): Promise<boolean>;
}

export class InMemoryIdempotencyStore implements WebhookIdempotencyStore {
  private readonly processed = new Set<string>();
  private readonly pending = new Map<string, Promise<void>>();

  async processOnce(eventId: string, handler: () => Promise<void>): Promise<boolean> {
    if (this.processed.has(eventId)) return false;
    const existing = this.pending.get(eventId);
    if (existing) {
      await existing;
      return false;
    }

    const processing = Promise.resolve().then(handler);
    this.pending.set(eventId, processing);
    try {
      await processing;
      this.processed.add(eventId);
      return true;
    } finally {
      this.pending.delete(eventId);
    }
  }
}

export function verifyStripeWebhook(stripe: Stripe, payload: string | Buffer, signature: string, webhookSecret: string): Stripe.Event {
  try {
    return stripe.webhooks.constructEvent(payload, signature, webhookSecret);
  } catch {
    throw new IntegrationError({
      provider: "stripe",
      code: "WEBHOOK_SIGNATURE_INVALID",
      userMessage: "Bad signature",
      retryable: false,
      statusCode: 400,
    });
  }
}

type SupportedEventType =
  | "checkout.session.completed"
  | "checkout.session.async_payment_succeeded"
  | "customer.subscription.created"
  | "customer.subscription.updated"
  | "customer.subscription.deleted"
  | "account.updated"
  | "payout.paid"
  | "payout.failed"
  | "payment_intent.payment_failed";

export type StripeWebhookHandlers = {
  [Type in SupportedEventType]?: (event: Extract<Stripe.Event, { type: Type }>) => void | Promise<void>;
};

function dispatch(event: Stripe.Event, handlers: StripeWebhookHandlers) {
  switch (event.type) {
    case "checkout.session.completed": return handlers[event.type]?.(event);
    case "checkout.session.async_payment_succeeded": return handlers[event.type]?.(event);
    case "customer.subscription.created": return handlers[event.type]?.(event);
    case "customer.subscription.updated": return handlers[event.type]?.(event);
    case "customer.subscription.deleted": return handlers[event.type]?.(event);
    case "account.updated": return handlers[event.type]?.(event);
    case "payout.paid": return handlers[event.type]?.(event);
    case "payout.failed": return handlers[event.type]?.(event);
    case "payment_intent.payment_failed": return handlers[event.type]?.(event);
  }
}

type StripeWebhookResult =
  | { status: 200; duplicate: boolean }
  | { status: 400 | 500; message: string };

export function createStripeWebhookHandler({ stripe, webhookSecret, idempotencyStore, handlers }: {
  stripe: Stripe;
  webhookSecret: string;
  idempotencyStore: WebhookIdempotencyStore;
  handlers: StripeWebhookHandlers;
}) {
  return async (payload: string | Buffer, signature: string): Promise<StripeWebhookResult> => {
    let event: Stripe.Event;
    try {
      event = verifyStripeWebhook(stripe, payload, signature, webhookSecret);
    } catch (error) {
      if (error instanceof IntegrationError && error.code === "WEBHOOK_SIGNATURE_INVALID") {
        return { status: 400, message: error.userMessage };
      }
      throw error;
    }

    if (event.livemode) return { status: 400, message: "Live events are not accepted" };
    if (!Object.hasOwn(handlers, event.type)) return { status: 200, duplicate: false };

    try {
      const processed = await idempotencyStore.processOnce(event.id, async () => {
        await dispatch(event, handlers);
      });
      return { status: 200, duplicate: !processed };
    } catch {
      return { status: 500, message: "Webhook processing failed" };
    }
  };
}
