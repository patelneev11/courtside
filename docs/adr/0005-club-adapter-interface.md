# 0005: Use one club booking adapter contract

- **Status:** Proposed
- **Date:** 2026-12-26

## Context

The Book screen's `apps/web/src/lib/sample/book.ts` shows sample clubs and
slots; the current `booking` table handles lessons and classes, not partner court
reservations. CourtReserve API access is plan- and club-specific (Scale or
Enterprise). The founder's Courtside bot operating manual (`bot_ops.pdf`,
p. 33, “Spec risks”) drops PlayYourCourt and directs a booking-link fallback.
Unlike `CLAUDE.md`, v1 excludes PlayYourCourt and uses that fallback for
spreadsheet clubs instead of a webhook or admin portal.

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

**Checkout.** A club has one payment mode: use in-app Stripe only for API
integrations where Courtside is merchant of record, or link out when the club
collects directly. Never charge in Courtside in the latter mode. For in-app
checkout, authorize against a live hold and capture after the club confirms;
apply ADR 0004's deadline for splits. Send push and email confirmation only
once both settle. If either fails definitively, unwind the other. If the club
rejects the cancel, or the payment reversal fails, flag an operator-alerted
reconciliation queue and suppress confirmation and repeat checkout. Operators
resolve the club booking and retry failed reversals; void uncaptured payments
and fully refund captured amounts for failed bookings without making the
player wait for a club-side cancellation. Courtside absorbs unrecovered costs.

**Outages.** Allow three seconds per provider request and eight seconds total
with bounded backoff. Use a stable operation key for writes and reconcile
ambiguous writes before retrying. Cache successful availability for at most
30 seconds per club and time range, for display only; recheck live at hold.
On failure show “Live availability unavailable” and the approved booking link
if configured. Do not show stale slots as bookable or offer link-out for an
unresolved in-app attempt; show its pending status instead.

**Security.** Store per-club API keys, OAuth tokens and webhook secrets
encrypted in a server-side secrets manager scoped to `club_id`; never put
them in client bundles or plaintext database columns. Redact them from logs
and Sentry. Validate fallback URLs against an HTTPS allowlist and pin outbound
vendor API base URLs per adapter; do not follow redirects to unapproved hosts.
Share only necessary player PII and verify third-party data terms and the DPA
before activating each club.

## Consequences

Onboard CourtReserve or PlayByPoint club by club after founder approval and
sandbox verification; add Club Automation or Rec when a signed partner needs
it. Link-only clubs have no live-slot claim, Courtside charge or confirmation.
Test slot races, timeouts, split expiry, failed unwinds and the link-only path;
at least one pilot partner must pass in-app booking and payment.
