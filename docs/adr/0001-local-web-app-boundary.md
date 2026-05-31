# Local web app boundary

Synapse will migrate sre-engine into a local-first web app: a browser UI backed by a local server process on the user's machine. This preserves the original product value of user-owned local study data and no cloud dependency while avoiding a browser-only architecture that would make persistence, import/export, local Ollama, and local voice/model integrations fragile.

## Status

Accepted

## Considered Options

**Hosted SaaS**: rejected for the first migration because auth, tenancy, cloud persistence, sync, and remote inference would change the product boundary rather than preserve it.

**Browser-only PWA**: rejected for the first migration because privileged local integrations and durable SQLite-style persistence are core to the existing app.

**Local server + browser UI**: accepted because it changes the delivery surface without changing the local-first ownership model.
