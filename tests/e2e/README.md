# Booking journey (web)

Use the repository's Node 24 environment and a running Docker daemon. One-time setup from the repository root:

```sh
npm ci
npx playwright install chromium
```

Then run the suite from the root:

```sh
npm run test:e2e
```

The command provisions disposable PostgreSQL on loopback, applies the app migrations, starts a fresh Next.js dev server at `http://localhost:3100` (the port must be free), and cleans up on exit. It does not use any existing app database or email provider. No webhooks are required because the app also verifies completed Checkout sessions on the return page.

For a full run, export these variables through the local environment or a secret manager. Do not commit the values:

| Variable | Sandbox prerequisite |
| --- | --- |
| `E2E_GOOGLE_MAPS_API_KEY` | Non-production Google key with Places API (New) enabled. It is needed to submit a fresh Player Card. |
| `E2E_STRIPE_SECRET_KEY` | Platform test secret (`sk_test_…`); live keys are rejected. |
| `E2E_STRIPE_ACCOUNT_ID` | A test Connect coach account on that platform with charges enabled and support for destination payments. Use a dedicated sandbox account. |

Without the external credentials, the suite runs the reachable local steps and fails rather than skipping the checks it cannot complete. Sign-up uses the app's local dev magic link delivery (not real email). Independent booking tests use seeded accounts and classes so a signup outage cannot hide booking results. The paid tests use real hosted Stripe test Checkout and reconcile the result with Stripe and the booking database; no payment or callback is mocked. The suite expires open test Checkout sessions and deletes customers it creates; completed sandbox transactions remain in Stripe.

The list reporter prints results to the terminal. The report is at `tests/e2e/artifacts/html/index.html`; test screenshots are attached there and also written under `tests/e2e/artifacts/test-results/`. Open the report with `npx playwright show-report tests/e2e/artifacts/html`. See [RESULTS.md](RESULTS.md) for the recorded run and reproduction steps.

Useful filters: `npm run test:e2e -- --grep "No network"` or `npm run test:e2e -- --headed`.
