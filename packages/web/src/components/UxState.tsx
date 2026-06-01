import type { ReactNode } from "react";
import { recoveryCopy, type RecoveryKind } from "../data/recovery";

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
  const copy = recoveryCopy(kind);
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
              {copy.actions[0] ?? "Retry"}
            </button>
          )}
          {onSettings && (
            <button type="button" className="btn btn--sm" onClick={onSettings}>
              Open Settings
            </button>
          )}
        </div>
      )}
      {(detail || copy.developerHint) && (
        <details className="developer-diagnostics">
          <summary>Developer Diagnostics</summary>
          {copy.developerHint && <p>{copy.developerHint}</p>}
          {detail && <pre>{detail}</pre>}
        </details>
      )}
    </div>
  );
}
