import { describe, expect, it } from "vitest";
import {
  createInterfaceLocalePreferenceStore,
  createInterfaceFormatter,
  formatInterfaceDate,
  translate,
  validateInterfaceMessages
} from "@synapse/ui-system";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";

function createMemoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));

  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value)
  };
}

describe("Interface locale and Study language separation", () => {
  it("persists Interface locale and uses it for UI formatting", () => {
    const storage = createMemoryStorage();
    const preferences = createInterfaceLocalePreferenceStore(storage);

    expect(preferences.get()).toEqual({ interfaceLocale: "en" });
    preferences.set({ interfaceLocale: "fr" });

    expect(createInterfaceLocalePreferenceStore(storage).get()).toEqual({ interfaceLocale: "fr" });
    expect(formatInterfaceDate("2026-01-02T08:30:00.000Z", "en")).toBe("Jan 2, 2026");
    expect(formatInterfaceDate("2026-01-02T08:30:00.000Z", "fr")).toBe("2 janv. 2026");
    expect(translate("emptyStudyContext", "fr")).toBe("Aucun contexte d'étude sélectionné.");
    expect(createInterfaceFormatter("fr").message("nav.home")).toBe("Accueil");
  });

  it("keeps Interface locale catalogs complete across supported locales", () => {
    const result = validateInterfaceMessages();

    expect(result.locales).toEqual(["en", "fr"]);
    expect(result.keyCount).toBeGreaterThan(100);
    expect(result.missing).toEqual([]);
    expect(result.extra).toEqual([]);
  });

  it("changing Interface locale does not mutate Study language", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "German exam",
      mode: "course-exam",
      studyLanguage: "de"
    });
    const preferences = createInterfaceLocalePreferenceStore(createMemoryStorage());

    preferences.set({ interfaceLocale: "fr" });

    expect(preferences.get()).toEqual({ interfaceLocale: "fr" });
    expect(store.getStudyContext(context.id)!.studyLanguage).toBe("de");
  });

  it("changing Study language does not mutate Interface locale", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "German exam",
      mode: "course-exam",
      studyLanguage: "de"
    });
    const preferences = createInterfaceLocalePreferenceStore(createMemoryStorage());
    preferences.set({ interfaceLocale: "fr" });

    const updated = store.updateStudyContextLanguage({
      studyContextId: context.id,
      studyLanguage: "es"
    });

    expect(updated.studyLanguage).toBe("es");
    expect(preferences.get()).toEqual({ interfaceLocale: "fr" });
  });
});
