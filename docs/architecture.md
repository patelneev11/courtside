# Courtside architecture

## Overview and status

Courtside connects tennis players, coaches and clubs for booking, competition, activity tracking and AI coaching. **Today**, this is an npm workspaces monorepo with two workspaces: `apps/web` and `packages/shared`. Next.js serves the player site and Coach Portal and runs the backend in the same app through server actions and route handlers. Auth.js, database access, migrations and provider calls are currently co-located there.

**Target (proposed):** The Bot Operating Manual describes a Next.js web client and native mobile clients backed by a Node.js API with separate domain, data and integration packages. The layout and dependency rules below describe that target, not paths already shipped or a mandate to move code now. Foundation ADRs **0001–0007** are authored separately; see [Foundation decisions](#foundation-decisions) for pending topics.

## System design

Target logical components (not separate deployables unless an ADR says so):

```text
Apple Watch companion <--> apps/mobile (iOS / Android)
                                  |
apps/web (player + coach)         |
              |                   |
              +---- generated API client ----+
                                              v
        services/api (Node.js; today co-located in apps/web)
          | Auth.js, roles, bookings, tiers, notifications
          |
          +-- packages/shared: entitlements, fees and validation
          +-- packages/db ------------------> Supabase PostgreSQL (RLS)
          +-- packages/integrations --------> Stripe / Stripe Connect, club APIs,
          |                                  Cloudflare Stream, Twilio, Resend,
          |                                  OneSignal, Google Maps
          |                                  Strava: original spec only; not in pilot
          +-- packages/ai-coach ------------> LangChain / Anthropic API + pose estimation
          |   Queued jobs, timeouts, cost logging, Backend-supplied tier caps
          +-- packages/competition: leagues, matching, ratings, Honor Score
          +-- packages/activity: sessions, feed, challenges, leaderboards, Season Wrapped
```

Web and mobile use the same API contract and design tokens. The Apple Watch companion pairs with the mobile app for session recording; it does not imply pilot support for live line calling. The proposed runtime is AWS, with Supabase for PostgreSQL and Sentry for error monitoring.

### Invariants

- **Entitlements are enforced on the server.** The API uses `packages/shared` tier rules and enforces access, fees and usage limits. Client gating is presentation only. AI jobs enforce the tier caps supplied by Backend and log model-call costs.
- **Money is integer cents** in application logic, persisted amounts and API contracts. Fee rates use basis points.
- **Database owns schema, migrations and RLS.** User-data tables require row-level security policies; other owners request schema changes from Database.
- **External providers sit behind interfaces.** Business logic does not call vendor SDKs. Integrations owns provider clients and webhook verification; AI Coach owns its model clients.
- **Club booking uses one adapter contract:** `getAvailability`, `hold`, `book`, `cancel`. If there is no API access, deep-link to the club's own booking page rather than treating it as a Courtside booking.

## Repo layout

### Current

| Path | Contents |
| --- | --- |
| `apps/web/` | Next.js player site and Coach Portal; server actions and `src/app/api/` routes, `src/auth.ts`, `src/lib/`, `src/db/`, `drizzle/` migrations and `e2e/` scripts. Next.js, Drizzle, TypeScript and ESLint configs live here. |
| `packages/shared/` | Platform-independent TypeScript: tiers, fees, schemas, time and scheduling helpers, geolocation helpers and design tokens. |
| `docs/` | [Product spec](spec/courtside.md), [source PDF](courtside-spec.pdf) and this architecture reference. |
| Repository root | `package.json` and `package-lock.json` (npm workspaces); `.gitignore`, `README.md` and `CLAUDE.md`. |

### Target and ownership

Paths marked **Proposed** do not yet exist. Owners apply to the responsibility now, even when the code is still co-located under `apps/web`.

| Path or responsibility | Status | Accountable owner | Boundary |
| --- | --- | --- | --- |
| `apps/web/` | Exists | Web Engineer | Player, coach and public web screens. |
| `apps/mobile/` | Proposed | Mobile Engineer | iOS, Android and Apple Watch companion; device features and mobile screens. |
| `packages/shared/`, shared contracts, root repo configuration | Exists | Architect | Platform-independent contracts and common rules; Backend owns tier enforcement. |
| `packages/ui/`, `docs/design/` | Proposed | UI/UX | Design tokens and components, icons, silhouettes, screen specs and visual review. Tokens currently live in `packages/shared`. |
| `services/api/` | Proposed | Backend | Auth, roles, bookings, lessons, classes, marketplace, notifications, tiers and generated API client. Architect approves the shared API contract. |
| `packages/db/` | Proposed | Database Engineer | Supabase schema, migrations, RLS, indexes and seeds. |
| `packages/integrations/`, provider webhook handlers | Proposed package | Integrations Engineer | Payments, messaging, maps, video, health data and club adapters. Architect approves provider interfaces. |
| `packages/ai-coach/` | Proposed | AI Engineer | Clip and pose analysis, HUD data, playstyle, drills, workout logs, gear matching and coach chat. |
| `packages/competition/` | Proposed | Competition Engineer | League seasons, standings, playoffs, Gauntlet, matching, ratings and Honor Score. |
| `packages/activity/` | Proposed | Activity & Social Engineer | Session logging, social feed, kudos, challenges, leaderboards and Season Wrapped. |
| `tests/e2e/`, `tests/competition/`, `tests/ai-coach-evals/` | Proposed | QA | Journey evidence and fixtures; shares season simulations with Competition and model evals with AI. |
| `docs/security/`, security tests and checks | Proposed | Security & Privacy | Security, privacy and trust-and-safety review and veto. |
| `infra/`, `.github/workflows/` | Proposed | Release | AWS, CI/CD, environments, monitoring, staging, release and rollback. |
| `docs/architecture.md`, `docs/spec/`, `docs/adr/` | ADR directory proposed | Architect | System design, architecture decisions and structural PR review. |
| Product scope and human approvals | Governance | Founder / CEO | CEO scopes tickets and resolves product disputes; Founder decides scope, money and production gates. |

## Package boundaries

These rules apply to new target code. Existing co-location is not permission to add new coupling.

| Consumer | May depend on | Must not depend on or do |
| --- | --- | --- |
| Web and mobile | Generated, client-safe API client; `packages/ui`; platform-neutral exports from `packages/shared`. | Import API server code, data access or provider SDKs. Screens render state and call the API; they do not implement domain rules. |
| Watch companion | Mobile companion interface and native watch/device APIs. | Reach into backend packages or implement server entitlement rules. |
| `packages/shared` | Platform-neutral TypeScript and validation. | React, Node.js or DOM APIs; application, database or provider code. |
| `packages/ui` | Shared tokens and client-side UI primitives. | Data access, provider calls or server business logic. |
| `services/api` | Shared rules, Database-owned data access, integration interfaces and domain package entry points. | Direct third-party SDK calls or changes to schema, migrations or RLS. |
| `packages/db` | Database tooling, PostgreSQL and shared types where needed. | UI, API routes, provider SDKs or application workflows. Only Database owns data-model changes. |
| `packages/integrations` | Provider SDKs and the shared interface types. | UI or product rules such as computing fees or deciding tier access. |
| `packages/ai-coach` | Model and pose tooling, shared types and supplied ports for data, video and tier caps. | Change tier policy or schema; call non-model vendors directly. |
| `packages/competition`, `packages/activity` | Shared types and agreed domain/service contracts supplied by the backend; Activity consumes Competition results for Season Wrapped. | Import app implementations, provider SDKs or migration definitions; bypass server access controls. |

## Governance

### Foundation decisions

Foundation ADRs **0001–0007** are tracked separately. Consult the accepted ADR in `docs/adr/` by topic once published: mobile framework, API style and client generation, monorepo tooling, payments and subscriptions, club adapter contract, AI jobs and cost controls, and the Courtside rating method. This document does not assign ADR numbers to topics or decide their outcomes.

Before adding a table, API endpoint, integration, dependency or cross-package change, obtain Architect approval on a short ADR at `docs/adr/NNNN-title.md`. Keep it to **one page maximum**: problem, options, decision.

### PR and release gates

1. The CEO assigns one owner, allowed paths and acceptance criteria. Work goes through a branch and PR, never directly to `main`.
2. Architect and QA review every PR. Security & Privacy reviews sensitive flows (including auth, payments, location, health, minors, uploads and AI inputs) and can veto a merge. UI/UX signs off on visual changes and their light/dark evidence.
3. Release merges only after required approvals and passing checks, deploys to staging and runs smoke tests. Development and testing use sandbox providers and fake data.
4. Founder approval is required for production releases, switching to live provider keys, production database migrations, App Store or Google Play submissions, and signing partner agreements or using a partner's API. Release prepares the rollout and rollback plans; approval is not delegated to a bot.

### Spec and pilot scope

The [Markdown spec](spec/courtside.md) records the original product requirements; [`CLAUDE.md`](../CLAUDE.md) summarizes them and records earlier build guidance. The Bot Operating Manual proposes a **booking-first pilot**, in contrast with the thin-Coach-Portal-first order in `CLAUDE.md`. It proposes first-party activity instead of Strava and a Courtside rating based on confirmed results, with official UTR/WTN sync only after a partnership. It defers live line calling and SMS/MMS coaching beyond the pilot while keeping in-app clip analysis.

Use accepted ADRs for technical decisions and CEO direction for pilot scope where these sources differ. Escalate unresolved technical conflicts to the Architect and product conflicts to the CEO; do not treat deferred or pending items as approved implementation work.
