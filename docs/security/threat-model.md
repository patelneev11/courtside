# V1 threat model

Protect account sessions, money and entitlements, private player and coach data, and the safety of people who meet through Courtside. Treat the browser, form data, model inputs and outputs, and inbound provider requests as untrusted.

| Flow and trust boundary | Current implementation | Threats and required review evidence |
| --- | --- | --- |
| Browser → Auth.js → session and role checks | `apps/web/src/auth.ts` configures Google and Resend sign-in with the Drizzle adapter. `apps/web/src/lib/dal.ts` derives the user from the session and looks up player/coach profiles by user ID. | Prove anonymous and unrelated users cannot access protected actions or rows. Review account linking and keep development-only sign-in links out of shared logs. |
| Server → Supabase PostgreSQL | `apps/web/src/db/index.ts` uses Drizzle and a server-side `DATABASE_URL`; shared schemas and entitlements in `packages/shared` are not authorization by themselves. | Prove owner and role isolation on the deployed database role and in application queries. RLS policies were not found in the checked-in web migrations; deployment policy and role privileges are unverified. |
| Browser → Stripe / Stripe Connect → server | `apps/web/src/lib/stripe.ts` is server-only. Coach actions create Connect account and payout links. `apps/web/src/app/api/stripe/webhook/route.ts` checks the raw body and signature before dispatching booking or subscription updates. | Test forged/missing signatures, repeated deliveries, and ownership of booking, subscription and payout records. Verify server-calculated fees and entitlements; the browser cannot assert a payment or tier. |
| Player data and requests → Anthropic API → player | `apps/web/src/lib/ai.ts` owns the server-side SDK client, profile context and tier-based usage checks. | Verify minimal prompt data, resistance to injected instructions, per-user access and usage limits, and safe handling of outputs. A refusal is not an authorization check. |
| Users → location, matching, activity and trust and safety | Next.js serves player profiles, including home-location data. The repo includes sample modules; sample screens are not evidence of backend enforcement. | Verify coarse location and private defaults, minor matching restrictions, effective blocking and reporting, the dispute queue, and anonymous Honor Scores before launch. |
| Users → uploads and optional integrations | Anthropic and Stripe are present. There is no Twilio webhook under `apps/web/src/app/api/`. | Before enabling a flow, verify private upload access, consent and revocation for sensitive integrations, and signed provider callbacks. |

CI checks source patterns, dependencies, and secrets. It does not verify deployment configuration, runtime authorization, consent, or provider behavior. Use the [PR checklist](pr-review-checklist.md) for evidence on those controls.

## V1 Sensitive Flow Review Log

Enter a PASS only after Security & Privacy reviews the flow and links the PR and its verification evidence. Pending rows are not approvals.

| Sensitive flow | Verdict | Reviewer / date | PR and evidence |
| --- | --- | --- | --- |
| Sign-in, sessions, roles and row isolation | Pending | — | — |
| Bookings, subscriptions, fees and coach payouts | Pending | — | — |
| Location, availability and activity sharing | Pending | — | — |
| Matching, minors, and trust and safety | Pending | — | — |
| AI Coach prompts, clip uploads and analysis | Pending | — | — |
| Sensitive data access and consent for enabled integrations | Pending | — | — |
