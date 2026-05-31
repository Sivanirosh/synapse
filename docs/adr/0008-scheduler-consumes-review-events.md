# Scheduler consumes Review events

The Scheduler will consume Review events for Retrieval Facets, not Prompt Instances or Calibration outcomes. A Review event contains the Retrieval Facet identity, prior scheduler state, Memory outcome, timestamp, and optional response time; it produces the next scheduler state and due date.

## Status

Accepted

## Consequences

- Prompt Instance text and model output stay outside the Scheduler interface.
- Calibration outcomes such as Bad prompt, Outside scope, and Not what I meant do not update scheduler intervals.
- The Learning Copilot may change prompt rendering without changing Scheduler tests.
- Scheduler tests can focus on deterministic state transitions over Review events.
