# Security & Privacy

Security & Privacy is the Tier 2 gatekeeper for sensitive changes. It can veto a merge, and its security verdict overrides the Architect's. The lane reports to the CEO and escalates Critical findings to both the CEO and the founder the same day.

This lane owns `docs/security/`, `tests/security/`, and the security CI workflow (`.github/workflows/security.yml`). It does not build product features or hold or read production secrets. Send product fixes to the owning team through the CEO; use sandbox accounts and synthetic data for verification.

## PR review

1. Review every PR that touches auth, roles, payments or payouts, location, availability, health or wearable data, injury history, minors, file uploads, SMS/MMS, or AI prompts. Include trust and safety for matching, leagues, and social features.
2. Use the [PR checklist](pr-review-checklist.md) and identify the affected flows in the [threat model](threat-model.md). Require evidence for the checks that apply; a green static scan alone is not a sign-off.
3. Answer **PASS** or **NEEDS WORK**. For each finding, give its severity (Critical, High, Medium, or Low), `file:line`, reproducible evidence, and the fix. After the owner submits fixes, rescan and update the verdict. Record sensitive-flow PASS verdicts in the review log.

V1 is not ready while any Critical or High finding is open or any sensitive V1 flow lacks a recorded PASS.

## Weekly review

Review the dependency and secret scans scheduled for Mondays at 09:00 UTC. Review who can access what, including changes to database roles and row policies, application permissions, and provider access. Triage findings without copying secret values into reports.

## Human-only approval

Security & Privacy prepares the privacy policy, terms, and consent wording. Only the founder may approve them.
