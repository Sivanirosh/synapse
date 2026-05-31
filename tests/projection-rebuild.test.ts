import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore, createLearningEvidenceStore } from "@synapse/adapters";
import type { LearningEvidenceProjection } from "@synapse/domain";

type CountProjectionState = {
  readonly total: number;
  readonly memory: number;
  readonly categories: readonly string[];
};

const countProjection: LearningEvidenceProjection<CountProjectionState> = {
  name: "test.count-events",
  initialState: () => ({
    total: 0,
    memory: 0,
    categories: []
  }),
  apply: (state, event) => ({
    total: state.total + 1,
    memory: state.memory + (event.category === "memory" ? 1 : 0),
    categories: [...state.categories, event.category]
  })
};

describe("Learning evidence projection rebuild", () => {
  it("rebuilds a deterministic projection from stored Learning evidence", () => {
    const store = createInMemoryLearningEvidenceStore();

    store.appendLearningEvent({
      id: "48f524ac-47a9-4b90-9c31-6df73d71fd21",
      type: "SourceAdded",
      category: "source",
      aggregateId: "source-1",
      payload: {
        sourceId: "source-1"
      }
    });
    store.appendLearningEvent({
      id: "822fa536-f8bb-49cc-ab94-59a53b71d687",
      type: "MemoryOutcomeRecorded",
      category: "memory",
      aggregateId: "facet-1",
      payload: {
        rating: "Good"
      }
    });

    const first = store.rebuildProjection(countProjection);
    const second = store.rebuildProjection(countProjection);

    expect(first).toMatchObject({
      name: "test.count-events",
      lastSequence: 2,
      state: {
        total: 2,
        memory: 1,
        categories: ["source", "memory"]
      }
    });
    expect(second.state).toEqual(first.state);
    expect(second.lastSequence).toBe(first.lastSequence);
  });

  it("reloads projection checkpoints from a local database file", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "synapse-projection-"));
    const databasePath = path.join(root, "synapse.sqlite");

    try {
      const firstStore = createLearningEvidenceStore(databasePath);
      firstStore.appendLearningEvent({
        id: "7df508a9-82aa-4f24-a4db-b6580358b391",
        type: "HintOfferedBeforeAnswer",
        category: "efficacy",
        aggregateId: "facet-1",
        payload: {
          move: "hint"
        }
      });
      firstStore.rebuildProjection(countProjection);

      const secondStore = createLearningEvidenceStore(databasePath);

      expect(secondStore.getProjectionCheckpoint(countProjection.name)).toMatchObject({
        name: "test.count-events",
        lastSequence: 1,
        state: {
          total: 1,
          memory: 0,
          categories: ["efficacy"]
        }
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("preserves the previous checkpoint and evidence log when rebuild fails", () => {
    const store = createInMemoryLearningEvidenceStore();

    store.appendLearningEvent({
      id: "fb3cc0cf-f33a-4c01-95a5-780e612f6206",
      type: "MemoryOutcomeRecorded",
      category: "memory",
      aggregateId: "facet-1",
      payload: {
        rating: "Good"
      }
    });

    const stableCheckpoint = store.rebuildProjection(countProjection);

    store.appendLearningEvent({
      id: "bf77bc26-19de-46c8-a9d1-057020f9fe66",
      type: "PromptMarkedOutsideScope",
      category: "calibration",
      aggregateId: "facet-1",
      payload: {
        reason: "Outside scope"
      }
    });

    expect(() =>
      store.rebuildProjection({
        ...countProjection,
        apply: () => {
          throw new Error("projection failed");
        }
      })
    ).toThrow("projection failed");

    expect(store.getProjectionCheckpoint(countProjection.name)).toMatchObject({
      lastSequence: stableCheckpoint.lastSequence,
      state: stableCheckpoint.state
    });
    expect(store.readLearningEvents()).toHaveLength(2);
  });
});
