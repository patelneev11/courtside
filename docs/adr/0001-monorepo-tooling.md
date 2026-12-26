# ADR 0001: Monorepo tooling

## Status

Proposed — records the npm workspace setup already in use.

## Problem / Context

Courtside needs to evolve its web app, future phone app, and shared TypeScript
code together. A change to fees or validation should not require publishing
a package and coordinating upgrades across repositories.

The root [package manifest](../../package.json) already defines `apps/*` and
`packages/*` as npm workspaces, with one root `package-lock.json`.
`apps/web` and `packages/shared` are present; `apps/mobile` is planned.

## Options considered

- **npm workspaces and package scripts:** Already installed and configured;
  handles local dependencies and a single lockfile. No task graph or remote
  build cache.
- **npm workspaces plus a task runner (Turborepo or Nx):** Adds task ordering
  and caching as the repo grows, but brings configuration and maintenance
  before there is a demonstrated need.
- **Separate repositories:** Independent tooling and releases, but shared
  changes would require publishing packages and coordinating upgrades.

## Decision

Keep npm workspaces and the root lockfile. Use `npm ci` from the repo root.
Keep scripts with their owning workspaces: root `dev` and `build` target
`@courtside/web`, and root `test` and `typecheck` delegate to workspaces
that define those scripts. Add the phone app under `apps/mobile` when it
is built, not as part of this decision.

Use `@courtside/shared` for platform-independent code such as tier rules,
fees, validation, scheduling, and design tokens. Keep React, Node.js and
browser APIs out of that package. This ADR does not move existing code
into the additional services or packages proposed in the bot playbook.

## Consequences

- Apps can update shared rules and their consumers in a single PR without
  publishing a package. They do not have to release together.
- The shared workspace exports TypeScript source; Next.js already
  [transpiles it](../../apps/web/next.config.ts), and future consumers must
  be able to compile it.
- Package scripts stay explicit. Revisit a task runner if measured build
  or CI time makes caching or dependency-aware scheduling worthwhile.
