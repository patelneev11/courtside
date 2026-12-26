import type Stripe from "stripe";
import type { ExternalCallOptions } from "../core/resilience";
import { stripeCall, validateCents, validateIdempotencyKey } from "./request";

export class StripeConnectAdapter {
  constructor(private readonly stripe: Stripe, private readonly options: ExternalCallOptions = {}) {}

  async createExpressAccount({ coachId, email, country }: { coachId: string; email?: string; country?: string }) {
    const idempotencyKey = `coach-express:${coachId}`;
    validateIdempotencyKey(idempotencyKey);
    const account = await stripeCall(() => this.stripe.accounts.create({
      type: "express", country, email, metadata: { coachId },
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
    }, { idempotencyKey }), this.options);
    return { accountId: account.id };
  }

  async createAccountOnboardingLink({ accountId, returnUrl, refreshUrl }: {
    accountId: string;
    returnUrl: string;
    refreshUrl: string;
  }) {
    const link = await stripeCall(() => this.stripe.accountLinks.create({
      account: accountId, type: "account_onboarding", return_url: returnUrl, refresh_url: refreshUrl,
    }), this.options, false);
    return { url: link.url, expiresAt: link.expires_at };
  }

  async getAccountStatus(accountId: string) {
    const account = await stripeCall(() => this.stripe.accounts.retrieve(accountId), this.options);
    return {
      accountId: account.id,
      chargesEnabled: account.charges_enabled,
      payoutsEnabled: account.payouts_enabled,
      detailsSubmitted: account.details_submitted,
      requirementsDue: account.requirements?.currently_due ?? [],
    };
  }

  async createExpressDashboardLink(accountId: string) {
    const link = await stripeCall(() => this.stripe.accounts.createLoginLink(accountId), this.options, false);
    return { url: link.url };
  }

  async createCoachTransfer({ destinationAccountId, amountCents, currency, idempotencyKey, metadata }: {
    destinationAccountId: string;
    amountCents: number;
    currency: string;
    idempotencyKey: string;
    metadata?: Stripe.MetadataParam;
  }) {
    validateCents(amountCents, "amountCents");
    validateIdempotencyKey(idempotencyKey);
    const transfer = await stripeCall(() => this.stripe.transfers.create({
      destination: destinationAccountId, amount: amountCents, currency, metadata,
    }, { idempotencyKey }), this.options);
    return { transferId: transfer.id };
  }

  async listCoachPayouts(accountId: string, startingAfter?: string) {
    const page = await stripeCall(() => this.stripe.payouts.list({
      starting_after: startingAfter,
    }, { stripeAccount: accountId }), this.options);
    return {
      payouts: page.data.map((payout) => ({
        payoutId: payout.id, amountCents: payout.amount, currency: payout.currency, status: payout.status, arrivalDate: payout.arrival_date,
      })),
      nextCursor: page.has_more ? page.data.at(-1)?.id : undefined,
    };
  }
}
