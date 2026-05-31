# Synapse

A local-first web app for spaced repetition where the learner owns the full study journey. The product preserves the original sre-engine boundary: core learning workflows run on the user's machine with no cloud dependency.

## Language

### Product Boundary

**Local-first app**: A product boundary where the learner owns their study data and the core learning workflows run without cloud dependency. A web delivery surface does not change this boundary: scheduling, language tutoring, voice, and persistence remain local unless an explicit future decision says otherwise.
_Avoid_: SaaS, cloud app, hosted sync

**Local web app**: A local-first app delivered through a browser UI backed by a server process running on the user's machine. The browser is the interface; the local server owns persistence, local integrations, and privileged access to files, models, and local services.
_Avoid_: hosted web app, browser-only app, static PWA

**AI-native learning app**: A local-first learning product where AI interaction is part of the primary study surface, not an optional side panel. AI may help explain, converse, transcribe, analyse study activity, and render practice surfaces, but learner-ratified Retrieval Facets and Scheduler state remain durable product data.
_Avoid_: AI wrapper, chatbot with cards, generated-card app

**Learning truth**: Durable learning state and policy that determine what Synapse believes about sources, Concepts, Retrieval Facets, Ratification, Scheduler state, Learning evidence, Provenance Ledger answers, Statistics, and Open Learner Model projections. Learning truth is owned by backend/domain modules, not by frontend presentation code.
_Avoid_: UI state, local component truth, display model

**Learning experience**: The frontend-owned presentation and interaction layer for learning: layout, visual language, component composition, interaction model, animation, progressive disclosure, and client-side view state. Learning experience may change freely as long as it calls backend/domain interfaces for Learning truth.
_Avoid_: learning rules, scheduling policy, source of truth

### AI-Native Flashcard Domain

**Foundation module set**: The initial Synapse scope: Flashcard domain, Scheduler, Chat tab, Voice pipeline, and Statistics. It is the base for prototyping new AI-native learning workflows without carrying over every mature or experimental surface from sre-engine.
_Avoid_: mature modules, whole app, feature parity

**Study Context**: A bounded study scope such as a course, exam, module, textbook chapter, certification, or personal study area. A Study Context contains source materials, goals, learner overlays, and retrieval practice.
_Avoid_: deck, folder, course file

**Study Context mode**: The scope policy for a Study Context. Personal mode lets the learner define their own authority directly; course/exam mode distinguishes course-core authority from learner-added exam scope and Learner Overlay.
_Avoid_: app mode, review mode, folder type

**Authority Set**: The materials and goals that define authoritative scope inside a Study Context, such as a syllabus, lecture slides, assigned readings, official exercises, instructor notes, official corrections, or learner-added sources explicitly promoted into authority.
_Avoid_: source dump, truth store, uploaded files

**Source Inbox**: The user-facing drop zone inside a Study Context where the learner adds PDFs, markdown, notes, links, or text for learning. Source Inbox material creates source context and candidates; it does not create scheduled Retrieval Facets by itself.
_Avoid_: folder, file upload, import queue

**Source Ingestion**: The module that turns Source Inbox files, links, and text into normalized source records with extracted text, chunks, fingerprints, metadata, and ingest errors.
_Avoid_: import, parser, upload handler

**Learner Overlay**: Learner-owned material layered on top of sources: saved AI answers, questions, annotations, mnemonics, generated examples, personal explanations, and accepted syntheses.
_Avoid_: source material, authority, instructor content

**Concept**: A learner-visible topic or container inside a Study Context. A Concept has no scheduler interval and may contain candidate or accepted Retrieval Facets.
_Avoid_: scheduled card, prompt, broad flashcard

**Flashcard**: The familiar user-facing name for a learner-owned scheduled memory target. In the AI-native model, the scheduled Flashcard atom is the Retrieval Facet, not a static prompt/answer surface.
_Avoid_: card, note, generated prompt

