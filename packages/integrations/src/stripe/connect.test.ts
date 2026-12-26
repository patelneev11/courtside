import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStripeClient } from "./client";
import { StripeConnectAdapter } from "./connect";

describe("StripeConnectAdapter", () => {
  let stripe: ReturnType<typeof createStripeClient>;
  let adapter: StripeConnectAdapter;

  beforeEach(() => {
    stripe = createStripeClient({ secretKey: "sk_test_unit" });
    adapter = new StripeConnectAdapter(stripe, { retry: { sleep: async () => {} } });
  });

  it("creates an Express account with a stable key based on the coach ID", async () => {
    const create = vi.spyOn(stripe.accounts, "create").mockResolvedValue({ id: "acct_1", email: "coach@example.test" } as never);
    const input = { coachId: "coach_1", email: "coach@example.test", country: "US" };
    await expect(adapter.createExpressAccount(input)).resolves.toEqual({ accountId: "acct_1" });
    expect(create).toHaveBeenCalledWith({
      type: "express", country: "US", email: "coach@example.test", metadata: { coachId: "coach_1" },
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
    }, { idempotencyKey: "coach-express:coach_1" });
  });

  it("creates an onboarding link and normalizes its expiration", async () => {
    const create = vi.spyOn(stripe.accountLinks, "create").mockResolvedValue({ url: "https://example.test/onboard", expires_at: 123 } as never);
    const input = { accountId: "acct_1", returnUrl: "https://example.test/return", refreshUrl: "https://example.test/refresh" };
    await expect(adapter.createAccountOnboardingLink(input)).resolves.toEqual({ url: "https://example.test/onboard", expiresAt: 123 });
    expect(create).toHaveBeenCalledWith({
      account: "acct_1", type: "account_onboarding", return_url: input.returnUrl, refresh_url: input.refreshUrl,
    });
  });

  it("normalizes account status including missing requirements", async () => {
    const account = { id: "acct_1", charges_enabled: true, payouts_enabled: false, details_submitted: true };
    const retrieve = vi.spyOn(stripe.accounts, "retrieve")
      .mockResolvedValueOnce({ ...account, requirements: { currently_due: ["external_account"] } } as never)
      .mockResolvedValueOnce(account as never);
    await expect(adapter.getAccountStatus("acct_1")).resolves.toEqual({
      accountId: "acct_1", chargesEnabled: true, payoutsEnabled: false, detailsSubmitted: true, requirementsDue: ["external_account"],
    });
    await expect(adapter.getAccountStatus("acct_1")).resolves.toMatchObject({ requirementsDue: [] });
    expect(retrieve).toHaveBeenCalledWith("acct_1");
  });

  it("creates a dashboard link but does not retry calls that can create another link", async () => {
    const login = vi.spyOn(stripe.accounts, "createLoginLink")
      .mockResolvedValueOnce({ url: "https://example.test/dashboard" } as never)
      .mockRejectedValue({ type: "StripeConnectionError" });
    await expect(adapter.createExpressDashboardLink("acct_1")).resolves.toEqual({ url: "https://example.test/dashboard" });
    await expect(adapter.createExpressDashboardLink("acct_1")).rejects.toMatchObject({ code: "NETWORK" });
    expect(login.mock.calls).toEqual([["acct_1"], ["acct_1"]]);
  });

  it("creates an idempotent transfer in cents and rejects a fractional amount", async () => {
    const create = vi.spyOn(stripe.transfers, "create").mockResolvedValue({ id: "tr_1" } as never);
    const input = { destinationAccountId: "acct_1", amountCents: 777, currency: "usd", idempotencyKey: "transfer_1", metadata: { coachId: "coach_1" } };
    await expect(adapter.createCoachTransfer(input)).resolves.toEqual({ transferId: "tr_1" });
    expect(create).toHaveBeenCalledWith({ destination: "acct_1", amount: 777, currency: "usd", metadata: input.metadata }, { idempotencyKey: "transfer_1" });
    await expect(adapter.createCoachTransfer({ ...input, amountCents: 7.77 })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    expect(create).toHaveBeenCalledOnce();
  });

  it("lists connected account payouts without exposing raw payout data", async () => {
    const list = vi.spyOn(stripe.payouts, "list")
      .mockResolvedValueOnce({ has_more: true, data: [{
        id: "po_1", amount: 777, currency: "usd", status: "paid", arrival_date: 123, destination: "ba_1",
      }] } as never)
      .mockResolvedValueOnce({ has_more: false, data: [] } as never);
    await expect(adapter.listCoachPayouts("acct_1")).resolves.toEqual({
      payouts: [{ payoutId: "po_1", amountCents: 777, currency: "usd", status: "paid", arrivalDate: 123 }],
      nextCursor: "po_1",
    });
    await expect(adapter.listCoachPayouts("acct_1", "po_1")).resolves.toEqual({ payouts: [], nextCursor: undefined });
    expect(list.mock.calls).toEqual([
      [{ starting_after: undefined }, { stripeAccount: "acct_1" }],
      [{ starting_after: "po_1" }, { stripeAccount: "acct_1" }],
    ]);
  });
});
