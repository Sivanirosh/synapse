# SYN-047 - Localization Copy Inventory And Guardrails

Back-reference: [00-matrix.md](./00-matrix.md), row `SYN-047`.

Status: `done`

Completed on 2026-06-01 with `pnpm check:locale-copy`, a strict static chrome
copy scanner for `packages/web/src`, and a clean current runtime chrome
inventory.

## Scope

Make hardcoded Interface-locale copy visible and enforceable before complete translation starts. This slice adds a machine-readable inventory or static check that classifies user-facing chrome strings by owner, requires new app chrome to use ui-system messages, and explicitly allowlists content that must not be translated by Interface locale: learner data, Deck names, Source material, Prompt Instances, Learner Responses, Feedback Verdicts, model responses, technical diagnostics, and test fixtures.

## Out Of Scope

- Translating the full app. That is SYN-048.
- Blocking all existing hardcoded strings immediately if the inventory has not yet been cleared.
- Translating documentation, markdown samples, tests, fixtures, developer diagnostics, Study language content, or model output.

## Data Model Changes

No Learning truth or persistence changes.

Allowed repository artifact changes:

- add a static-copy inventory file or generated report under a roadmap/docs/test location;
- add an allowlist for intentional non-Interface-locale strings;
- add a check script or test that can run locally and in `pnpm check`.

## API Changes

No endpoint changes.

Build/test script changes may add:

- `pnpm check:locale` or equivalent;
- integration into `pnpm check` once the baseline behavior is stable;
- deterministic failure output naming file, line, and suggested owner.

## UI States

- Success: new Interface-locale chrome is represented by ui-system message keys.
- Empty: inventory reports zero new unclassified strings when no migration work is pending.
- Loading: not applicable to runtime UI; check output is deterministic.
- Error: check failure points to unclassified hardcoded app chrome.
- Permission-denied: not applicable.
- Edge states: JSX text, ARIA labels, placeholders, confirmation dialogs, dynamic status helpers, and shared recovery copy are detected; user/study/model content is exempted only through explicit allowlist rules.

## Migration / Backward Compatibility

Existing hardcoded strings may be reported as a baseline until SYN-048 clears them. The guard must prevent new unclassified app chrome from increasing that baseline.

## Permissions Model

No permissions apply. The guard is a repository quality gate and must not inspect private learner data.

## Test Plan

- Static guard unit test using fixture files with JSX text, ARIA labels, placeholders, template strings, and intentional allowlisted content.
- Regression test that current app chrome inventory is deterministic.
- `pnpm check` or documented subcommand verifies the guard.
- Workflow test confirms locale switch still works while untranslated baseline is visible as tracked debt.

## Workflow Acceptance Test

1. Developer runs the locale copy guard on the current web package.
2. System reports current hardcoded Interface-locale chrome as a classified baseline and ignores allowlisted learner/study/model content.
3. Developer adds a new button label directly in a screen without a ui-system message key.
4. Edge condition: the same file also contains a Deck name and model response fixture that should not be Interface-locale translated.
5. System fails only for the new unclassified button label and explains how to add a message descriptor or an explicit allowlist entry.
6. Invariant: guardrails never require translating Study language content, learner-authored content, Source material, Prompt Instances, Feedback Verdicts, model responses, or Learning truth.

## Acceptance Criteria

- Existing hardcoded chrome is inventoried and tied to SYN-048.
- New unclassified app chrome cannot be added silently.
- Allowlist rules are explicit, narrow, and tested.
- The check distinguishes Interface locale chrome from Study language/model/user content.
- `pnpm check` integration is present or a named subcommand is documented with a reason for deferral.

## Definition Of Done

- [x] Data model changes applied and migrated, or explicitly not needed.
- [x] API endpoints implemented with documented contracts, or explicitly not needed.
- [x] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [x] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [x] Migration / backward-compatibility behavior verified.
- [x] Unit tests pass.
- [x] Workflow acceptance test passes.
- [x] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [x] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions

- Blocked until SYN-045 defines message descriptor ownership and SYN-046 makes locale access available to all app chrome.
- Decide whether the initial guard blocks `pnpm check` immediately or runs as a documented subcommand until SYN-048 clears the baseline.
