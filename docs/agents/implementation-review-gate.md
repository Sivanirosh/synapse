# Implementation review gate

After each implementation slice, agents must run an independent review before closing the issue.

## Required sequence

1. Finish the red-green-refactor loop for the slice.
2. Run the slice-specific tests.
3. Run `pnpm check` unless the issue explicitly documents a narrower accepted gate.
4. Start a separate Pi reviewer using DeepSeek V4 Pro.
5. Address blocking findings or document why they are not applicable.

Recommended command:

```bash
pi --provider deepseek --model deepseek-v4-pro --thinking high --no-session -p "Review the completed slice on the current branch. Audit code soundness, architectural fit with CONTEXT.md and ADRs, module depth over shallow glue, frontend/backend Learning truth boundaries, redundant/broken/dead code, test coverage, and missed invariants. Return blocking issues first, then non-blocking improvements."
```

## Review focus

The independent reviewer should check:

- Code soundness and behavior correctness.
- Architectural fit with `CONTEXT.md`, accepted ADRs, and roadmap workpackages.
- Deep module structure over shallow glue.
- Frontend/backend Learning truth boundary violations.
- Redundant, broken, unreachable, or dead code.
- Test coverage of public interfaces and workflow acceptance paths.
- Missed invariants, especially Scheduler safety, Ratification, Provenance Ledger authority, Model Gateway seams, and local-first boundaries.

## Closure rule

A slice is not ready to close until blocking reviewer findings are fixed or explicitly documented as not applicable with rationale.
