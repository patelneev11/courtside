# 0004: Separate booking payments from digital subscriptions

- **Status:** Proposed — founder approval required before rollout
- **Date:** 2026-12-26

## Context

Courts, lessons, classes and league entry are real-world services. The existing
web Stripe Checkout for digital memberships is not the native purchase flow.

## Options considered

- Stripe everywhere conflicts with default native digital purchase rules.
- Web-only membership sales depend on storefront linking rules.
- **Stripe for real-world services and web memberships; native billing for native memberships.**

## Decision

**Booking and settlement.** Courtside is merchant of record for in-app court,
lesson and class bookings and league entry. Use Stripe, with Connect Express
destination charges for coach and integrated club payouts. Keep saved cards,
Connect onboarding and tax reporting in Stripe. Where a club
collects directly, it is merchant of record; link out and never create a
Courtside charge for that booking (ADR 0005). Charge the published league entry
price on Courtside's Stripe account; no tier booking surcharge, Connect
application fee or coach commission. Courtside absorbs league processing costs.

Quote and store integer cents server-side using `@courtside/shared`: Qualis 8%,
Masters 1.5%, Grand Slam 0% on court/lesson/class bookings, plus processing.
Coach commission is Starter 10%, Tour Pro 0%, and applies only to lessons and
classes. The Connect application fee is the player platform fee plus any coach
commission and quoted processing recovery; it is not another player charge.

**Split payment.** Use the organizer's tier to quote the whole booking. Issue
unguessable, high-entropy, share-specific tokens that expire at the share
deadline and expose minimal PII. Authorize each share by two minutes before the
hold expires; don't offer splits on holds too short for that deadline. Capture
only after all shares authorize and the venue confirms the live hold. If a
share misses the deadline or the hold expires first, release the hold, void all
authorizations and refund any captured shares. If capture partly fails, unwind
the booking and refund captured shares; no partial booking is confirmed.

**Refunds and disputes.** Snapshot and enforce the disclosed cancellation
policy on the server. For Connect destination-charge refunds, set
`reverse_transfer` and `refund_application_fee`; reverse/refund proportionally
for partial refunds. Courtside absorbs nonreturned Stripe processing fees.
On chargebacks, freeze related unsettled payouts, submit booking and policy
evidence, recover transferred funds if the dispute is lost, and reconcile
each outcome once; send unrecoverable balances to operations.

**Membership.** Keep web Stripe Checkout and the billing portal; use StoreKit
on iOS and Google Play Billing for Play-distributed Android. A US iOS link to
web checkout requires founder approval and a storefront policy check. Resolve
one server-side entitlement per account and role from verified purchases and
restores. Show where to manage an existing subscription before selling another.
Allow seven days from the first failed renewal (including an expired card),
never extended by retries or past the provider's grace cutoff. Then downgrade
to Qualis (Starter for coaches) unless renewal is verified; revoke immediately
on refunds that revoke access or provider revocation. Replace the unbounded
`past_due` mapping in `apps/web/src/lib/billing.ts` before rollout. Allow one
Grand Slam free trial per Courtside account across all three providers: reserve
eligibility atomically before checkout, verify redemption server-side, and
disable trial offers on any channel that cannot enforce the shared check.

**Trust boundary.** Require server-only writes with Supabase RLS on financial
and entitlement tables. Verify Stripe webhook signatures, Apple's StoreKit JWS,
and Google's signed Pub/Sub push JWT (trusted issuer, audience and service
account) before handling Play notifications; confirm purchase state with the
Play Developer API. Verify ownership, deduplicate events and reconcile
out-of-order updates with the originating provider. Make charges, refunds and
payout effects idempotent. Store IDs, not card data.

## Consequences

Add provider adapters and a provider-neutral entitlement record. Verify split
expiry, refunds/reversals, disputes, failed renewals and cross-store trial
eligibility in sandbox; require Security & Privacy review and founder approval
before live payments.
