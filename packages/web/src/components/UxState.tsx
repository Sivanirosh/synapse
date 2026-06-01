import type { ReactNode } from "react";
import type { InterfaceFormatter } from "@synapse/ui-system";
import { useInterfaceText } from "../app/locale";
import type { RecoveryKind } from "../data/recovery";

export function LoadingState({ title, body }: { readonly title: string; readonly body?: string }) {
  return (
    <div className="panel loading-panel ux-state" role="status" aria-live="polite">
      <span className="skeleton skeleton--label" aria-hidden="true" />
      <p className="ux-state__title">{title}</p>
      {body && <p className="muted measure">{body}</p>}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action
}: {
  readonly title: string;
  readonly body: string;
  readonly action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <h2 className="ux-state__title">{title}</h2>
      <p className="muted measure">{body}</p>
      {action && <div className="ux-state__actions">{action}</div>}
    </div>
  );
}

export function RecoveryNotice({
  kind,
  detail,
  onRetry,
  onSettings,
  compact = false
}: {
  readonly kind: RecoveryKind;
  readonly detail?: string | null;
  readonly onRetry?: () => void;
  readonly onSettings?: () => void;
  readonly compact?: boolean;
}) {
  const text = useInterfaceText();
  const copy = recoveryCopy(kind, text);
  return (
    <div className={`recovery-notice ${compact ? "recovery-notice--compact" : ""}`} role="alert">
      <div>
        <p className="ux-state__title">{copy.title}</p>
        <p className="muted measure">{copy.body}</p>
      </div>
      {(onRetry || onSettings) && (
        <div className="ux-state__actions">
          {onRetry && (
            <button type="button" className="btn btn--sm btn--accent" onClick={onRetry}>
              {text.message("common.retry")}
            </button>
          )}
          {onSettings && (
            <button type="button" className="btn btn--sm" onClick={onSettings}>
              {text.message("common.openSettings")}
            </button>
          )}
        </div>
      )}
      {(detail || copy.developerHint) && (
        <details className="developer-diagnostics">
          <summary>{text.message("common.developerDiagnostics")}</summary>
          {copy.developerHint && <p>{copy.developerHint}</p>}
          {detail && <pre>{detail}</pre>}
        </details>
      )}
    </div>
  );
}

function recoveryCopy(kind: RecoveryKind, text?: InterfaceFormatter) {
  if (!text) {
    throw new Error("Recovery copy requires Interface locale context");
  }

  switch (kind) {
    case "api_unavailable":
      return {
        title: text.message("recovery.apiUnavailable.title"),
        body: text.message("recovery.apiUnavailable.body"),
        developerHint: text.message("recovery.apiUnavailable.hint")
      };
    case "model_unavailable":
      return {
        title: text.message("recovery.modelUnavailable.title"),
        body: text.message("recovery.modelUnavailable.body"),
        developerHint: text.message("recovery.modelUnavailable.hint")
      };
    case "generation_failed":
      return {
        title: text.message("recovery.generationFailed.title"),
        body: text.message("recovery.generationFailed.body"),
        developerHint: text.message("recovery.generationFailed.hint")
      };
    case "feedback_failed":
      return {
        title: text.message("recovery.feedbackFailed.title"),
        body: text.message("recovery.feedbackFailed.body"),
        developerHint: text.message("recovery.feedbackFailed.hint")
      };
    case "source_invalid":
      return {
        title: text.message("recovery.sourceInvalid.title"),
        body: text.message("recovery.sourceInvalid.body"),
        developerHint: text.message("recovery.sourceInvalid.hint")
      };
    case "ratification_failed":
      return {
        title: text.message("recovery.ratificationFailed.title"),
        body: text.message("recovery.ratificationFailed.body"),
        developerHint: text.message("recovery.ratificationFailed.hint")
      };
    case "permission_denied":
      return {
        title: text.message("recovery.permissionDenied.title"),
        body: text.message("recovery.permissionDenied.body"),
        developerHint: text.message("recovery.permissionDenied.hint")
      };
    case "unknown":
      return {
        title: text.message("recovery.unknown.title"),
        body: text.message("recovery.unknown.body"),
        developerHint: text.message("recovery.unknown.hint")
      };
  }
}
