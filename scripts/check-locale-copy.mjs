#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const srcRoot = join(root, "packages/web/src");
const strict = process.argv.includes("--strict");

const files = listFiles(srcRoot).filter((file) => file.endsWith(".tsx"));
const candidates = [];

for (const file of files) {
  const text = readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/);

  for (const [index, line] of lines.entries()) {
    const lineNumber = index + 1;
    if (line.includes("text.message(") || line.includes("formatInterfaceMessage(")) continue;
    if (/^\s*readonly\s+/.test(line) || /^\s*type\s+/.test(line) || /^\s*export type\s+/.test(line)) continue;

    collectMatches({
      file,
      line,
      lineNumber,
      regex: /\b(?:aria-label|placeholder|title)=["']([^"']*[A-Za-z][^"']*)["']/g,
      kind: "attribute"
    });
    collectMatches({
      file,
      line,
      lineNumber,
      regex: />\s*([^<>{}]*[A-Za-z][^<>{}]*)\s*</g,
      kind: "jsx-text"
    });
    collectMatches({
      file,
      line,
      lineNumber,
      regex: /\btoast\.(?:success|error)\(\s*["'`]([^"'`]*[A-Za-z][^"'`]*)["'`]/g,
      kind: "toast"
    });
  }
}

const filtered = candidates.filter((candidate) => isCopyCandidate(candidate.copy));

if (filtered.length === 0) {
  console.log("No hardcoded UI copy candidates found.");
  process.exit(0);
}

console.log(`Hardcoded UI copy inventory: ${filtered.length} candidate${filtered.length === 1 ? "" : "s"}`);
for (const candidate of filtered) {
  console.log(`${relative(root, candidate.file)}:${candidate.lineNumber} [${candidate.kind}] ${JSON.stringify(candidate.copy)}`);
}

if (strict) {
  console.error("\nLocale copy strict mode failed. Move user-facing copy into @synapse/ui-system or classify it explicitly.");
  process.exit(1);
}

function listFiles(directory) {
  const entries = readdirSync(directory).flatMap((entry) => {
    const fullPath = join(directory, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) return listFiles(fullPath);
    return fullPath;
  });

  return entries;
}

function collectMatches({ file, line, lineNumber, regex, kind }) {
  for (const match of line.matchAll(regex)) {
    const copy = normalizeCopy(match[1] ?? "");
    if (copy) candidates.push({ file, lineNumber, kind, copy });
  }
}

function normalizeCopy(value) {
  return value.replace(/\s+/g, " ").trim();
}

function isCopyCandidate(copy) {
  if (copy.length < 3) return false;
  if (/^(true|false|button|submit|search|none|polite|alert|status|img|tab|presentation)$/i.test(copy)) return false;
  if (/^(Synapse|Ollama|llama\.cpp|Markdown)$/i.test(copy)) return false;
  if (/^(http|https|\/|\.|@|#|[a-z]+-[a-z-]+$)/i.test(copy)) return false;
  if (/^[A-Z0-9_]+$/.test(copy)) return false;
  return /[A-Za-z]{3,}/.test(copy);
}