**Retrieval Facet**: The scheduled Flashcard atom: a learner-ratified ability or memory target narrow enough to carry a meaningful scheduler interval and stable enough to be rendered into many Prompt Instances.
_Avoid_: static card, broad concept, generated prompt

**Prompt Instance**: A disposable question, task, dialogue turn, voice prompt, translation task, misconception check, or generated review surface used for one review. It carries no scheduler interval and produces memory evidence or calibration evidence for a Retrieval Facet.
_Avoid_: flashcard, scheduled card, durable prompt

**Prompt renderer**: An adapter that creates a Prompt Instance for a Retrieval Facet. A deterministic renderer may use stored templates; the Learning Copilot may use the Model Gateway.
_Avoid_: prompt service, AI prompt, card display

**Ratification**: The gate between draft and scheduled. AI may propose Concepts, Retrieval Facets, Prompt Instances, splits, and forks, but only learner-ratified Retrieval Facets become scheduled Flashcards.
_Avoid_: auto-generation, AI approval, import

**Scope confidence**: A derived estimate of how likely the next generated Prompt Instance is to test the intended Retrieval Facet. Scope confidence is separate from memory strength and does not alter scheduler intervals unless a future Scheduler decision says so.
_Avoid_: memory strength, confidence score, AI certainty

**Scope confidence signal**: Learning evidence or prompt-rendering metadata used to derive Scope confidence, such as Outside scope, Not what I meant, Bad prompt, Wrong expected answer, or a deterministic scope anchor on a Prompt Instance. The first implementation derives Scope confidence from these signals, not from raw model judgement.
_Avoid_: AI certainty, hidden evaluator score

**Learning evidence**: Append-only facts that explain why a Retrieval Facet exists, which Prompt Instances were rendered, and which Memory outcomes or Calibration outcomes occurred. Learning evidence is historical; projections provide current state for fast UI and scheduling.
_Avoid_: audit log, activity feed, event sourcing everywhere

**Efficacy evidence**: Learning evidence that records whether a learning-facing interaction supported productive learning behavior, such as a hint being offered before an answer, a Socratic question being asked, a confidence check, a self-explanation prompt, a worked-example escalation, or answer reveal after learner action. Efficacy evidence never updates Scheduler state directly.
_Avoid_: engagement metric, model score, satisfaction rating

**Provenance Ledger**: The module that answers authority and overlay questions for Retrieval Facets, Prompt Instances, and review modes. It owns Authority Set, Learner Overlay, promotion, source anchors, and authority-bound review eligibility rules.
_Avoid_: source checker, citation service, provenance helper

**Review session**: A bounded interaction where the learner rates a sequence of due Flashcards; drives the Scheduler.
_Avoid_: study session

**Review Orchestrator**: The module that owns the Review session workflow: selecting due Retrieval Facets, requesting Prompt Instances, accepting Memory outcomes or Calibration outcomes, writing Learning evidence, and sending Review events to the Scheduler.
_Avoid_: review service, study engine, session controller

**Memory outcome**: A Review session result that updates a Retrieval Facet's scheduler state, such as Again, Hard, Good, or Easy.
_Avoid_: score, grade

**Calibration outcome**: A Review session result that does not penalize memory and does not update the scheduler interval, such as Not what I meant, Outside scope, Bad prompt, Wrong expected answer, or Useful, but different.
_Avoid_: failure, wrong answer, lapse

**Scheduler**: The algorithm that computes the next due date after a Memory outcome for a ratified Retrieval Facet.
_Avoid_: algorithm, engine

**FSRS Scheduler adapter**: The first production Scheduler adapter for Synapse. It implements FSRS behind the Scheduler seam while still consuming only Review events and producing next scheduler state for Retrieval Facets.
_Avoid_: FSRS service, AI scheduler, prompt-aware scheduler

