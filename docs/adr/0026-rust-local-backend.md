# Rust local backend

Synapse uses one Rust process for the local HTTP API, SQLite storage, FSRS scheduling, model calls, Chat, Voice transcript routing and Statistics. This replaces the TypeScript backend in ADR 0004 and the LangGraph adapter in ADR 0016. The browser, UI system and browser contract types remain in TypeScript and use HTTP as specified in ADR 0025.

## Status

Accepted

## Consequences

- The backend runs without Node.js. The web development tools still require Node.js and pnpm.
- The Rust backend starts with a new SQLite schema. It rejects databases from the TypeScript backend instead of migrating them. The default path is `.synapse/study.sqlite`.
- Chat keeps pending approvals in process memory. A restart cancels them. Approval creates a draft. Only Ratification creates a scheduled Retrieval Facet.
- Cargo tests exercise backend behavior. Playwright runs the browser against the Rust process. Tests that import the removed TypeScript backend do not run against the new implementation.
