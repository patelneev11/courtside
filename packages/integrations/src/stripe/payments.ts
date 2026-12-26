import type Stripe from "stripe";
import type { ExternalCallOptions } from "../core/resilience";
import { invalidRequest, stripeCall, validateCents, validateIdempotencyKey } from "./request";

interface BookingCheckoutInput {
  amountCents: number;
  currency: string;
  description: string;
  successUrl: string;
  cancelUrl: string;
  idempotencyKey: string;
  customerId?: string;
  metadata?: Stripe.MetadataParam;
  destinationAccountId?: string;
  applicationFeeCents?: number;
}

interface SplitPaymentInput extends Omit<BookingCheckoutInput, "amountCents" | "customerId" | "applicationFeeCents" | "destinationAccountId"> {
  totalCents: number;
  splitCount: number;
}

export class StripePaymentsAdapter {
  constructor(private readonly stripe: Stripe, private readonly options: ExternalCallOptions = {}) {}

  async createBookingCheckoutSession(input: BookingCheckoutInput) {
    const {
      amountCents, currency, description, successUrl, cancelUrl, idempotencyKey,
      customerId, metadata, destinationAccountId, applicationFeeCents,
    } = input;
    validateCents(amountCents, "amountCents");
    validateIdempotencyKey(idempotencyKey);
    if (applicationFeeCents !== undefined) {
      validateCents(applicationFeeCents, "applicationFeeCents", 0);
      if (!destinationAccountId || applicationFeeCents > amountCents) {
        invalidRequest("The application fee requires a destination account and cannot exceed the payment.");
      }
    }

    const session = await stripeCall(() => this.stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{
        quantity: 1,
        price_data: { currency, unit_amount: amountCents, product_data: { name: description } },
      }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      customer: customerId,
      metadata,
      payment_intent_data: destinationAccountId ? {
        transfer_data: { destination: destinationAccountId },
        application_fee_amount: applicationFeeCents,
      } : undefined,
    }, { idempotencyKey }), this.options);

    return { checkoutSessionId: session.id, checkoutUrl: session.url };
  }

  async createSplitPaymentLinks({ totalCents, splitCount, idempotencyKey, ...checkout }: SplitPaymentInput) {
    validateCents(totalCents, "totalCents");
    if (!Number.isSafeInteger(splitCount) || splitCount < 2 || splitCount > totalCents) {
      invalidRequest("Split payments require at least two participants and at least one cent per participant.");
    }
    validateIdempotencyKey(`${idempotencyKey}:split:${splitCount}`);
    validateIdempotencyKey(idempotencyKey);

    const base = Math.floor(totalCents / splitCount);
    const remainder = totalCents % splitCount;
    const links = [];
    for (let index = 0; index < splitCount; index++) {
      const amountCents = base + (index < remainder ? 1 : 0);
      const session = await this.createBookingCheckoutSession({
        ...checkout, amountCents, idempotencyKey: `${idempotencyKey}:split:${index + 1}`,
      });
      links.push({ ...session, amountCents });
    }
    return links;
  }

  async createSetupIntent({ customerId, idempotencyKey }: { customerId: string; idempotencyKey: string }) {
    validateIdempotencyKey(idempotencyKey);
    const intent = await stripeCall(() => this.stripe.setupIntents.create({
      customer: customerId, allowed_payment_method_types: ["card"], usage: "off_session",
    }, { idempotencyKey }), this.options);
    return { setupIntentId: intent.id };
  }

  async listSavedPaymentMethods(customerId: string) {
    const methods = [];
    let cursor: string | undefined;
    do {
      const page: Stripe.ApiList<Stripe.PaymentMethod> = await stripeCall(() => this.stripe.paymentMethods.list({
        customer: customerId, type: "card", limit: 100, starting_after: cursor,
      }), this.options);
      for (const { id, card } of page.data) {
        if (card) methods.push({
          paymentMethodId: id, brand: card.brand, last4: card.last4, expMonth: card.exp_month, expYear: card.exp_year,
        });
      }
      cursor = page.has_more ? page.data.at(-1)?.id : undefined;
    } while (cursor);
    return methods;
  }

  async detachPaymentMethod(paymentMethodId: string, idempotencyKey: string) {
    validateIdempotencyKey(idempotencyKey);
    const method = await stripeCall(() => this.stripe.paymentMethods.detach(paymentMethodId, {}, { idempotencyKey }), this.options);
    return { paymentMethodId: method.id };
  }

  async createRefund({ paymentIntentId, idempotencyKey, amountCents }: {
    paymentIntentId: string;
    idempotencyKey: string;
    amountCents?: number;
  }) {
    validateIdempotencyKey(idempotencyKey);
    if (amountCents !== undefined) validateCents(amountCents, "amountCents");
    const refund = await stripeCall(() => this.stripe.refunds.create({
      payment_intent: paymentIntentId, amount: amountCents,
    }, { idempotencyKey }), this.options);
    return { refundId: refund.id };
  }
}