**Review event**: The Scheduler input produced when a Review session yields a Memory outcome for a Retrieval Facet. It contains the Retrieval Facet identity, prior scheduler state, Memory outcome, timestamp, and optional response time; it does not contain Prompt Instance text.
_Avoid_: rating event, answer event, prompt result

**Statistics**: Projection-backed learning measurements derived from Learning evidence and Scheduler state, such as due counts, retention, calibration rate, prompt rejection reasons, scope confidence trends, review volume, and weak Retrieval Facets.
_Avoid_: analytics dashboard, reports, metrics

**Open Learner Model**: A Statistics projection that exposes inspectable Concept-level mastery and the evidence behind it. It helps the learner regulate study by showing how Memory outcomes, Calibration outcomes, Efficacy evidence, Scope confidence, and weak Retrieval Facets affect the current mastery view.
_Avoid_: black-box mastery score, AI grade, knowledge tracing model

**Predicted retrievability**: The Scheduler-derived estimate that a Retrieval Facet can be recalled at a given time. With the first FSRS Scheduler adapter, this is the FSRS `R` value or equivalent retrievability estimate.
_Avoid_: retention, mastery, confidence

**Observed retention**: A Statistics measurement over past Memory outcomes: remembered outcomes divided by total Memory outcomes in the selected window. It is historical and separate from predicted retrievability.
_Avoid_: predicted retrievability, mastery, pass rate

### Language Module

**Language session**: A conversation between the learner and the LLM tutor for a specific target language and CEFR level.
_Avoid_: chat session

**Turn**: One learner or assistant contribution within a Language session.
_Avoid_: message, exchange

**Mistake**: A language error extracted from a Turn and optionally saved into the Flashcard domain as a candidate Retrieval Facet.
_Avoid_: error, correction

**Skill tag**: A fine-grained grammar or vocabulary category used to track Mistake frequency and mastery in the Skill tree.
_Avoid_: tag

**Skill tree**: A language-learning structure that groups Skill tags into prerequisite or mastery relationships. Deferred from the foundation roadmap.
_Avoid_: knowledge graph, tag list

### AI And Voice

**Chat tab**: The Study Context-aware AI conversation surface for study support. It may inspect permitted source, Retrieval Facet, Statistics, and Learning evidence context, and may propose study actions, but state changes still go through domain modules and Ratification.
_Avoid_: assistant, generic chat, tutor, state owner

**Model Gateway**: The Synapse module that owns model selection, prompt execution, streaming events, tool-call policy, and provider-specific translation for local AI features. Product modules depend on the Model Gateway, not on a model SDK or provider package directly.
_Avoid_: LLM service, AI client, provider wrapper

**Learning Copilot**: The AI behavior layer around the Flashcard domain. It may render Prompt Instances, critique answers, explain mistakes, propose Retrieval Facets, and coordinate Chat tab or Voice pipeline interactions through the Model Gateway.
_Avoid_: Flashcard service, AI flashcards, tutor

**Pedagogy loop**: The Learning Copilot behavior loop that decides how to help without short-circuiting retrieval practice: hint, Socratic question, self-explanation, confidence check, worked example, then answer reveal only when appropriate. It is a learning behavior policy, not durable study truth.
_Avoid_: answer mode, tutor feature, chat style

**Agent Runtime**: The module that owns multi-step AI workflows, tool execution order, checkpoint/resume, human approval, and traceable agent state. LangGraph may be an adapter behind this module, but product modules depend on Agent Runtime.
_Avoid_: LangGraph app, agent service, chat engine

**Tool Registry**: The module that exposes safe domain tools to Agent Runtime, such as reading Study Context, querying Provenance Ledger, inspecting Statistics, proposing Retrieval Facets, saving Learner Overlay, or requesting Ratification.
_Avoid_: function calling, tool list, plugin system

**Read tool**: A Tool Registry entry that lets Agent Runtime inspect permitted Study Context state without creating drafts or mutating durable state.
_Avoid_: query, getter, read-only API

