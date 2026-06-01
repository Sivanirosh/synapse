import type { CSSProperties } from "react";

export function AgentReadStrip({ cells = 14 }: { readonly cells?: number }) {
  return (
    <div className="agent-read-strip" aria-hidden>
      {Array.from({ length: cells }, (_, i) => (
        <span
          key={i}
          className="agent-read-strip__cell"
          style={{ "--scan-i": i } as CSSProperties}
        />
      ))}
    </div>
  );
}
