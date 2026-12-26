# 0007: Calculate a Courtside rating from confirmed scores

- **Status:** Proposed
- **Date:** 2026-12-26

## Context

Competition needs explainable ratings for division placement and matching.
The current Player Card stores an optional self-reported UTR in
`player_profile.utr`; the Challenge ratings are sample data. Neither is a
verified rating or a match history. Official UTR and WTN integrations require
a signed partnership.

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
- For rating `R` against opponent rating `O`, expected score is
  `E = 1 / (1 + 10^((O - R) / 400))`. Apply `R' = R + K × (S - E)`, where
  `S` is 1 for a win or 0 for a loss. Compute both sides from pre-match ratings.
  Use `K = 40` for the first five rated results (provisional), then `K = 20`
  (established). For doubles and mixed, use the mean pre-match rating for each
  side to compute expectations and apply each player's own `K`.
- Rate played league and explicitly rated Gauntlet results only after opponent
  confirmation or a reviewed dispute resolution that confirms the score.
  Unconfirmed scores, casual matches, hitting sessions, no-shows and forfeits
  do not change skill ratings. An unanswered report goes to dispute after 48
  hours; it does not auto-confirm.
- Record each result revision, formula version and before/after ratings
  idempotently. Replay confirmed events in stable confirmation order after
  corrections so later ratings remain explainable.

## Consequences

Show the Courtside rating and its confidence, never as official UTR or WTN.
Use it for division placement and as one input to matching; anonymous Honor
Score stays separate and is shown only as an average after five ratings.
Run full-season simulations covering seeds, fair placement, team results,
duplicate confirmations, disputes and corrections before shipping v1.
