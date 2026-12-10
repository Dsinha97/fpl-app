// What a local server can tell us about a model, and what the chat should do with it.
// Pure functions: the one network call is `modelInfo` in providers.ts.
//
// Two numbers are easy to mix up, so they are kept apart:
//   context    - what the server will actually use for a request (Ollama's num_ctx). When a prompt is longer,
//                Ollama drops the oldest text without an error. This is the one that decides whether full mode fits.
//   maxContext - the most the model can take, from its own metadata. Usually far larger (131072 for gemma4:e2b)
//                and irrelevant until num_ctx is raised to meet it.

export interface ModelInfo {
  /** null when the server did not say (older Ollama versions send no capabilities list). */
  tools: boolean | null;
  /** The context the server will use, in tokens. null when the model sets none and the server's own default applies. */
  context: number | null;
  /** The model's own limit, in tokens. null when its metadata does not say. */
  maxContext: number | null;
}

/** Full mode sends its instructions and seven tool descriptions on every call, then tool results and earlier turns. Below this it will not fit comfortably. */
export const FULL_MODE_MIN_CONTEXT = 16384;
/** At or below this, Lite mode is the better default. */
export const LITE_CONTEXT_MAX = 8192;

/** Reads the body of Ollama's POST /api/show. Anything it does not recognise becomes null, never a guess. */
export function parseOllamaShow(body: unknown): ModelInfo {
  const o = (body && typeof body === "object" ? body : {}) as { capabilities?: unknown; parameters?: unknown; model_info?: unknown };

  const caps = Array.isArray(o.capabilities) ? o.capabilities.map(String) : null;

  // "parameters" is the Modelfile's settings as text, one "name value" per line.
  const numCtx = typeof o.parameters === "string" ? /^\s*num_ctx\s+(\d+)\s*$/m.exec(o.parameters) : null;

  let max: number | null = null;
  if (o.model_info && typeof o.model_info === "object") {
    for (const [k, v] of Object.entries(o.model_info as Record<string, unknown>)) {
      if (k.endsWith(".context_length") && typeof v === "number" && Number.isFinite(v)) {
        max = v;
        break;
      }
    }
  }

  return { tools: caps ? caps.includes("tools") : null, context: numCtx ? Number(numCtx[1]) : null, maxContext: max };
}

/** True when the model's own report says full mode is a poor fit: no tool support, or a small context. */
export function liteRecommended(info: ModelInfo | null): boolean {
  if (!info) return false;
  return info.tools === false || (info.context !== null && info.context <= LITE_CONTEXT_MAX);
}

/** About how many tokens the instructions and tool descriptions take. Four characters a token is a rough rule, so callers say "about". */
export function fullModeOverheadTokens(system: string, tools: { name: string; description: string; parameters: unknown }[]): number {
  return Math.ceil((system.length + JSON.stringify(tools).length) / 4);
}

const n = (x: number) => x.toLocaleString("en-US");

/** The reason full mode is a poor fit for this model, or null when nothing in the report says so. */
export function fullModeWarning(info: ModelInfo | null, overheadTokens: number): { title: string; text: string } | null {
  if (!info) return null;
  if (info.tools === false) {
    return {
      title: "This model reports no tool support",
      text: "Full mode depends on tool calling, so expect wrong or empty answers. Turn on Lite mode, which never needs it.",
    };
  }
  if (info.context !== null && info.context < FULL_MODE_MIN_CONTEXT) {
    return {
      title: `Small context: ${n(info.context)} tokens`,
      text: `Full mode's instructions and tool descriptions alone take about ${n(overheadTokens)} tokens, before your question, the tool results and earlier turns. When a request is too long Ollama drops the oldest text without an error, so the model can lose its instructions. Raise num_ctx for this model, or turn on Lite mode.`,
    };
  }
  return null;
}

/** One line for the settings page. */
export function describeInfo(info: ModelInfo): string {
  const parts: string[] = [];
  if (info.context !== null) {
    parts.push(`Context ${n(info.context)} tokens${info.maxContext !== null && info.maxContext !== info.context ? ` (the model can take ${n(info.maxContext)})` : ""}`);
  } else if (info.maxContext !== null) {
    parts.push(`The model can take ${n(info.maxContext)} tokens; the server's own default context applies and this page cannot see it`);
  }
  if (info.tools !== null) parts.push(info.tools ? "supports tools" : "no tool support");
  return parts.join(" · ");
}
