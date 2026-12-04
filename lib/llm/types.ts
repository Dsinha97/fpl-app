// One message shape for every provider. The adapters in providers.ts translate
// to and from each vendor's wire format, so the agent loop and the UI never see
// a vendor-specific type.

export type ProviderKind = "anthropic" | "openai" | "gemini" | "openai-compatible";

export interface ProviderConfig {
  kind: ProviderKind;
  apiKey: string;
  /** Only for `openai-compatible`: the base URL up to and including /v1. */
  baseUrl?: string;
  model: string;
}

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ToolResult {
  id: string;
  name: string;
  /** JSON string the model reads. */
  content: string;
  isError?: boolean;
}

export type ChatMessage =
  | { role: "user"; text: string }
  | {
      role: "assistant";
      text: string;
      toolCalls?: ToolCall[];
      /** Provider-specific payload that must be replayed untouched (Gemini thought signatures). */
      raw?: unknown;
    }
  | { role: "tool"; results: ToolResult[] };

export interface ToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ChatTurn {
  text: string;
  toolCalls: ToolCall[];
  raw?: unknown;
}

export type ProviderErrorKind = "auth" | "rate" | "credit" | "network" | "local-blocked" | "aborted" | "server";

export class ProviderError extends Error {
  constructor(
    readonly kind: ProviderErrorKind,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
