# 0007: Calculate a Courtside rating from confirmed scores

- **Status:** Proposed
- **Date:** 2026-12-26

## Context

Competition needs explainable ratings for division placement and matching.
The current Player Card stores an optional self-reported UTR in
`player_profile.utr`; the Challenge ratings are sample data. Neither is a
verified rating or a match history. Official UTR and WTN integrations require
a signed partnership.

The founder's Courtside bot operating manual (`bot_ops.pdf`, pp. 1, 32)
changes v1 from `CLAUDE.md` and `docs/courtside-spec.pdf`: add flex leagues,
the Gauntlet and Honor Score; match on Courtside rating rather than UTR; and
omit Local Challenge Ladders for v1. Challenge activity leaderboards are
separate from competition standings and skill ratings.

## Options considered

- Self-report only: useful at sign-up, but does not respond to actual results.
- Import official ratings: depends on rights and partner access we do not have.
- Glicko: models uncertainty more fully but adds tuning and processing rules.
- **Elo with an explicit provisional confidence label:** easy to explain and
  replay from a match history.

## Decision

- Keep the formula in one versioned module in `packages/competition`. Seed
  from a self-assessed level, self-reported NTRP or self-reported UTR using
  versioned pilot-calibrated level bands; default to 1500 without an input.
  Validate the bands in season simulations before launch. Self-reports seed
  once; profile edits do not reset the rating.
- Maintain separate singles and doubles ratings and confidence; mixed doubles
  shares the doubles pool. For rating `R` against opponent rating `O`, expect
  `E = 1 / (1 + 10^((O - R) / 400))`. Apply `R' = R + K × (S - E)`, where
  `S` is 1 for a win or 0 for a loss. Compute both sides from pre-match ratings.
  Use `K = 40` for the first five rated results (provisional), then `K = 20`
  (established), separately per pool. For doubles and mixed, use each side's
  mean pre-match rating to compute expectations and apply each player's own `K`.
- Rate played league and explicitly rated Gauntlet results only after opponent
  confirmation or a reviewed dispute resolution that confirms the score.
  Unconfirmed scores, casual matches, hitting sessions, no-shows and forfeits
  do not change skill ratings. An unanswered report goes to dispute after 48
  hours; it does not auto-confirm. Only authorized moderators can resolve a
  dispute; audit the actor, reason, timestamp and before/after decisions.
- Record each result revision, formula version and before/after ratings
  idempotently. Replay confirmed events in stable confirmation order after
  corrections so later ratings remain explainable.
- Restrict under-18 players to junior divisions and junior-only matching;
  no adult–minor matching outside coach-run classes. Default minors' ratings
  and match history to private and enforce COPPA parental consent before
  collecting covered data from under-13 players.
- Enforce blocks server-side in matchmaking and reject score and Honor Score
  submissions between blocked players. Route existing score disputes through
  moderators. Honor Score stays separate from skill: blind individual
  submissions and identities and publish only delayed aggregate averages
  after at least five ratings, never a per-match change.

## Consequences

Use Courtside rating and confidence for placement and matching, never as
official UTR or WTN. Before v1, simulate a full season and test rating-pool
isolation, duplicate confirmations, moderator replay, minor privacy, blocks
and blind Honor Score aggregation.
