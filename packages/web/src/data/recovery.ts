export type RecoveryKind =
  | "api_unavailable"
  | "model_unavailable"
  | "generation_failed"
  | "feedback_failed"
  | "source_invalid"
  | "ratification_failed"
  | "permission_denied"
  | "unknown";

export type RecoveryCopy = {
  readonly kind: RecoveryKind;
  readonly title: string;
  readonly body: string;
  readonly actions: readonly string[];
  readonly developerHint?: string;
};

export function recoveryCopy(kind: RecoveryKind): RecoveryCopy {
  switch (kind) {
    case "api_unavailable":
      return {
        kind,
        title: "Synapse cannot reach your local app runtime.",
        body: "Your Decks and Review Cards are safe. Start or restart the local app, then try again.",
        actions: ["Retry", "Open Settings"],
        developerHint: "Check VITE_SYNAPSE_API_BASE_URL and the local API process."
      };
    case "model_unavailable":
      return {
        kind,
        title: "The Local Model is not ready.",
        body: "You can keep adding Sources and reviewing manually. Start the model, test the connection, then retry generation or feedback.",
        actions: ["Test Local Model", "Retry"],
        developerHint: "Check the configured provider, base URL, model name, and API key if needed."
      };
    case "generation_failed":
      return {
        kind,
        title: "Draft Cards were not generated.",
        body: "Your Source is still saved. Check the Local Model, adjust the selected Source or card types, then try again.",
        actions: ["Retry generation", "Review selected Sources"],
        developerHint: "Generation failed before the backend returned persisted Authoring candidates."
      };
    case "feedback_failed":
      return {
        kind,
        title: "Feedback is unavailable for this answer.",
        body: "Your answer was kept. Rate the Review Card from memory now; feedback can resume when the Local Model is available.",
        actions: ["Rate from memory", "Test Local Model"],
        developerHint: "Feedback jobs are recoverable; Scheduler state changes only after a memory rating is submitted."
      };
    case "source_invalid":
      return {
        kind,
        title: "This Source could not be added.",
        body: "Keep the title, trim or reformat the content, then add it again.",
        actions: ["Edit Source", "Try again"],
        developerHint: "Source validation failed before normalized Source records were created."
      };
    case "ratification_failed":
      return {
        kind,
        title: "The Draft Card was not approved for review.",
        body: "Nothing was scheduled. Check the Draft Card, send it for approval again, then retry.",
        actions: ["Retry approval", "Review Draft Card"],
        developerHint: "Ratification failed before backend confirmation; no Scheduler state should be created."
      };
    case "permission_denied":
      return {
        kind,
        title: "Synapse cannot use that action yet.",
        body: "The app needs permission or a valid in-scope Source before it can continue.",
        actions: ["Choose another Source", "Open Settings"],
        developerHint: "The API denied this request; the UI must not bypass that decision."
      };
    case "unknown":
      return {
        kind,
        title: "Something interrupted this step.",
        body: "Try again. If it repeats, open Developer Diagnostics in Settings.",
        actions: ["Retry", "Open Settings"],
        developerHint: "Unclassified frontend recovery state."
      };
  }
}

export function classifyRecovery(input: {
  readonly message?: string | null;
  readonly code?: string | null;
  readonly area?: "dashboard" | "authoring" | "feedback" | "source" | "ratification" | "chat" | "insights" | "settings";
}): RecoveryKind {
  const text = `${input.code ?? ""} ${input.message ?? ""}`.toLowerCase();

  if (text.match(/permission|denied|out of scope|scope_denied/)) return "permission_denied";
  if (text.match(/no object generated|could not parse|structured_output_invalid|json|schema|authoring|generation|generate|candidate|pipeline|skill|language_policy/)) {
    return "generation_failed";
  }
  if (text.match(/ollama|llama|local model|model unavailable|model.*failed|api key|provider|feedback_start_failed|feedback_poll_failed/)) {
    return input.area === "feedback" ? "feedback_failed" : "model_unavailable";
  }
  if (text.match(/api base url|failed to fetch|network|econnrefused|connection refused|local api|http 50|runtime/)) return "api_unavailable";
  if (text.match(/feedback|verdict|judge/)) return "feedback_failed";
  if (text.match(/ratification|ratify|approval/)) return "ratification_failed";
  if (text.match(/source|ingest|normaliz|content|chunk|markdown|oversized/)) return "source_invalid";

  if (input.area === "source") return "source_invalid";
  if (input.area === "ratification") return "ratification_failed";
  if (input.area === "feedback") return "feedback_failed";
  if (input.area === "authoring") return "generation_failed";
  if (input.area === "dashboard") return "api_unavailable";

  return "unknown";
}

export function errorMessage(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}
