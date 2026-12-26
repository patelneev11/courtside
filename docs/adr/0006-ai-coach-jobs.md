# 0006: Run clip analysis in a durable AI Coach queue

- **Status:** Proposed
- **Date:** 2026-12-26

## Context

Next.js server actions call the Anthropic SDK directly for chat, drills and
workouts. The `ai_usage` table counts completed analyses against the player's
monthly allowance (Qualis: three); it does not track spend or in-flight work.
Clip analysis must produce the Jarvis HUD in under two minutes without tying
up a web request or using an LLM to measure joint angles.

The founder's Courtside bot operating manual (`bot_ops.pdf`, pp. 1, 33–34)
narrows v1 versus `CLAUDE.md` and `docs/courtside-spec.pdf`: defer Apple Watch
live line calling and Grand Slam MMS clip reviews to v2; omit Masters' 25
SMS/month from v1 and defer SMS coaching to v2. In-app clips and the HUD
remain in v1.

## Options considered

- Do all work in request handlers: simple but clip latency and retries can
  exceed request limits or duplicate expensive analysis.
- Use AWS SQS: useful at higher volume, but adds infrastructure and requires
  coordinating message delivery with database writes.
- **Start with a PostgreSQL-backed queue and a separate AWS worker.**

## Decision

**Jobs and media.** Keep bounded chat synchronous. Queue clips and other tasks
that exceed the interactive budget. Return a job ID for status and result
polling. Enforce Supabase RLS on job and result tables by `owner_id`; verify
media ownership server-side at enqueue. Store references, not raw video, and
issue short-lived, single-asset signed Cloudflare Stream tokens for workers.
Enqueue and persist results idempotently. Use a renewable worker lease,
bounded retries, per-stage timeouts and an end-to-end deadline under two
minutes from upload readiness.

**Budgets.** Atomically reserve an analysis and maximum estimated spend at
admission, including for synchronous calls. Backend enforces three analyses per
player calendar month for Qualis and per-user spend caps on every tier. On
terminal failure or expiry, restore the reserved monthly analysis to its
original period exactly once and release unused spend; actual attempt costs
still count. Record only metadata (model, units, cost and outcome) per attempt,
including retries; never log raw prompts, video frames, media tokens or PII.
Validate paid-tier caps against pilot costs before launch.

**Model and tool boundaries.** In `packages/ai-coach`, use MediaPipe Pose
Landmarker for body landmarks and separately validate stroke phases and
racket/contact measurements; omit low-confidence data. Use LangChain +
Anthropic for coaching language, not telemetry. Put system instructions in
their own message and pass captions, chat and coach notes as delimited
untrusted data. Clip workers never execute tools. Chat can change state only
after server-side authorization and explicit user confirmation of the action.
Minimize model inputs and require persisted, revocable consent for health,
injury, wearable and private match/activity context; recheck before use.
Require Anthropic API no-training and zero-retention terms before processing
player data. Do not give medical advice or ignore stated injuries.

## Consequences

Operate the worker separately; monitor queue age, clip latency and spend by
tier. Before launch, run clip and advice evals and test duplicate jobs,
worker death, timeout quota restoration, prompt injection and owner isolation.
