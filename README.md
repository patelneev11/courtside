# Courtside

The hub for tennis players and coaches. Project rules and the full spec summary live in [CLAUDE.md](CLAUDE.md); the original spec is [docs/courtside-spec.pdf](docs/courtside-spec.pdf).

## What's built

**Thin Coach Portal** (web), at `/coach`:
- Sign in with an emailed link (no password)
- Coach profile: bio, certifications (USPTA/PTR), playing background, hourly rate
- Schedule & Classes: recurring group clinics (days, time, player cap, price), weekly 1-on-1 availability, and a week calendar
- Earnings & Profile: Stripe Connect payouts and the bio editor
- Each class gets a 6-character join code that players use to book

**Player App** (web), at `/home`:
- Sign in with Google or an emailed link; a 3-step Player Card on first visit
- Home: upcoming lessons and classes with Book Again, weather and wind alerts with nearby indoor courts (Masters and Grand Slam), today's workout and drills, and a quick AI Coach bar
- Book: coaches near you (by home location and radius), coach profiles, 1-on-1 lesson booking, join a class by code, Stripe Checkout with the tier's booking fee
- AI Coach: chat, Drill Generator with an animated court diagram, and 3/5/7-day workout plans from text, a photo of your equipment, or your gym. Qualis gets 3 analyses a month
- Profile: Player Card, Virtual Tennis Bag with restring reminders, Membership & Billing (Stripe subscriptions, Grand Slam free month, saved cards)
- Challenge and Analytics are placeholders until Strava, wearables and line calling are built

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

Open http://localhost:3000 and pick **I'm a player** or **Coach Portal**.

There's one app: Next.js serves the pages and runs the backend (server actions, database, auth, Stripe) in the same process. `npm run dev` starts both.

**Signing in locally:** with `AUTH_RESEND_KEY` empty, no email is sent. The sign-in link is printed in the terminal running `npm run dev`. Copy it into the browser.

**Keys the Player App uses:** `ANTHROPIC_API_KEY` (AI Coach), `GOOGLE_MAPS_API_KEY` with the Places API (New) enabled (locations and indoor courts), `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` (Google sign-in; redirect URI `http://localhost:3000/api/auth/callback/google`), and the Stripe test keys. Weather uses Open-Meteo and needs no key.

**Stripe webhooks locally:** run `stripe listen --forward-to localhost:3000/api/stripe/webhook` and put its `whsec_...` in `STRIPE_WEBHOOK_SECRET`. Without it the app still confirms payments when the player returns from Checkout, but cancellations made in Stripe won't reach the app until the player opens Membership.

**Payouts:** set `STRIPE_SECRET_KEY` to a Stripe **test** key (`sk_test_...`) with Connect enabled to try the payout setup. Without it the Payment Hub says payouts aren't configured.

## Tests

The Player App test seeds its own coach, makes real Anthropic and Stripe test-mode calls (a few cents of AI usage), and deletes its data afterwards.

```bash
npm test                                  # unit tests; add TEST_DATABASE_URL for the database and API tests
npm run dev > /tmp/courtside-dev.log 2>&1 &
npm run test:e2e:auth -w @courtside/web -- /tmp/courtside-dev.log /tmp/courtside-shots   # sign-up, roles and app sign-in
npm run test:e2e -w @courtside/web -- /tmp/courtside-dev.log /tmp/courtside-shots   # Coach Portal browser test
BASE=http://localhost:3000 npm run test:e2e:player -w @courtside/web -- /tmp/courtside-shots   # Player App browser test
BASE=http://localhost:3000 npm run test:e2e:screens -w @courtside/web -- /tmp/courtside-shots  # sample-data screens, per tier
```

`TEST_DATABASE_URL` is any local Postgres whose user may create databases, e.g. `postgres://YOUR_MAC_USERNAME@localhost:5432/postgres`. The tests create a throwaway database and drop it afterwards.

Screens marked **Sample data** (Challenge, Analytics, Messages, reviews, courts, tournaments, gear, text coach, connected apps) have a frontend only. Their data comes from `apps/web/src/lib/sample/`, where each function has the exact shape the backend should return, and their forms post to stubs in `apps/web/src/app/(player)/todo-actions.ts`.

## API

- `GET /api/v1/me`: the signed-in user and their roles (`player`, `coach`, `club_admin`), by web cookie or `Authorization: Bearer <token>`.
- App sign-in (PKCE): open `/mobile/authorize?redirect_uri=courtside://auth&code_challenge=…&code_challenge_method=S256&state=…` in the system browser, then `POST /api/v1/auth/mobile/token` with `{ code, codeVerifier }` for a token.
- `club_admin` is only granted by hand: `npm run db:grant-club-admin -w @courtside/web -- someone@example.com`.

## Layout

```
apps/web          Next.js website + Coach Portal (frontend and backend)
packages/shared   TypeScript shared with the future mobile app: tiers, fees, validation, schedule logic, design tokens
```
