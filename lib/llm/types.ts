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
  /** Lite mode (lite.ts): code runs the engines and writes the facts; the model only adds the plain-words part. For small local models. */
  lite?: boolean;
}

/** Per-call knobs. Full mode sends none; Lite mode sets all three. */
export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  /** Turn thinking off where the server supports it (Ollama's reasoning_effort). Thinking can use the whole output budget and return an empty answer. */
  reasoning?: "off";
}

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
  /** Set when the provider sent arguments that were not valid JSON. The call is answered with an error, not run. */
  argsError?: string;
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
  /** The provider stopped because it reached its output limit, so the text or the tool call may be cut off. */
  truncated?: boolean;
}

export type ProviderErrorKind = "auth" | "rate" | "credit" | "network" | "local-blocked" | "aborted" | "server";

export class ProviderError extends Error {
  constructor(
    readonly kind: ProviderErrorKind,
    message: string,
    readonly status?: number,
    /** From a Retry-After header, in milliseconds, when the provider sent one. */
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
