import type { AgentRuntimeJsonObject } from "./agent-runtime.ts";

export type ToolMutationClass = "read" | "proposal" | "commit";

export type ToolExecutionScope = {
  readonly studyContextId?: string;
  readonly now?: string;
};

export type ToolExecutionRequest = {
  readonly toolName: string;
  readonly scope: ToolExecutionScope;
  readonly approval?: ToolApproval;
  readonly arguments: AgentRuntimeJsonObject;
};

export type ToolExecutionResult = {
  readonly toolName: string;
  readonly mutationClass: ToolMutationClass;
  readonly result: AgentRuntimeJsonObject;
};

export type ToolExecutionContext = {
  readonly scope: ToolExecutionScope;
  readonly approval?: ToolApproval;
  readonly arguments: AgentRuntimeJsonObject;
};

export type ToolApproval = {
  readonly approvalRequestId: string;
  readonly approved: boolean;
  readonly approvedBy: "learner";
  readonly approvedAt: string;
  readonly toolName: string;
};

export type ToolDefinition = {
  readonly name: string;
  readonly description: string;
  readonly mutationClass: ToolMutationClass;
  readonly execute: (context: ToolExecutionContext) => Promise<AgentRuntimeJsonObject> | AgentRuntimeJsonObject;
};

export type ToolSummary = {
  readonly name: string;
  readonly description: string;
  readonly mutationClass: ToolMutationClass;
};

export type ToolRegistry = {
  readonly register: (tool: ToolDefinition) => void;
  readonly execute: (request: ToolExecutionRequest) => Promise<ToolExecutionResult>;
  readonly listTools: (filter?: { readonly mutationClass?: ToolMutationClass }) => ToolSummary[];
};

export type ToolRegistryErrorCode =
  | "duplicate_tool"
  | "tool_not_registered"
  | "invalid_tool"
  | "invalid_scope"
  | "approval_required"
  | "approval_rejected";

export class ToolRegistryError extends Error {
  constructor(
    readonly code: ToolRegistryErrorCode,
    message: string,
    readonly toolName?: string
  ) {
    super(message);
    this.name = "ToolRegistryError";
  }
}

export function createToolRegistry(initialTools: readonly ToolDefinition[] = []): ToolRegistry {
  const tools = new Map<string, ToolDefinition>();

  const registry: ToolRegistry = {
    register(tool: ToolDefinition) {
      assertToolDefinition(tool);

      if (tools.has(tool.name)) {
        throw new ToolRegistryError("duplicate_tool", `Tool ${tool.name} is already registered`, tool.name);
      }

      tools.set(tool.name, tool);
    },
    async execute(request: ToolExecutionRequest) {
      const tool = tools.get(request.toolName);

      if (!tool) {
        throw new ToolRegistryError(
          "tool_not_registered",
          `Tool ${request.toolName} is not registered`,
          request.toolName
        );
      }

      return {
        toolName: tool.name,
        mutationClass: tool.mutationClass,
        result: await tool.execute({
          scope: request.scope,
          approval: request.approval,
          arguments: request.arguments
        })
      };
    },
    listTools(filter) {
      return Array.from(tools.values())
        .filter((tool) => !filter?.mutationClass || tool.mutationClass === filter.mutationClass)
        .map((tool) => ({
          name: tool.name,
          description: tool.description,
          mutationClass: tool.mutationClass
        }))
        .sort((left, right) => left.name.localeCompare(right.name));
    }
  };

  for (const tool of initialTools) {
    registry.register(tool);
  }

  return registry;
}

function assertToolDefinition(tool: ToolDefinition) {
  if (typeof tool.name !== "string" || tool.name.trim().length === 0) {
    throw new ToolRegistryError("invalid_tool", "Tool name is required");
  }

  if (!["read", "proposal", "commit"].includes(tool.mutationClass)) {
    throw new ToolRegistryError("invalid_tool", `Tool ${tool.name} has an unsupported mutation class`, tool.name);
  }
}
