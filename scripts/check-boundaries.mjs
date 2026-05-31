import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx"]);

const RULES = {
  domainRuntime: "domain-does-not-import-runtime-modules",
  webLearningTruth: "web-consumes-contracts-not-learning-truth",
  webAdapters: "web-does-not-import-adapters",
  flashcardModelGateway: "flashcard-does-not-import-model-gateway",
  flashcardLearningCopilot: "flashcard-does-not-import-learning-copilot",
  providerSdkOnlyInAdapters: "provider-sdk-only-in-adapters",
  statisticsModelGateway: "statistics-does-not-import-model-gateway",
  langGraphOnlyInAdapters: "langgraph-only-in-adapters",
  voiceTransportOnly: "voice-pipeline-transport-only",
  externalProviderImplementation: "external-authoring-provider-implementation-not-core",
  strongerCopyleftSource: "stronger-copyleft-source-not-core",
  requiredExternalProviderDependency: "external-authoring-provider-not-required-dependency"
};

export async function checkBoundaries(root = process.cwd()) {
  const packagesRoot = path.join(root, "packages");
  const files = await collectSourceFiles(packagesRoot);
  const violations = [];

  for (const file of files) {
    const relativeFile = normalizePath(path.relative(root, file));
    const source = await readFile(file, "utf8");
    const imports = extractImportSpecifiers(source);

    if (hasStrongerCopyleftMarker(source)) {
      violations.push(
        violation({
          rule: RULES.strongerCopyleftSource,
          file: relativeFile,
          specifier: "source-license-marker",
          message: "AGPL/GPL implementation markers are blocked from Synapse core source."
        })
      );
    }

    for (const specifier of imports) {
      if (isExternalAuthoringProviderImplementationSpecifier(specifier)) {
        violations.push(
          violation({
            rule: RULES.externalProviderImplementation,
            file: relativeFile,
            specifier,
            message: "External authoring provider implementation code must stay optional and out of core packages."
          })
        );
      }

      if (
        relativeFile.startsWith("packages/domain/src/") &&
        importsSynapsePackage(specifier, ["@synapse/adapters", "@synapse/server", "@synapse/web"])
      ) {
        violations.push(
          violation({
            rule: RULES.domainRuntime,
            file: relativeFile,
            specifier,
            message: "Domain modules must not import runtime modules."
          })
        );
      }

      if (relativeFile.startsWith("packages/web/src/")) {
        if (importsSynapsePackage(specifier, ["@synapse/domain"])) {
          violations.push(
            violation({
              rule: RULES.webLearningTruth,
              file: relativeFile,
              specifier,
              message: "Web owns Learning experience and must consume contracts instead of Learning truth modules."
            })
          );
        }

        if (importsSynapsePackage(specifier, ["@synapse/adapters", "@synapse/server"])) {
          violations.push(
            violation({
              rule: RULES.webAdapters,
              file: relativeFile,
              specifier,
              message: "Web must not import adapters or server modules directly."
            })
          );
        }
      }

      if (relativeFile.startsWith("packages/domain/src/flashcard/")) {
        if (specifier.includes("model-gateway")) {
          violations.push(
            violation({
              rule: RULES.flashcardModelGateway,
              file: relativeFile,
              specifier,
              message: "Flashcard domain must not import Model Gateway."
            })
          );
        }

        if (specifier.includes("learning-copilot")) {
          violations.push(
            violation({
              rule: RULES.flashcardLearningCopilot,
              file: relativeFile,
              specifier,
              message: "Flashcard domain must not import Learning Copilot."
            })
          );
        }
      }

      if (!relativeFile.startsWith("packages/adapters/src/") && isProviderSdkSpecifier(specifier)) {
        violations.push(
          violation({
            rule: RULES.providerSdkOnlyInAdapters,
            file: relativeFile,
            specifier,
            message: "Provider SDKs must stay behind Synapse adapter modules."
          })
        );
      }

      if (!relativeFile.startsWith("packages/adapters/src/") && isLangGraphSpecifier(specifier)) {
        violations.push(
          violation({
            rule: RULES.langGraphOnlyInAdapters,
            file: relativeFile,
            specifier,
            message: "LangGraph must stay behind Synapse Agent Runtime adapter modules."
          })
        );
      }

      if (relativeFile.includes("/statistics/") && specifier.includes("model-gateway")) {
        violations.push(
          violation({
            rule: RULES.statisticsModelGateway,
            file: relativeFile,
            specifier,
            message: "Statistics must not import Model Gateway."
          })
        );
      }

      if (isVoiceFile(relativeFile) && isVoiceForbiddenSpecifier(specifier)) {
        violations.push(
          violation({
            rule: RULES.voiceTransportOnly,
            file: relativeFile,
            specifier,
            message: "Voice pipeline modules must stay transport-only."
          })
        );
      }
    }
  }

  const packageManifests = await collectPackageManifests(packagesRoot);

  for (const manifest of packageManifests) {
    const relativeFile = normalizePath(path.relative(root, manifest));
    const data = JSON.parse(await readFile(manifest, "utf8"));
    const dependencies = data.dependencies ?? {};

    for (const dependencyName of Object.keys(dependencies)) {
      if (isExternalAuthoringProviderImplementationSpecifier(dependencyName)) {
        violations.push(
          violation({
            rule: RULES.requiredExternalProviderDependency,
            file: relativeFile,
            specifier: dependencyName,
            message: "External authoring providers must not be required package dependencies."
          })
        );
      }
    }
  }

  return { violations };
}

