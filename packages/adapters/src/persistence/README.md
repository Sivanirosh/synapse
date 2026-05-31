# Persistence Implementation Notes

SYN-025 splits the private SQLite-backed `SynapsePersistenceStore` implementation
behind the existing `@synapse/adapters` public entrypoint. The package facade
re-exports the same store contract while persistence internals live under this
folder.

Source grounding read before implementation:

- `roadmap/31-persistence-store-implementation-split.md`
- `docs/persistence.md`
- `docs/source-inbox.md`
- `docs/review-feedback.md`
- `docs/statistics.md`
- `docs/adr/0009-sqlite-learning-evidence-log.md`
- `~/.opensrc/repos/github.com/vercel/ai-chatbot/main/lib/db/queries.ts`
- `~/.opensrc/repos/github.com/open-webui/open-webui/main/backend/open_webui/env.py`

No schema rewrite was required for this split. Existing migration behavior,
canonical Learning evidence, Scheduler state, and Semantic Memory projection
rebuilds stay behind the public store interface.
