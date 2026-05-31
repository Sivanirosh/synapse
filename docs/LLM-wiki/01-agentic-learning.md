# Agentic learning

Future-oriented learning's central shift: from AI as a passive answer engine to
AI as an **agent** that pursues long-horizon learning goals — planning, using
tools, maintaining memory, and self-adjusting across many sessions with minimal
hand-holding.

## What "agentic" means here

Agentic AI pursues complex, long-horizon goals with minimal intervention,
adapting plans to evolving context. The recurring loop in the education
literature is **Think–Plan–Act**: autonomous goal decomposition, longitudinal
planning, and dynamic context maintenance across a learner's trajectory (the
*CyberJustice Tutor* framing). This is qualitatively different from
single-turn Q&A or static adaptive courseware.

## Patterns from the 2025 literature

- **Multi-agent cognitive architectures** for tutoring: specialized agents
  coordinate (lesson planning, assessment generation, misconception detection,
  predictive risk). Gartner reports a 1,445% surge in multi-agent inquiries
  (Q1'24→Q2'25) and expects 70% of multi-agent systems to be specialized agents
  by 2027.
- **Autonomous learning companions** that persist across sessions, carry memory,
  and own a longitudinal plan rather than reacting per prompt.
- **Hierarchical orchestration**: a coordinator agent delegating to
  task-specialist agents.

## Open research gaps

- Ethics and accountability of autonomous agents in education are
  *understudied*; the literature explicitly calls for more empirical work.
- Long-horizon planning vs. learner autonomy: when the agent plans the
  trajectory, does the learner still own the journey? (A core Synapse value.)

## Relevance to Synapse

Synapse already names this layer precisely and bounds it safely:

- **Agent Runtime** (ADR 0016) owns multi-step workflows, checkpoint/resume,
  human approval, and traceable state — LangGraph as an adapter behind a
  product-owned module. This is the "Think–Plan–Act" host.
- **Tool Registry** with **Read / Proposal / Commit** mutation classes (ADR
  0017) is exactly the guardrail the ethics literature asks for: an agent can
  *plan and propose* freely but can only mutate durable state through Commit
  tools gated by **Ratification**.
- Synapse's answer to "agent plans vs. learner owns the journey" is structural:
  the learner ratifies; the agent never schedules a Retrieval Facet on its own.

**Opportunities:**

- `[FREE-ALIGNED]` A local **multi-agent study orchestrator** on Agent Runtime:
  a "concept-mapper" agent (proposes Concepts/Retrieval Facets from sources), a
  "weak-spot" agent (reads Statistics, proposes interleaving), and a "tutor"
  agent (renders Prompt Instances). All behind Tool Registry, all local via the
  [Model Gateway](./07-local-private-stack.md).
- `[FREE-ALIGNED]` A persistent **learning companion** whose longitudinal plan
  lives in Study memory, reconstructable from Learning evidence — autonomy
  without losing auditability.
- `[FRONTIER-NONFREE]` Frontier-model agentic planners (see
  [09](./09-frontier-non-free-opportunities.md)) reason over long horizons far
  better than current 8B-class local models; worth benchmarking the gap, not
  adopting into the boundary.

## Sources

- [Agentic AI in Education: State of the Art and Future Directions (ResearchGate)](https://www.researchgate.net/publication/396653834_Agentic_AI_in_Education_State_of_the_Art_and_Future_Directions)
- [CyberJustice Tutor: Think-Plan-Act agentic framework (arXiv)](https://arxiv.org/pdf/2603.18470)
- [Agentic AI-driven tutoring: multi-agent cognitive architecture (ResearchGate)](https://www.researchgate.net/publication/400991247_Agentic_artificial_intelligence-driven_tutoring_A_multi-agent_cognitive_architecture_for_personalized_adaptive_learning_in_Education)
- [Agentic AI in Higher Education (Ohio State ASCODE)](https://ascode.osu.edu/news/agentic-ai-higher-education)
- [Agentic AI in Education: use cases & 2026 trends (8allocate)](https://8allocate.com/blog/agentic-ai-in-education-use-cases-trends-and-implementation-playbook/)
