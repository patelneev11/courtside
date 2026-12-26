# 0005: Use one club booking adapter contract

- **Status:** Proposed
- **Date:** 2026-12-26

## Context

The Book screen's `apps/web/src/lib/sample/book.ts` shows sample clubs and
slots; the current `booking` table handles lessons and classes, not partner court
reservations. CourtReserve API access is plan- and club-specific (Scale or
Enterprise). PlayYourCourt is a competing service, not a club booking system.

## Options considered

- Call each vendor from booking code: fast for one club, but leaks its states
  and failure modes into checkout and both clients.
- Deep-link every club: useful without API access, but cannot complete the
  integrated booking journey.
- **One server-side contract with per-club activation and a deep-link fallback.**

## Decision

The Integrations Engineer implements `ClubAdapter` in `packages/integrations`;
the booking service selects the adapter from server-side club configuration.
Use opaque provider references, UTC instants with the club's IANA time zone for
display, and integer cents with currency for prices.

| Operation | Contract |
| --- | --- |
| `getAvailability` | Given a club and time range, return court/slot references, start/end and price. Availability is not a reservation. |
| `hold` | Recheck the slot and quote, then return a provider hold reference and its expiration. |
| `book` | Confirm a valid hold and return the provider reservation reference. |
| `cancel` | Release a hold or cancel a reservation; distinguish canceled, denied and unknown outcomes. |

The booking service owns eligibility, Stripe coordination and confirmations.
Use a stable operation key for writes; apply timeouts and bounded backoff,
and reconcile an ambiguous write before retrying if the vendor cannot dedupe.
Normalize unavailable, expired and provider-error outcomes. Authorize payment
against a live hold and capture after the club confirms. If either step fails
definitively, unwind the other (release or cancel with the club; void an
uncaptured payment). Reconcile uncertain outcomes before retrying or offering a
second booking; send push and email confirmation only when both the
reservation and payment are settled.

## Consequences

Onboard CourtReserve or PlayByPoint club by club after founder approval and
sandbox verification; add Club Automation or Rec when a signed partner needs
it. Do not integrate PlayYourCourt. If a club has no usable API or cannot
support safe checkout, link to its configured booking page: no live-slot
claim, Courtside charge or confirmation. Test expiry, slot races, duplicate or
timed-out writes, payment failure after reservation and the link-only path;
at least one pilot partner must pass in-app booking and payment.
