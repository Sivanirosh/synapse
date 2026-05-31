# TypeScript local monorepo

Synapse will start as a local TypeScript monorepo with separate domain, server, web, adapters, contracts, and UI-system modules. This gives one language across the browser UI and local server while keeping local persistence, local Ollama, voice, and browser rendering behind explicit seams.

## Status

Accepted

## Consequences

- The domain module owns Flashcards, Scheduler rules, Statistics policy, and AI workflow policy without importing server, browser, SQLite, Ollama, or voice implementations.
- The server module owns the local process surface and composes adapters.
- The contracts module owns frontend-consumable request/response and event shapes so the web module does not import Learning truth implementation directly.
- The web module owns Learning experience and renders the product, but does not own persistence, privileged local integrations, or Learning truth.
- The adapters module contains concrete adapters such as SQLite, Ollama, voice, and filesystem access.
- The UI-system module owns multilingual options, light/night mode, design tokens, and reusable interaction patterns from the start.
