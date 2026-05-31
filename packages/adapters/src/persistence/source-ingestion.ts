import type { SourceInboxContentType } from "@synapse/domain";

export type SourceChunkDraft = {
  readonly headingPath: readonly string[];
  readonly text: string;
  readonly startOffset?: number;
  readonly endOffset?: number;
};

export function normalizeSourceText(text: string): string {
  return text.replace(/\r\n?/g, "\n").trim();
}

export function chunkSourceText(input: {
  readonly text: string;
  readonly contentType: SourceInboxContentType;
  readonly maxChunkCharacters: number;
}): { readonly chunks: readonly SourceChunkDraft[]; readonly errors: readonly { code: string; message: string }[] } {
  const chunks = input.contentType === "text/markdown" ? chunkMarkdown(input.text) : chunkParagraphs(input.text, []);
  const oversized = chunks.find((chunk) => chunk.text.length > input.maxChunkCharacters);

  if (oversized) {
    return {
      chunks: [],
      errors: [
        {
          code: "chunk_too_large",
          message: `Source chunk exceeds ${input.maxChunkCharacters} characters`
        }
      ]
    };
  }

  return {
    chunks,
    errors: []
  };
}

function chunkParagraphs(text: string, headingPath: readonly string[]): SourceChunkDraft[] {
  return collectParagraphChunks(
    text.split("\n").map((content, index, lines) => {
      const startOffset = lines.slice(0, index).join("\n").length + (index === 0 ? 0 : 1);
      return {
        content,
        startOffset,
        endOffset: startOffset + content.length
      };
    }),
    headingPath
  );
}

function chunkMarkdown(text: string): SourceChunkDraft[] {
  const lines = text.split("\n");
  const lineRecords = lines.map((content, index) => {
    const startOffset = lines.slice(0, index).join("\n").length + (index === 0 ? 0 : 1);
    return {
      content,
      startOffset,
      endOffset: startOffset + content.length
    };
  });
  const chunks: SourceChunkDraft[] = [];
  const headingStack: { level: number; title: string }[] = [];
  let paragraphLines: typeof lineRecords = [];

  const flushParagraph = () => {
    chunks.push(...collectParagraphChunks(paragraphLines, headingStack.map((heading) => heading.title)));
    paragraphLines = [];
  };

  for (const line of lineRecords) {
    const heading = line.content.match(/^(#{1,6})\s+(.+?)\s*#*$/);

    if (heading) {
      flushParagraph();
      const level = heading[1].length;
      const title = heading[2].trim();
      while (headingStack.at(-1) && headingStack.at(-1)!.level >= level) {
        headingStack.pop();
      }
      headingStack.push({ level, title });
      continue;
    }

    paragraphLines.push(line);
  }

  flushParagraph();
  return chunks;
}

function collectParagraphChunks(
  lines: readonly { readonly content: string; readonly startOffset: number; readonly endOffset: number }[],
  headingPath: readonly string[]
): SourceChunkDraft[] {
  const chunks: SourceChunkDraft[] = [];
  let current: typeof lines = [];

  const flush = () => {
    const nonBlank = current.filter((line) => line.content.trim().length > 0);

    if (nonBlank.length > 0) {
      chunks.push({
        headingPath,
        text: nonBlank.map((line) => line.content.trim()).join("\n"),
        startOffset: nonBlank[0].startOffset,
        endOffset: nonBlank.at(-1)!.endOffset
      });
    }

    current = [];
  };

  for (const line of lines) {
    if (line.content.trim().length === 0) {
      flush();
    } else {
      current = [...current, line];
    }
  }

  flush();
  return chunks;
}