**Proposal tool**: A Tool Registry entry that lets Agent Runtime create draft objects such as candidate Retrieval Facets, suggested splits, or candidate Learner Overlay. Proposal tools do not schedule Retrieval Facets or change authority.
_Avoid_: generation, create tool, AI write

**Commit tool**: A Tool Registry entry that mutates durable state only after explicit learner approval or Ratification, such as ratifying a Retrieval Facet, promoting source material, saving Learner Overlay, or starting a Review session in a chosen mode.
_Avoid_: write tool, mutation, action

**Thread memory**: Agent Runtime checkpoint and conversation state for one Chat tab thread. Thread memory supports continuity but is not authoritative study truth.
_Avoid_: chat history, source of truth, study memory

**Study memory**: Durable learning state such as Learning evidence, Retrieval Facets, Statistics, Learner Overlay, source provenance, and Scheduler state.
_Avoid_: conversation memory, checkpoint, model memory

**Preference memory**: Learner preferences such as interface language, tone, accessibility, light/night mode, explanation style, and model settings.
_Avoid_: settings blob, profile, user memory

### UI System

**Interface locale**: The language and regional formatting used for visible UI strings, app chrome, dates, numbers, and interface controls.
_Avoid_: study language, model language, translation setting

**Study language**: The language used for source materials, Prompt Instances, Transcripts, explanations, and model responses inside a Study Context.
_Avoid_: interface locale, app language, locale

**Appearance**: The UI-system module that owns light/night/system mode, semantic design tokens, typography, spacing, and contrast behavior.
_Avoid_: theme toggle, CSS variables, style settings

**Ollama context**: A routing tag attached to local Ollama requests so different app surfaces do not mix streams or histories.
_Avoid_: session, channel, topic

**Voice pipeline**: The local speech input/output transport path that owns capture, transcription, optional TTS, device/model settings, and Transcript events. It does not call Model Gateway or mutate Study memory directly.
_Avoid_: speech pipeline, audio pipeline

**Transcript**: The text string produced from a local speech buffer and injected into the relevant app surface as if typed by the learner.
_Avoid_: transcription result, STT output

## Relationships

- A **Local web app** preserves the **Local-first app** boundary by keeping persistence and local integrations on the learner's machine.
- An **AI-native learning app** uses the **Foundation module set** as the starting point for new study workflows.
- The **Chat tab** talks to the **Model Gateway**, which routes local model requests without leaking provider details into product modules.
- The **Chat tab** can propose actions inside a **Study Context**, but durable state changes go through domain modules and **Ratification**.
- The **Learning Copilot** depends on the Flashcard domain and the **Model Gateway**; the Flashcard domain does not depend on the **Learning Copilot**.
- The **Learning Copilot** owns the **Pedagogy loop** so tutoring behavior changes stay local to one module.
- The **Pedagogy loop** records **Efficacy evidence** when it withholds an answer, offers a scaffold, asks for self-explanation, or reveals an answer after learner action.
- The **Chat tab** uses **Agent Runtime** for stateful AI workflows; **Agent Runtime** uses **Tool Registry** and **Model Gateway**.
- **Tool Registry** exposes **Read tools**, **Proposal tools**, and **Commit tools** without letting model output mutate durable state directly.
- **Commit tools** require explicit learner approval or **Ratification**.
- **Thread memory** supports agent continuity, **Study memory** owns study truth, and **Preference memory** shapes presentation and model behavior.
- **Interface locale** controls app UI language; **Study language** controls learning content and model behavior inside a **Study Context**.
- **Appearance** provides semantic tokens consumed by product UI.
- The **Voice pipeline** emits **Transcripts**; Chat tab, Review Orchestrator, or Learning Copilot decide what the Transcript means.
- A **Study Context** contains a **Source Inbox**, an **Authority Set**, a **Learner Overlay**, **Concepts**, and retrieval practice.
- **Source Ingestion** turns **Source Inbox** material into normalized source records.
- **Study Context mode** determines how **Source Inbox** material is classified into **Authority Set**, learner-added exam scope, or **Learner Overlay**.
- A **Concept** contains candidate or accepted **Retrieval Facets**.
- A **Retrieval Facet** is the scheduled **Flashcard** atom and owns Scheduler state.
- A **Prompt renderer** creates a **Prompt Instance** for a **Retrieval Facet**.
- A **Prompt Instance** is disposable evidence for a **Retrieval Facet** and owns no Scheduler interval.
- The **Review Orchestrator** runs a **Review session** by drawing due **Retrieval Facets**, requesting **Prompt Instances**, and producing **Memory outcomes** or **Calibration outcomes**.
- A **Memory outcome** becomes a **Review event** processed by the **Scheduler** to produce the next due date for the **Retrieval Facet**.
- The **FSRS Scheduler adapter** is the first production Scheduler adapter and remains isolated behind the **Scheduler** seam.
- **Calibration outcomes** and deterministic prompt metadata produce **Scope confidence signals** that **Statistics** can project without calling the Model Gateway.
- **Learning evidence** records Ratification, rendered **Prompt Instances**, **Memory outcomes**, **Calibration outcomes**, **Efficacy evidence**, overlay saves, and authority promotions.
- The **Provenance Ledger** decides whether **Retrieval Facets**, **Prompt Instances**, and **Learner Overlay** material are eligible for authority-bound review.
- **Statistics** reads projections over **Learning evidence** and Scheduler state.
- The **Open Learner Model** is a **Statistics** projection, not an AI judgement, and must expose the evidence behind Concept-level mastery.
- A **Language session** contains ordered **Turns**; each Turn may yield zero or more **Mistakes**.
- A **Mistake** may become a candidate **Retrieval Facet** through Ratification.

