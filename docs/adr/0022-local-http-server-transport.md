# Local HTTP server transport

Status: proposed (2026-05-31)

## Context

The `@synapse/server` package exposes route handlers as in-process functions
that take a `SynapsePersistenceStore` and return `{ status, body }`. The store
is implemented on `node:sqlite` and therefore runs only in a Node process, not
in the browser. The `@synapse/web` package is browser React and, by the import
boundary (`scripts/check-boundaries.mjs`, `tests/dependency-boundaries.test.ts`),
may depend only on `@synapse/contracts` and `@synapse/ui-system`.

Today nothing bridges the two: there is no HTTP runtime, and the web app cannot
reach the store. The redesigned frontend cannot be wired to real data until this
gap is closed. ADR 0001 already establishes that the local server owns
persistence and the browser is the interface, which constrains the shape of the
bridge.

## Decision

Introduce a local HTTP server inside `@synapse/server` that:

- instantiates a file-backed `SynapsePersistenceStore` (the learning-evidence
  SQLite store) and the deterministic Model Gateway, Agent Runtime, and Tool
  Registry adapters;
- maps each existing route function to an HTTP endpoint, preserving the
  `{ status, body }` contracts and error codes;
- binds to loopback only (`127.0.0.1`), never a public interface.

The browser talks to it through a typed `apiClient` in `@synapse/web` built over
DTOs promoted into `@synapse/contracts`. The web package does not import the
store, domain, or server packages; it speaks HTTP and shares only contract
types.

Implementation runtime: a minimal typed server (Hono on Node recommended; raw
`node:http` acceptable). The choice is an implementation detail behind the
endpoint contracts.

## Consequences

- The local-first boundary (ADR 0001) is preserved: persistence, model routing,
  and voice transport stay on the user's machine; the browser is a loopback
  client.
- `@synapse/contracts` grows to own every wire DTO, fulfilling its stated role
  as frontend-consumable API shapes. The import-boundary tests stay green.
- The route functions stay pure and testable; the HTTP layer is a thin,
  separately testable adapter.
- A new local origin and CORS/loopback posture must be configured for Vite dev
  (proxy) and production (same-origin local server). No cloud origin is
  introduced.
- This sanctions the transport that SYN-011 implied but no ADR had authorized.
