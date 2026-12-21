# CLAUDE.md — Courtside

Courtside is a central hub for tennis players, with a separate side for coaches. It is built on multiple APIs.

This file is built from two repos. Both apply to every task in this project:
- **Karpathy guidelines** (https://github.com/multica-ai/andrej-karpathy-skills): *how* to write code. Also installed as the `karpathy-guidelines` skill.
- **The Agency** (https://github.com/msitarzewski/agency-agents): *who* does each job. All agents are installed in `~/.claude/agents`.

The spec is `docs/courtside-spec.pdf` ("Revamped & Minimalized Courtside"). The summary below follows it. If they ever disagree, the PDF wins; flag the difference to the user.

---

## Rules for the spec

- Build only what the spec describes. Never invent features, screens, tabs or flows.
- When the spec is silent or unclear, ask. Don't fill gaps with guesses. Open questions are listed at the end of this file.
- When the user gives sketches or mockups, match them exactly. Don't improvise layouts.
- Nothing from the abandoned first attempt (`~/courtside`, Nov 2026: Expo, Gemini, Garamond, ecru palette) is binding. Don't reuse it.
- Every feature has a pricing tier. Check the tier tables before building, and gate access on the server, not only in the UI.

---

## How to write code (Karpathy guidelines)

These bias toward caution over speed. For trivial tasks, use judgment.

### 1. Think before coding
**Don't assume. Don't hide confusion. Surface tradeoffs.**
- State your assumptions explicitly. If uncertain, ask.
- If there are several interpretations, present them. Don't pick one silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop, name what's confusing, and ask.

### 2. Simplicity first
**Minimum code that solves the problem. Nothing speculative.**
- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

### 3. Surgical changes
**Touch only what you must. Clean up only your own mess.**
- Don't "improve" adjacent code, comments or formatting.
- Don't refactor things that aren't broken.
- Match the existing style.
- Mention unrelated dead code. Don't delete it.
- Remove imports, variables and functions that *your* change made unused.

Test: every changed line traces directly to the user's request.

### 4. Goal-driven execution
**Define success criteria. Loop until verified.**
- "Add validation" → write tests for invalid inputs, then make them pass.
- "Fix the bug" → write a test that reproduces it, then make it pass.
- "Refactor X" → tests pass before and after.

For multi-step work, state a brief plan first:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
```

---

## Who does what (The Agency)

Hand each piece of work to the specialist agent whose role fits it, using the agent's exact name. The user has approved using these agents for this project.

| Work | Agent |
|------|-------|
| Breaking the spec into tasks, scoping each build step | Senior Project Manager |
| Running a multi-step build end to end | Agents Orchestrator |
| Overall architecture, service boundaries | Software Architect |
| Next.js frontend, all tabs and screens | Frontend Developer |
| iOS/Android apps, Apple Watch companion | Mobile App Builder |
| App Store / Play Store signing, submission, releases | Mobile Release Engineer |
| Line-calling computer-vision model | AI Engineer + Model QA Specialist |
| Gear affiliate feeds and links (Awin, brands, Amazon) | Backend Architect |
| Visual design: palette, type, silhouettes, cards | UI Designer |
| Layout foundations, design tokens, light/dark CSS | UX Architect |
| Node.js backend, APIs, data model | Backend Architect |
| PostgreSQL / Supabase schema and queries | Database Optimizer |
| Auth.js sign-in, sessions, player vs coach roles | Identity & Access Engineer |
| Stripe subscriptions, booking fees, split payments, Stripe Connect payouts | Payments & Billing Engineer |
| AI Coach, LangChain + Anthropic API, drills, workout logs, playstyle analysis | AI Engineer |
| Club APIs, Strava, Google Maps, Twilio, Resend, OneSignal integrations | API Tester (testing), Backend Architect (building) |
| Cloudflare Stream video upload and playback | Video Streaming Engineer |
| Jarvis HUD video overlays (motion tracking, scrubber, callouts) | Frontend Developer + AI Engineer |
| AWS hosting, CI/CD, Sentry | DevOps Automator |
| Security of payments, auth, user data, video | Application Security Engineer |
| Accessibility (contrast in both modes, keyboard, screen readers) | Accessibility Auditor |
| Code review before calling work done | Code Reviewer |
| Final check that a feature really works | Reality Checker |

Agents follow the Karpathy rules above too. Give every agent the relevant spec section and its success check. Verify each result yourself before reporting it done. For Anthropic API work, use the current Claude models and check the API docs; don't work from memory.

---

## Spec summary

### Tech stack (players)
| Area | Choice |
|------|--------|
| Frontend | Next.js |
| Backend | Node.js |
| Error logging | Sentry |
| Code hosting | GitHub |
| AI agent | LangChain + Anthropic API |
| Database | PostgreSQL on Supabase |
| Auth | Auth.js |
| Hosting | AWS |
| Geolocation | Google Maps |
| Push + email | Resend & OneSignal |
| SMS/MMS | Twilio |
| Payments | Stripe |
| Club APIs | PlayYourCourt, CourtReserve, PlayByPoint, Club Automation, Rec |
| Challenge | Strava |

**Platforms:** website (Next.js) **and** native iOS/Android apps, plus an Apple Watch (watchOS) companion for line calling in V1. The mobile framework is not yet decided (see open questions).

**Added for coaches:** Stripe Connect (Express/Custom accounts, split payments, 1099 tax handling); Cloudflare Stream (tutorials and 1-1 video feedback); Twilio & OneSignal bulk roster SMS/push broadcasts.

### Player pricing
| | **Qualis** | **Masters** | **Grand Slam** |
|---|---|---|---|
| Price | $0/mo | $9.99/mo or $79.99/yr | $19.99/mo or $149.99/yr, 1-month free trial |
| Platform fee | 8% per booking + Stripe fees | 1.5% per booking + Stripe fees | None, Stripe fees only |
| Marketplace & booking (courts, lessons, classes, market search) | Yes | Yes | Yes, plus priority access to coach classes and peak-hour courts |
| In-app chat with booked coaches | Yes | Yes | Yes |
| Strava logging | Basic | Yes | Yes |
| AI analyses | 3 per month | Expanded AI toolkit: custom drills, workout logs, playstyle analysis, gear recs | Unlimited: deep playstyle analysis, dynamic workout logs, personalized drills, gear/racket matching |
| SMS/Messages AI Coach | No | Text only, 25 SMS/mo, no MMS video reviews | Unlimited SMS/MMS video clip reviews, auto-saved to app |
| Weather/surface alerts | No | Yes | Yes |
| Wearable syncing | No | Basic: heart rate + Strava, no live line calling | Full: live line calling, heart rate, sleep changes, Strava |
| Calendar integration | No | No | Yes |

### Player tabs
1. **Home**
   - *Personalized Daily Dashboard:* upcoming court bookings, lessons and coach-hosted classes, with one-tap "Book Again" shortcuts.
   - *Live Weather & Court Surface Alerts:* proactive rain/wind notifications with instant suggestions to switch to nearby indoor courts.
   - *Today's Training Snapshot:* scheduled workout logs, assigned drills and active Strava Challenge progress.
   - *Quick AI Assistant Bar:* one tap to ask the AI agent to book a court, generate a drill or search for gear.
2. **Book**
   - *Court Bookings:* live availability from partner clubs' APIs; Stripe payment; optional split-payment links for doubles/hitting partners.
     - Partner rollout: (1) independent/municipal clubs and park districts, starting around the Chicago northwest suburbs, on CourtReserve or PlayByPoint, or small clubs still on spreadsheets, connected through webhooks or a lightweight admin portal; (2) mid-sized indoor tennis centers, pitched in fall/winter. Large national chains (e.g. Life Time) come later.
   - *Book a Coach:* local coaches by player location; profiles reviewable before buying a lesson; Stripe payment. Ties into Courtside for Coaches.
   - *Tournaments:* browse USTA and club-run tournaments. USTA has no public registration API, so V1 indexes public USTA tournament listings (dates, locations, deadlines) for discovery and deep-links to the tournament's page on playtennis.usta.com for registration and payment. No in-app USTA checkout.
   - *Join a Class:* join with a coach's class code; reminders from coach and club; feedback via Message Coach; feedback is summarized and, if the player approves, pinned as things to improve; coaches assign workouts, drills and "homework".
   - *Gear & Racket Marketplace:* search and compare rackets, strings, shoes and accessories across retailers; AI gear/racket matching by swing style, skill level, injury history and court playstyle.
     - **Affiliate model only in V1:** link out to stores. Courtside holds no inventory and handles no shipping or exchanges.
     - Retailers, in order: Midwest Racquet Sports and Tennis-Point first (Awin affiliate programs with daily product feeds); then direct brand programs (Wilson, Babolat, Head) and Amazon Associates for balls, overgrips and accessories. Not Tennis Warehouse for now (pauses applications, requires exclusivity).
3. **Challenge**
   - *Strava Challenge Syncing:* logs court time, distance and calories toward weekly/monthly community milestones.
   - *AI Matchmaking:* pairs local players of similar UTR by location and open court availability.
   - *Local Challenge Ladders:* city and club leaderboards with verified match score reporting and ranking progression.
4. **AI Coach**
   - *In-app AI Coach chat* for asking about findings and issues.
   - *SMS/Messages integration (by tier):* text the AI Coach from the phone's Messages app; send MMS video clips that auto-save to the app, with feedback returned in Messages.
   - *Personalized Drill Generator:* on-court drills based on recent match weaknesses or coach notes.
   - *Dynamic Workout Logs:* tennis conditioning, footwork and gym sessions; 3-, 5- or 7-day plans from the player's equipment, entered as text, a photo of equipment, or the name of their local gym.
5. **Analytics**
   - *Wearable Syncing & Biometrics:* live line calling from phone input, shown on the wearable; heart rate zones; recovery/sleep changes; Strava metrics.
   - *Live line calling (how it works):*
     - The player mounts their phone on the fence behind the baseline, ~6–8 ft high, angled slightly down, so the camera sees all four court lines unobstructed.
     - At setup, a computer-vision model calibrates the white court lines.
     - During play it tracks the ball's 2D trajectory and bounce deceleration and triggers an audio/visual "OUT" call within ~0.5 s.
     - **Apple Watch (watchOS) is mandatory for V1:** shows IN/OUT calls, lets the player challenge close calls, and tracks match score on the wrist.
     - **Phase 2:** Garmin (Connect IQ) and Wear OS (Samsung/Pixel).
     - Whoop has no screen. It only feeds recovery/HR data into Analytics.
   - *Deep Playstyle Analysis:* AI breakdown of shot patterns, serve consistency, rally length and tactical strengths/weaknesses. Assigns one of: Aggressive Baseliner, Defensive Baseliner, Counterpuncher, All-Court, Serve and Volley, Big Server, with the matching traits.
6. **Profile**
   - *Player Card & Skill Rating:* UTR, dominant hand, backhand style, preferred surface, home location radius.
   - *Virtual Tennis Bag:* current rackets, string setups, string tensions. Feeds AI gear recs and stringing reminders.
   - *Connected Apps & Hardware:* permissions for Strava, wearables (Apple Watch, Whoop, Oura), Apple/Google Calendar, SMS/MMS alerts.
   - *Membership & Billing:* tier (Qualis / Masters / Grand Slam), free-trial status, saved Stripe payment methods.

**Extra features across tabs:** wearable syncing; texting the AI Coach from Messages; weather and court-surface alerts as push notifications and texts; calendar sync for lessons and court bookings.

### Coach features
1. **Personal Bio & Marketplace Profile** (LinkedIn-like): USPTA/PTR certifications, playing background, hourly rates, verified student reviews.
2. **Class Create/Manage:** recurring group clinics, player caps, waitlists, roster sync, tournament-day prep, payments per class, and a matrix for comparing students.
3. **Tutorials Library:** upload and organize instructional video series and drill breakdowns for enrolled students.
4. **1-1 Video Feedback Studio:** review student-submitted clips with the Jarvis HUD, drawing tools, angle callouts and voiceover notes.
5. **Direct Chat & Send Out Notis:** 1-on-1 student messages, plus one-tap SMS/push broadcasts for weather cancellations or open court slots.
6. **Payment Hub:** real-time earnings dashboard, automated lesson payouts, cancellation policy enforcement.

### Coach pricing
| | **Starter Coach** | **Tour Pro Coach** |
|---|---|---|
| Price | $0/mo | $29.99/mo or $299/yr |
| Commission | 10% per booked lesson/class + Stripe fees | 0%, Stripe fees only |
| Bio, Class Create/Manage, Chat, Payment Hub | Yes | Yes |
| 1-1 Video Feedback | Up to 5 reviews/mo | Unlimited, full Jarvis HUD tools |
| Tutorial uploads & drill sharing | 3 tutorial videos, max 5 min each | Unlimited |
| Notifications to students | Unlimited in-app push (OneSignal) + 25 SMS/mo | Automated SMS/push blasts |
| Priority local search placement | No | Yes |

### Coach tabs
1. **Dashboard:** today's lessons/classes (interactive if co-coached), pending 1-1 video reviews, quick send-notification button.
2. **Schedule & Classes:** calendar view of 1-on-1 availability; class roster tools.
3. **Students & Feedback:** student roster, chat threads, 1-1 video review queue.
4. **Content:** upload and manage video tutorials and drill templates.
5. **Earnings & Profile:** Payment Hub (Stripe Connect payouts/analytics), bio editor.

---

## UI/UX

### Color palette (Roland-Garros inspired)
| Role | Day Session (light) | Night Session (dark) |
|------|---------------------|----------------------|
| Background | Crisp Chalk White `#F9F9F7` | Midnight Court Charcoal `#111315` |
| Cards / surfaces | Warm gray `#EFECE6` | Dark Pine/Slate `#1A1F1E` |
| Primary (CTAs, active tabs, highlights) | Terracotta Clay Orange `#C85A32` | Illuminated Clay Orange `#E06D44` (active states, telemetry lines) |
| Secondary accent | Tournament Forest Green `#1B4332` (headers, badges, court-grid lines) | Deep Emerald `#245943` (borders, card containers) |
| Text | Deep Slate Charcoal `#1A1A1A` | Off-White Chalk `#F4F4F2`; secondary labels `#9CA3AF` |

Use these exact values as design tokens. Don't add colors outside this palette without asking.

### Typography and layout
- Clean geometric sans-serif (e.g. Inter, Plus Jakarta Sans or SF Pro) for all UI text.
- Monospace (e.g. JetBrains Mono) **only** for live metrics, UTR ratings, heart rate and biomechanical angles.
- Card-based modular layout, generous whitespace, rounded corners, zero visual clutter.

### Iconography
- **UI icons are Notion-style:** simple, thin, single-color outline icons for the sidebar, tabs, buttons and lists. They take the current text or primary color; no multicolor or filled UI icons. Use one icon set throughout, on web and mobile.
- **No stick figures anywhere**: not in drills, onboarding or tutorials.
- Use sleek, filled athletic silhouettes whenever a human form is needed: playstyle badges, animated top-down or isometric court diagrams for the Drill Generator, and stance/contact-point overlays.

### "Jarvis-like" video & biomechanics HUD
Shown on uploaded clips in the AI Coach and Analytics tabs, and in the coach's Video Feedback Studio:
- glowing clay-orange and forest-green tracking lines for shoulder rotation, hip turn, knee bend and racket swing path;
- floating callout tags with live joint angles, contact-point height and racket-head speed;
- a frame-by-frame scrubber that snaps to stroke phases (unit turn, contact, follow-through);
- a side-by-side silhouette comparison of the player's motion against ideal form.

---

## Build order

Launch a **thin Coach Portal** first, right before the Player App, so players have coaches and classes to book on day one. Then the Player App. The full coach feature set follows.

**Thin Coach Portal contains only:**
- Personal Bio & Marketplace Profile
- Class Create/Manage and Schedule (1-on-1 availability calendar)
- Payment Hub with Stripe Connect payouts

Video Feedback Studio, Tutorials Library, broadcasts and the student comparison matrix come after the Player App launch.

## Decisions

- **Share code as much as possible; efficiency matters.** Phone apps use React Native/Expo (one codebase for iOS and Android). Anything platform-independent (pricing, tier gating, fees, validation, design tokens, API types) lives in `packages/shared` and is used by both web and mobile. Only the Apple Watch app (Swift) and the camera/line-calling module (native module inside the Expo app) are platform-specific.
- **Line calling: we build our own** computer-vision model. SwingVision has no public API. It runs on-device (target ~0.5 s per call) and ships as the last V1 feature. The user will do real-court testing; plan for test footage collection early.

## Repo layout

npm workspaces monorepo:
```
apps/web          Next.js: website, Coach Portal (/coach) and Player App website (/home, /book, ...)
apps/mobile       Expo: iOS/Android player app (added when the Player App starts)
packages/shared   pure TypeScript shared by web and mobile: tiers, fees, entitlements, schemas, design tokens
```
Rules: no platform code in `packages/shared` (no React, Node or DOM APIs). Money is integer cents everywhere. Tier gating is enforced on the server using `packages/shared` entitlements.

---

## Before launch (AWS)

- Rate-limit sign-in emails per IP and per address (app throttle or WAF rule), or anyone can make us email anyone.
- Proxy (CloudFront/ALB) must forward the `Host` header, or Server Actions are rejected; otherwise set `experimental.serverActions.allowedOrigins`.
- Set `AUTH_URL` (https origin), `AUTH_SECRET`, `AUTH_RESEND_KEY`, `AUTH_EMAIL_FROM`, `STRIPE_SECRET_KEY` (live), and `DATABASE_URL` (Supabase pooler; also needed by `next build` in CI).
- Stripe Connect accounts created with test keys don't exist in live mode; coaches will see "Reconnect payouts".

## Definition of done

A feature is done when:
1. it matches the spec (and sketches, if given), including its tier gating,
2. it works in both Day and Night Session modes, on every platform it ships on (web, iOS, Android, Apple Watch),
3. its success check passes and has been run, not assumed,
4. Code Reviewer and Reality Checker have passed it,
5. the diff contains only changes the request needs.
