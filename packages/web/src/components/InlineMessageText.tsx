import type { ReactNode } from "react";

export function InlineMessageText({ text }: { readonly text: string }) {
  return <p>{renderStrongText(toLearnerFacingText(text))}</p>;
}

export function toLearnerFacingText(text: string): string {
  return text
    .replace(/\bStudy Context\b/g, "Deck")
    .replace(/\bstudy context\b/g, "Deck")
    .replace(/\bRetrieval Facet\b/g, "Review Card")
    .replace(/\bretrieval facet\b/g, "Review Card")
    .replace(/\bRatification\b/g, "approval")
    .replace(/\bratification\b/g, "approval")
    .replace(/\bScheduler\b/g, "schedule");
}

function renderStrongText(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const strongPattern = /\*\*([^*]+)\*\*/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = strongPattern.exec(text)) !== null) {
    if (match.index > cursor) parts.push(text.slice(cursor, match.index));
    parts.push(<strong key={`${match.index}_${match[1]}`}>{match[1]}</strong>);
    cursor = match.index + match[0].length;
  }

  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}