async function collectSourceFiles(directory) {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];

    for (const entry of entries) {
      const entryPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        files.push(...(await collectSourceFiles(entryPath)));
      } else if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
        files.push(entryPath);
      }
    }

    return files;
  } catch (error) {
    if (error && error.code === "ENOENT") {
      return [];
    }

    throw error;
  }
}

async function collectPackageManifests(directory) {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    const manifests = [];

    for (const entry of entries) {
      const entryPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        manifests.push(...(await collectPackageManifests(entryPath)));
      } else if (entry.name === "package.json") {
        manifests.push(entryPath);
      }
    }

    return manifests;
  } catch (error) {
    if (error && error.code === "ENOENT") {
      return [];
    }

    throw error;
  }
}

function extractImportSpecifiers(source) {
  const imports = [];
  const lines = source.split(/\r?\n/);
  const importPattern = /^\s*import\s+(?:type\s+)?(?:[^'"]+?\s+from\s+)?["']([^"']+)["']/;
  const exportPattern = /^\s*export\s+(?:type\s+)?[^'"]+?\s+from\s+["']([^"']+)["']/;
  const dynamicPattern = /\bimport\(\s*["']([^"']+)["']\s*\)/g;

  for (const line of lines) {
    const staticMatch = line.match(importPattern) ?? line.match(exportPattern);

    if (staticMatch) {
      imports.push(staticMatch[1]);
    }

    for (const dynamicMatch of line.matchAll(dynamicPattern)) {
      imports.push(dynamicMatch[1]);
    }
  }

  return imports;
}

function importsSynapsePackage(specifier, packageNames) {
  return packageNames.some((packageName) => specifier === packageName || specifier.startsWith(`${packageName}/`));
}

function isProviderSdkSpecifier(specifier) {
  return specifier === "ai" || specifier === "@ai-sdk/react" || specifier.startsWith("@ai-sdk/");
}

function isLangGraphSpecifier(specifier) {
  return (
    specifier === "langgraph" ||
    specifier.startsWith("langgraph/") ||
    specifier === "@langchain/langgraph" ||
    specifier.startsWith("@langchain/langgraph/")
  );
}

function isExternalAuthoringProviderImplementationSpecifier(specifier) {
  const normalized = specifier.toLowerCase();

  return (
    normalized.includes("unsloth") ||
    normalized.includes("vercel-labs/opensrc") ||
    normalized.includes("@vercel/opensrc") ||
    normalized.includes("opensrc")
  );
}

function hasStrongerCopyleftMarker(source) {
  return /\b(?:AGPL|Affero|GPL-3\.0|GPLv3)\b/i.test(source);
}

function isVoiceFile(relativeFile) {
  return relativeFile.includes("/voice/") || relativeFile.endsWith("/voice.ts");
}

function isVoiceForbiddenSpecifier(specifier) {
  return (
    specifier.includes("model-gateway") ||
    specifier.includes("agent-runtime") ||
    specifier.includes("tool-registry")
  );
}

function normalizePath(value) {
  return value.split(path.sep).join("/");
}

function violation({ rule, file, specifier, message }) {
  return {
    rule,
    file,
    import: specifier,
    message
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await checkBoundaries(process.cwd());

  if (result.violations.length > 0) {
    for (const item of result.violations) {
      console.error(`${item.file}: ${item.rule}: ${item.import} - ${item.message}`);
    }

    process.exitCode = 1;
  }
}