## Flagged Ambiguities

- "Web app" means **Local web app** for the first migration, not a hosted SaaS or browser-only PWA.
- "Mature" is not a migration criterion. Synapse keeps the **Foundation module set** and intentionally deprecates other sre-engine surfaces unless later reselected.
- "Session" is overloaded; always qualify as **Review session** or **Language session**.
- "Flashcard" is user-facing shorthand for the scheduled atom, but the precise domain term is **Retrieval Facet**.
- A saved AI answer is **Learner Overlay** by default. It does not enter the **Authority Set** or expand exam scope without explicit promotion.
- A prompt failure is not a memory failure. Use **Calibration outcome** when the Prompt Instance is wrong, out of scope, or not what the learner meant.
- Efficacy is not a vague engagement metric. **Efficacy evidence** must describe concrete learning behavior at a module interface.
- **Open Learner Model** does not mean opaque knowledge tracing. It means inspectable Statistics over recorded evidence.
- **Observed retention** and **Predicted retrievability** are different Statistics measurements and must not be collapsed into one unlabeled score.

## Example Dialogue

> **Dev:** "Since Synapse is a web app, are we adding hosted accounts?"
>
> **Domain expert:** "No. Synapse is a Local web app: browser UI, local server, local data, local Ollama. Hosted accounts are outside the first migration."

> **Dev:** "Can the browser store Flashcards directly?"
>
> **Domain expert:** "The browser is the interface. The local server owns persistence so import/export, scheduling, Ollama, and voice integrations stay inside the Local-first app boundary."

> **Dev:** "Are we migrating every stable feature from sre-engine?"
>
> **Domain expert:** "No. Synapse starts from the Foundation module set and uses that as the base for an AI-native learning app."

> **Dev:** "If AI generates a clever prompt, is that the Flashcard?"
>
> **Domain expert:** "No. The Prompt Instance is disposable. The scheduled Flashcard atom is the learner-ratified Retrieval Facet it is trying to measure."

> **Dev:** "If the prompt is bad and the learner misses it, should the Scheduler penalize the learner?"
>
> **Domain expert:** "No. That is a Calibration outcome, not a Memory outcome. The Retrieval Facet's interval should not change."
