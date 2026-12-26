# 0006: Run clip analysis in a durable AI Coach queue

- **Status:** Proposed
- **Date:** 2026-12-26

## Context

Next.js server actions call the Anthropic SDK directly for chat, drills and
workouts. The `ai_usage` table counts completed analyses against the player's
monthly allowance (Qualis: three); it does not track spend or in-flight work.
Clip analysis must produce the Jarvis HUD in under two minutes without tying
up a web request or using an LLM to measure joint angles.

## Options considered

- Do all work in request handlers: simple but clip latency and retries can
  exceed request limits or duplicate expensive analysis.
- Use AWS SQS: useful at higher volume, but adds infrastructure and requires
  coordinating message delivery with database writes.
- **Start with a PostgreSQL-backed queue and a separate AWS worker.**

## Decision

- Keep bounded interactive chat synchronous. Queue clip analysis and any
  other task that cannot fit the interactive request budget. The API returns
  a job ID; the owning player can poll queued, running, succeeded or failed
  status and read the result. Jobs reference authorized Cloudflare Stream
  media, not raw video in Postgres.
- Enqueue once per request key and reserve the allowance and maximum estimated
  spend in the same transaction. A worker claims a job with a short renewable
  lease, persists results once, and retries transient failures with bounded
  backoff. Set per-stage timeouts and a clip deadline shorter than two minutes
  from upload readiness, including queue wait; do not retry past that deadline.
- Backend owns per-user tier limits. Keep Qualis at three analyses per player
  calendar month; even tiers without an analysis-count limit need a spend cap.
  Apply admission control to synchronous calls too. Log model, units and cost
  for every attempt, including retries; reconcile commitments to actual spend,
  releasing unused reservations. Set paid-tier caps from pilot costs and
  approve them before launch, not as new prices or promises in this ADR.
- In `packages/ai-coach`, use MediaPipe Pose Landmarker for body landmarks;
  derive timestamped joint angles and pair them with stroke-phase detection
  and separately validated racket/contact tracking. Omit low-confidence
  measurements. Use LangChain + Anthropic for coaching language, not telemetry.
  Minimize model inputs, require consent for private match/activity context,
  and treat captions, chat and coach notes as untrusted. Do not give medical
  advice or ignore a stated injury.

## Consequences

Operate the worker separately; monitor queue age, clip latency and spend by
tier. Before launch, run the QA clip and advice evals and test duplicate jobs,
worker death, timeouts and concurrent budget requests. Live line calling and
MMS clip review are outside this v1 pipeline.
