# LLM-wiki log

Append-only, grep-able record of ingests, queries, and lint passes. Newest last.

---

- **2026-05-31 — INGEST (initial build)** — Created the wiki from a web research
  pass on future-oriented, agentic learning, scoped to Synapse's local-first /
  private / open-source / free boundary, plus a flagged frontier watchlist.
  - Schema + index + this log created.
  - Pages created: 00 Karpathy LLM wiki, 01 Agentic learning, 02 Learning
    science, 03 Spaced repetition + AI, 04 AI tutoring & pedagogy, 05 Agent
    memory, 06 Knowledge tracing, 07 Local & private stack, 08 Open-source
    tools, 09 Frontier/non-free, 10 Synthesis.
  - Source clusters ingested: Karpathy `llm-wiki` gist; agentic-AI-in-education
    surveys (CyberJustice Think-Plan-Act, multi-agent tutoring); FSRS /
    open-spaced-repetition + LECTOR + LLM-generated retrieval questions; LearnLM
    Nov-2025 report + UK RCT + MathTutorBench/SHAPE; LangGraph/LangMem long-term
    memory; DLKT / neural-symbolic / open learner models / learning-path
    recommendation; Ollama / SLMs (Qwen, Phi, Llama) / Whisper; open-source PKM
    & SR tools (Anki, RemNote, Mochi, Logseq, SiYuan, Obsidian, MCP); hosted
    products (ChatGPT Study Mode, NotebookLM, Khanmigo, Duolingo Max).
  - Cross-links established to `CONTEXT.md` and ADRs 0001, 0005, 0006, 0007,
    0008, 0009, 0010, 0014, 0015, 0016, 0017, 0018, 0020, 0021; and to roadmap
    deferral slices 16 (wiki), 17 (knowledge graph), 18 (import/export).

---

- **2026-05-31 — QUERY → INGEST** — "Is there an opportunity gap between the
  current implementation plan and the identified solutions?" Read the actual plan
  (matrix + SYN-006/007/008/009/013, DEF-003/004) and filed the answer back as a
  new page rather than leaving it in chat.
  - Page created: 11 Gap analysis.
  - Finding: gap is one-directional — plan is ahead on safety/governance
    (Ratification, Calibration-vs-Memory, Provenance) and behind on learning
    efficacy. Six ranked gaps; top two (unowned tutoring layer; no pedagogical
    acceptance criterion) collapse into "no home/test for *does it teach well*."
  - Recommended free-aligned, no-ADR-reversal sequence: FSRS drop-in (SYN-006) →
    SYN-008.5 Copilot tutor renderer + first pedagogical acceptance test → OLM
    view in SYN-009 → merge DEF-003/004 into one knowledge-substrate slice →
    spoken review / multi-agent later.
  - index.md updated to list page 11.

---

## Open threads (for a future ingest/lint pass)

- Verify exact FSRS parameter count and current version before any
  implementation ADR (cited as ~21 params / power-curve).
- Re-fetch the Karpathy gist directly to capture verbatim schema conventions if
  an in-app LLM-wiki feature is reactivated.
- Deep-read MathTutorBench and SHAPE papers before building the local
  pedagogical eval harness (opportunity 12 in page 10).
- Watch local-model capability vs. frontier gap; revisit `[FRONTIER-NONFREE]`
  tags as SLMs improve — several may become `[FREE-ALIGNED]`.
