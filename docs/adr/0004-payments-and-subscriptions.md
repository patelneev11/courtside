# 0004: Separate booking payments from digital subscriptions

- **Status:** Proposed — founder approval required before rollout
- **Date:** 2026-12-26

## Context

Courts, lessons, classes and league entry are real-world services. Memberships
also unlock digital features, so the existing Next.js Stripe Checkout for
player subscriptions cannot simply be reused as the native checkout.

## Options considered

- Stripe everywhere: reuses web code but does not meet default store rules for
  native digital subscriptions.
- Web-only sales: avoids store billing but leaves native acquisition dependent
  on storefront-specific linking rules.
- **Stripe for real-world purchases and web memberships; native store billing
  for native memberships.**

## Decision

- Use Stripe for courts, lessons, classes and league fees on every platform.
  Keep Connect Express destination charges for coach payouts and Stripe-managed
  onboarding and tax reporting. Saved cards and optional doubles split-payment
  links use Stripe; a partial payment is not a paid booking.
- Use `@courtside/shared` for prices and fee rules, enforced on the server.
  Keep integer cents and preserve the quoted line items on the booking. The
  current player platform fees are Qualis 8%, Masters 1.5% and Grand Slam 0%;
  Courtside's commission is 10% for Starter Coach and 0% for Tour Pro Coach.
  Stripe processing is separate. Do not apply coach commission to court or
  league fees.
- Keep Stripe Checkout and the billing portal on web. Use Apple In-App Purchase
  (StoreKit) on iOS and Google Play Billing for Play-distributed Android
  memberships. Do not ship native links to Stripe by default. A US iOS
  web-checkout link needs founder approval and a storefront policy check before
  release. No pricing, fees or trial changes are approved by this ADR.
- Map verified provider products to the existing tier IDs and resolve a single
  effective server-side entitlement per account and role. Verify ownership
  on purchase/restore and show where to manage an existing subscription before
  selling another. Reconcile renewals, expiration, refunds and revocations with
  the originating provider; a redirect or client receipt alone grants nothing.
- Verify and deduplicate provider events, reconcile out-of-order updates with
  provider state, and make charges, refunds and payout effects idempotent. Store
  provider IDs and financial state, never card numbers.

## Consequences

The existing Stripe webhook and `player_profile` subscription fields are a
Stripe-only starting point; provider adapters and a provider-neutral entitlement
record are follow-up work. Before rollout, pass sandbox checks for purchase,
renewal, restore, duplicate delivery, cancellation/refund and Connect payout,
and obtain Security & Privacy review. Use test keys until the founder approves
live payments.
