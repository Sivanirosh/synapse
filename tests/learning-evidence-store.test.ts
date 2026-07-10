import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  LearningEvidenceConflictError,
  LearningEvidenceValidationError,
  createInMemoryLearningEvidenceStore,
  createLearningEvidenceStore
} from "@synapse/adapters";
import type { JsonObject } from "@synapse/domain";

describe("SQLite Learning evidence store", () => {
  it("initializes a database, appends Learning evidence, and reads it back in insertion order", () => {
    const store = createInMemoryLearningEvidenceStore();

    store.appendLearningEvent({
      id: "6a34615e-96d4-4ea7-9aa4-5db8a46767bb",
      type: "RetrievalFacetRatified",
      category: "ratification",
      aggregateId: "facet-1",
      studyContextId: "context-1",
      payload: {
        conceptId: "concept-1",
        facetId: "facet-1"
      }
    });

    store.appendLearningEvent({
      id: "d3eb8c20-0324-4b7a-9b21-d091944e0a9f",
      type: "MemoryOutcomeRecorded",
      category: "memory",
      aggregateId: "facet-1",
      studyContextId: "context-1",
      payload: {
        rating: "Good"
      }
    });

    expect(store.readLearningEvents()).toMatchObject([
      {
        id: "6a34615e-96d4-4ea7-9aa4-5db8a46767bb",
        type: "RetrievalFacetRatified",
        category: "ratification",
        aggregateId: "facet-1",
        studyContextId: "context-1",
        payload: {
          conceptId: "concept-1",
          facetId: "facet-1"
        }
      },
      {
        id: "d3eb8c20-0324-4b7a-9b21-d091944e0a9f",
        type: "MemoryOutcomeRecorded",
        category: "memory",
        aggregateId: "facet-1",
        studyContextId: "context-1",
        payload: {
          rating: "Good"
        }
      }
    ]);
  });

  it("runs migrations repeatably and reloads evidence from a local file", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "synapse-evidence-"));
    const databasePath = path.join(root, "synapse.sqlite");

    try {
      const firstStore = createLearningEvidenceStore(databasePath);
      firstStore.appendLearningEvent({
        id: "29580db3-a1a9-4327-a63d-a015eff86930",
        type: "SourceAdded",
        category: "source",
        aggregateId: "source-1",
        payload: {
          sourceId: "source-1"
        }
      });

      const secondStore = createLearningEvidenceStore(databasePath);

      expect(secondStore.readLearningEvents()).toHaveLength(1);
      expect(secondStore.readLearningEvents()[0]).toMatchObject({
        id: "29580db3-a1a9-4327-a63d-a015eff86930",
        type: "SourceAdded",
        category: "source"
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps filtered event-log reads backed by SQLite indexes", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "synapse-evidence-indexes-"));
    const databasePath = path.join(root, "synapse.sqlite");

    try {
      const store = createLearningEvidenceStore(databasePath);
      store.close();

      const database = new DatabaseSync(databasePath, { readOnly: true });
      try {
        const indexNames = (database
          .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'learning_events'")
          .all() as readonly { readonly name: string }[]).map((row) => row.name);
        expect(indexNames).toEqual(expect.arrayContaining([
          "idx_learning_events_study_context_sequence",
          "idx_learning_events_aggregate_sequence",
          "idx_learning_events_teachback_start_facet_sequence"
        ]));

        expect(queryPlan(database, "SELECT * FROM learning_events WHERE study_context_id = ? ORDER BY sequence ASC", "ctx-1"))
          .toContain("idx_learning_events_study_context_sequence");
        expect(queryPlan(database, "SELECT * FROM learning_events WHERE aggregate_id = ? ORDER BY sequence ASC", "facet-1"))
          .toContain("idx_learning_events_aggregate_sequence");
        expect(queryPlan(database, "SELECT * FROM learning_events WHERE event_type = 'TeachBackAttemptStarted' AND json_extract(payload_json, '$.retrievalFacetId') = ? ORDER BY sequence DESC LIMIT 1", "facet-1"))
          .toContain("idx_learning_events_teachback_start_facet_sequence");
      } finally {
        database.close();
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("treats duplicate ids as idempotent only when the payload is identical", () => {
    const store = createInMemoryLearningEvidenceStore();

    const event = {
      id: "ee2ae565-cf7d-4182-a6fb-b3b358fb5cdb",
      type: "MemoryOutcomeRecorded",
      category: "memory" as const,
      aggregateId: "facet-1",
      payload: {
        rating: "Good",
        elapsedMs: 1200
      }
    };

    const firstAppend = store.appendLearningEvent(event);
    const secondAppend = store.appendLearningEvent({
      ...event,
      payload: {
        elapsedMs: 1200,
        rating: "Good"
      }
    });

    expect(secondAppend).toEqual(firstAppend);
    expect(store.readLearningEvents()).toHaveLength(1);
    expect(() =>
      store.appendLearningEvent({
        ...event,
        payload: {
          rating: "Again"
        }
      })
    ).toThrow(LearningEvidenceConflictError);
  });

  it("rejects payloads that are not JSON objects", () => {
    const store = createInMemoryLearningEvidenceStore();

    expect(() =>
      store.appendLearningEvent({
        id: "0743c1d8-532f-44d8-8d54-ddcf64fcf90e",
        type: "MemoryOutcomeRecorded",
        category: "memory",
        aggregateId: "facet-1",
        payload: ["not", "an", "object"] as unknown as JsonObject
      })
    ).toThrow(LearningEvidenceValidationError);

    expect(() =>
      store.appendLearningEvent({
        id: "4d2eb753-c40e-45de-af43-60120c76069d",
        type: "MemoryOutcomeRecorded",
        category: "memory",
        aggregateId: "facet-1",
        payload: {
          rating: undefined
        } as unknown as JsonObject
      })
    ).toThrow(LearningEvidenceValidationError);
  });

  it("rejects malformed event ids and categories", () => {
    const store = createInMemoryLearningEvidenceStore();

    expect(() =>
      store.appendLearningEvent({
        id: "not-a-uuid",
        type: "MemoryOutcomeRecorded",
        category: "memory",
        aggregateId: "facet-1",
        payload: {
          rating: "Good"
        }
      })
    ).toThrow(LearningEvidenceValidationError);

    expect(() =>
      store.appendLearningEvent({
        id: "4fc6a078-3efa-4609-a4a7-61eb147ea947",
        type: "MemoryOutcomeRecorded",
        category: "engagement" as never,
        aggregateId: "facet-1",
        payload: {
          rating: "Good"
        }
      })
    ).toThrow(LearningEvidenceValidationError);
  });

  it("generates a UUID event id when one is not supplied", () => {
    const store = createInMemoryLearningEvidenceStore();

    const event = store.appendLearningEvent({
      type: "MemoryOutcomeRecorded",
      category: "memory",
      aggregateId: "facet-1",
      payload: {
        rating: "Good"
      }
    });

    expect(event.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it("stores non-memory evidence categories without Scheduler coupling", () => {
    const store = createInMemoryLearningEvidenceStore();

    store.appendLearningEvent({
      id: "e3570c0c-dcf3-4396-84d1-92d433322d78",
      type: "PromptMarkedOutsideScope",
      category: "calibration",
      aggregateId: "facet-1",
      payload: {
        reason: "Outside scope"
      }
    });

    store.appendLearningEvent({
      id: "0dcad26d-9be1-49f3-926f-06084fbdaf09",
      type: "HintOfferedBeforeAnswer",
      category: "efficacy",
      aggregateId: "facet-1",
      payload: {
        move: "hint"
      }
    });

    expect(store.readLearningEvents().map((event) => event.category)).toEqual(["calibration", "efficacy"]);
  });

  it("exposes no public update or delete operation for historical evidence", () => {
    const store = createInMemoryLearningEvidenceStore() as object;

    expect("appendLearningEvent" in store).toBe(true);
    expect("readLearningEvents" in store).toBe(true);
    expect("updateLearningEvent" in store).toBe(false);
    expect("deleteLearningEvent" in store).toBe(false);
  });
});

function queryPlan(database: DatabaseSync, sql: string, value: string): string {
  return (database.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(value) as readonly { readonly detail: string }[])
    .map((row) => row.detail)
    .join("\n");
}
