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
  /**
   * Where the key is kept (store.ts). False: this tab's session only, so it is gone when the tab or browser closes.
   * True: saved in this browser, encrypted with a passphrase, until "Forget key". Absent on a config saved before this option existed, which was
   * always saved, so absent reads as true. The adapters ignore it.
   */
  remember?: boolean;
  /** Set by the store when loading: the remembered key is encrypted. Never written. */
  protected?: boolean;
}

/** Per-call knobs. Full mode sends none; Lite mode sets all three. */
export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  /** Turn thinking off where the server supports it (Ollama's reasoning_effort). Thinking can use the whole output budget and return an empty answer. */
  reasoning?: "off";
  /**
   * When set, the reply is streamed and this is called with each piece of text as it arrives. The returned turn is the
   * same as without streaming. Text that comes before a tool call is reported too; the caller decides what to show.
   */
  onText?: (delta: string) => void;
}

/** What a provider reports it counted for one call. Fields a provider does not report are left out, never guessed. */
export interface Usage {
  input?: number;
  output?: number;
  /** Input tokens read back from the provider's prompt cache, where it says so. */
  cached?: number;
}

/** Adds usage across calls. A field is present in the total only if some call reported it. */
export function addUsage(a: Usage | undefined, b: Usage | undefined): Usage | undefined {
  if (!a) return b;
  if (!b) return a;
  const out: Usage = {};
  for (const k of ["input", "output", "cached"] as const) {
    if (a[k] !== undefined || b[k] !== undefined) out[k] = (a[k] ?? 0) + (b[k] ?? 0);
  }
  return out;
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
  usage?: Usage;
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
