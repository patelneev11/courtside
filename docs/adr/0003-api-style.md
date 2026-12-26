# ADR 0003: API style

## Status

Proposed — defines the app-facing contract; no mobile API is shipped by this ADR.

## Problem / Context

The Next.js web app currently hosts the backend. Its player and coach forms
use Server Actions, while [Auth.js](../../apps/web/src/app/api/auth) and
[Stripe webhooks](../../apps/web/src/app/api/stripe/webhook/route.ts) use
Route Handlers. Server Actions fit forms tied to the Next.js UI, but
they are not a stable contract for independently released phone apps.
The bot playbook calls for a generated client shared by web and mobile.

## Options considered

- **JSON REST with OpenAPI:** Standard HTTP methods and status codes,
  with a contract that can generate a TypeScript client. Contract and
  implementation must be kept in sync.
- **GraphQL:** Clients can request different shapes from the same schema,
  but v1 would need to maintain resolvers and field-level access control.
- **TypeScript RPC:** Convenient end-to-end inference, but sharing server
  types does not by itself define a stable wire contract across app releases.

## Decision

Use resource-oriented JSON REST for the shared app API. Define the HTTP
methods, request and response schemas, status codes, and error shapes
in OpenAPI; generate a TypeScript client for mobile and for web features
that consume this API. Implement endpoints as needed. Next.js Route
Handlers can host the first endpoints in the existing Node.js backend;
this decision does not require creating a separate `services/api` deployment.

Keep existing web-only Server Actions and integration routes. When a web
action and an HTTP endpoint expose the same operation, reuse server-side
logic rather than duplicating it or calling an action from the phone.
Validate API inputs and enforce authentication, authorization, and tier
limits on the server. Auth.js callbacks and Stripe's signed webhook
keep their provider-specific contracts.

## Consequences

- Mobile and web can use the same typed client without importing backend
  or Next.js internals. Older installed mobile clients need compatible
  responses as the API evolves.
- Endpoint changes must update the contract, regenerate the client, and
  test validation, permissions, and errors at the HTTP boundary.
- Existing web flows need not be rewritten to introduce the new API.
