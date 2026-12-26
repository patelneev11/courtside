# ADR 0002: Mobile framework

## Status

Proposed — records the phone framework named in [CLAUDE.md](../../CLAUDE.md#decisions);
there is no mobile workspace yet.

## Problem / Context

Next.js serves Courtside's web experience, not native iOS and Android apps.
The phone apps need camera and video, notifications, and native health
integrations. Watch session recording also needs platform-specific code.
The mobile framework choice should let the teams share rules and tokens
without forcing the web, phones, and watches to share their UI.

## Options considered

- **React Native with Expo:** One TypeScript phone codebase that can reuse
  the web app's platform-independent code. Native integrations still require
  separate implementation and verification.
- **Flutter:** One cross-platform phone UI with native bridges, but the Dart
  client could not directly reuse the TypeScript shared package.
- **Separate Swift and Kotlin phone apps:** Direct platform API access, but
  two phone implementations and less direct code reuse.

## Decision

Use React Native with Expo for iOS and Android in `apps/mobile`; keep
Next.js in `apps/web`. Reuse the platform-independent schemas and design
tokens currently in `@courtside/shared`. Use the generated API client for
backend calls, with the HTTP contract described in [ADR 0003](0003-api-style.md).
Server-side rules remain authoritative.

Use native modules and development builds where device integrations need
them rather than requiring every feature to run in Expo Go. Keep watch
companions native: Expo is the phone framework, not the watch runtime.

**V1 scope divergence:** [CLAUDE.md](../../CLAUDE.md) and the
[Courtside spec](../courtside-spec.pdf) include live line calling on
wearables in V1, with Apple Watch as a target. The founder's *Courtside bot
operating manual* (`bot_ops.pdf`, “Spec risks,” p. 33; not checked into
this repo) defers live line calling to V2. That deferral does not apply
to watch session recording. Reconcile the spec and `CLAUDE.md` with the
manual before planning line-calling work.

## Consequences

- Most phone UI can be maintained in one codebase. Share portable logic
  and tokens, not Next.js pages or browser-specific components.
- Apple Health, Health Connect, and watch integrations still need
  platform-specific permission handling and device testing.
- Native code and configuration still have separate iOS and Android build
  and release requirements. This decision does not create either app.
