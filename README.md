# Courtside

The hub for tennis players and coaches. Project rules and the full spec summary live in [CLAUDE.md](CLAUDE.md); the original spec is [docs/courtside-spec.pdf](docs/courtside-spec.pdf).

## What's built

**Thin Coach Portal** (web), at `/coach`:
- Sign in with an emailed link (no password)
- Coach profile: bio, certifications (USPTA/PTR), playing background, hourly rate
- Schedule & Classes: recurring group clinics (days, time, player cap, price), weekly 1-on-1 availability, and a week calendar
- Earnings & Profile: Stripe Connect payouts and the bio editor

## Run it locally

Needs Node 22+ and PostgreSQL running locally.

```bash
npm install
createdb courtside                    # once
cp apps/web/.env.example apps/web/.env.local
# In apps/web/.env.local set DATABASE_URL (e.g. postgres://YOUR_MAC_USERNAME@localhost:5432/courtside)
# and AUTH_SECRET (generate one with: openssl rand -base64 32)
npm run db:migrate -w @courtside/web  # once, and after schema changes
npm run dev
```

Open http://localhost:3000 and click **Coach Portal**.

There's one app: Next.js serves the pages and runs the backend (server actions, database, auth, Stripe) in the same process. `npm run dev` starts both.

**Signing in locally:** with `AUTH_RESEND_KEY` empty, no email is sent. The sign-in link is printed in the terminal running `npm run dev`. Copy it into the browser.

**Payouts:** set `STRIPE_SECRET_KEY` to a Stripe **test** key (`sk_test_...`) with Connect enabled to try the payout setup. Without it the Payment Hub says payouts aren't configured.

## Tests

```bash
npm test                                  # unit tests (shared package)
npm run dev > /tmp/courtside-dev.log 2>&1 &
npm run test:e2e -w @courtside/web -- /tmp/courtside-dev.log /tmp/courtside-shots   # browser test
```

## Layout

```
apps/web          Next.js website + Coach Portal (frontend and backend)
packages/shared   TypeScript shared with the future mobile app: tiers, fees, validation, schedule logic, design tokens
```
