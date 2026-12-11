// Provider adapters. Every call goes browser-direct with the user's own key;
// nothing here touches the app's server. Each adapter maps the shared
// ChatMessage shape to one vendor's wire format and back.
//
// Streaming is opt-in per call (ChatOptions.onText). Without it a turn returns when the model finishes. Either way the
// reply is turned into the same shape before the shared parsing runs, so streaming adds no second reading of a reply.

import {
  ProviderError,
  type ChatMessage,
  type ChatOptions,
  type ChatTurn,
  type ProviderConfig,
  type ProviderKind,
  type ToolCall,
  type ToolSpec,
  type Usage,
} from "./types";
import { readSse, type SseEvent } from "./sse";
import { parseOllamaShow, type ModelInfo } from "./model-info";

const ANTHROPIC_URL = "https://api.anthropic.com/v1";
const OPENAI_URL = "https://api.openai.com/v1";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta";
export const OLLAMA_URL = "http://localhost:11434/v1";

export interface ProviderPreset {
  id: string;
  label: string;
  kind: ProviderKind;
  /** Fixed base URL for a preset; absent for Custom, where the user types it. */
  baseUrl?: string;
  needsKey: boolean;
  /** One line under the picker. */
  hint?: string;
}

export const PRESETS: ProviderPreset[] = [
  { id: "anthropic", label: "Anthropic (Claude)", kind: "anthropic", needsKey: true },
  { id: "openai", label: "OpenAI", kind: "openai", needsKey: true },
  { id: "gemini", label: "Google Gemini", kind: "gemini", needsKey: true },
  {
    id: "openrouter",
    label: "OpenRouter",
    kind: "openai-compatible",
    baseUrl: "https://openrouter.ai/api/v1",
    needsKey: true,
    hint: "One key for many models. Pick one that supports tool use.",
  },
  {
    id: "ollama",
    label: "Ollama (on this computer)",
    kind: "openai-compatible",
    baseUrl: "http://localhost:11434/v1",
    needsKey: false,
    hint: "No key. Ollama must be running and allow this site (OLLAMA_ORIGINS). Cloud models you have signed in to also appear here.",
  },
  {
    id: "custom",
    label: "Other OpenAI-compatible URL",
    kind: "openai-compatible",
    needsKey: false,
    hint: "Any server that speaks the OpenAI chat API and allows calls from a browser.",
  },
];

/** The preset a saved config belongs to, so the picker shows the right row. */
export function presetFor(cfg: Pick<ProviderConfig, "kind" | "baseUrl">): ProviderPreset {
  if (cfg.kind !== "openai-compatible") return PRESETS.find((p) => p.kind === cfg.kind) ?? PRESETS[0];
  const url = (cfg.baseUrl ?? "").replace(/\/+$/, "");
  return PRESETS.find((p) => p.baseUrl && p.baseUrl === url) ?? PRESETS[PRESETS.length - 1];
}

/** Hosts known to refuse browser calls, with what to do instead. */
export function browserBlockedHint(baseUrl: string): string | null {
  if (/^https?:\/\/([a-z0-9-]+\.)?ollama\.com(\/|$)/i.test(baseUrl)) {
    return "Ollama Cloud does not allow calls from a web page (its servers send no CORS headers), so this app cannot reach it directly. To use its cloud models, run Ollama on your computer, sign in with `ollama signin`, and choose \"Ollama (on this computer)\": cloud models then appear in its list.";
  }
  return null;
}

export const PROVIDER_LABEL: Record<ProviderKind, string> = {
  anthropic: "Anthropic (Claude)",
  openai: "OpenAI",
  gemini: "Google Gemini",
  "openai-compatible": "OpenAI-compatible URL",
};

/** Best guess from a key's prefix. A guess only: the user can override it. */
export const OPENROUTER_URL = "https://openrouter.ai/api/v1";

export interface ProviderGuess {
  kind: ProviderKind;
  baseUrl?: string;
  /** Shown to the user: what the prefix looked like. */
  label: string;
}

export function guessProvider(key: string): ProviderGuess | null {
  const k = key.trim();
  if (k.startsWith("sk-ant-")) return { kind: "anthropic", label: "an Anthropic" };
  if (k.startsWith("AIza")) return { kind: "gemini", label: "a Google Gemini" };
  // Must come before the generic sk- check: OpenRouter keys start sk-or-.
  if (k.startsWith("sk-or-")) return { kind: "openai-compatible", baseUrl: OPENROUTER_URL, label: "an OpenRouter" };
  if (k.startsWith("sk-")) return { kind: "openai", label: "an OpenAI" };
  return null;
}

const isLocal = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(url);

function baseOf(cfg: Pick<ProviderConfig, "kind" | "baseUrl">): string {
  switch (cfg.kind) {
    case "anthropic":
      return ANTHROPIC_URL;
    case "openai":
      return OPENAI_URL;
    case "gemini":
      return GEMINI_URL;
    case "openai-compatible":
      return (cfg.baseUrl ?? "").replace(/\/+$/, "");
  }
}

/**
 * Retries for a busy provider: a 429 (rate) or a 5xx. Not for auth, credit, a bad
 * request, or a network failure (usually a blocked origin, which a retry cannot fix).
 * Mutable so tests can set the delay to zero.
 */
export const retryPolicy = {
  retries: 2,
  baseMs: 1000,
  maxMs: 8000,
  sleep: (ms: number, signal?: AbortSignal) =>
    new Promise<void>((resolve) => {
      const t = setTimeout(resolve, ms);
      signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(t);
          resolve();
        },
        { once: true },
      );
    }),
};

async function request(cfg: Pick<ProviderConfig, "kind" | "baseUrl">, url: string, init: RequestInit): Promise<unknown> {
  return retrying(init, async () => (await openResponse(cfg, url, init)).json());
}

/** Streams a reply: retries the opening request like `request`, then hands each server-sent event to `onEvent`. */
async function requestStream(
  cfg: Pick<ProviderConfig, "kind" | "baseUrl">,
  url: string,
  init: RequestInit,
  onEvent: (e: SseEvent) => void,
): Promise<void> {
  const res = await retrying(init, () => openResponse(cfg, url, init));
  await readSse(res, onEvent);
}

async function retrying<T>(init: RequestInit, run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (err) {
      const busy = err instanceof ProviderError && (err.kind === "rate" || (err.kind === "server" && (err.status ?? 0) >= 500));
      if (!busy || attempt >= retryPolicy.retries || init.signal?.aborted) throw err;
      const wait = Math.min(retryPolicy.maxMs, err.retryAfterMs ?? retryPolicy.baseMs * 2 ** attempt);
      await retryPolicy.sleep(wait, init.signal ?? undefined);
      if (init.signal?.aborted) throw new ProviderError("aborted", "Stopped.");
    }
  }
}

/** Sends the request and returns the Response when the provider accepted it; maps every failure to a ProviderError. */
async function openResponse(
  cfg: Pick<ProviderConfig, "kind" | "baseUrl">,
  url: string,
  init: RequestInit,
): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw new ProviderError("aborted", "Stopped.");
    if (cfg.kind === "openai-compatible" && isLocal(url)) {
      throw new ProviderError(
        "local-blocked",
        "The browser could not reach your local server. If it is running, it is refusing this site's origin. For Ollama, set OLLAMA_ORIGINS to https://fpldecision.com and restart it. Safari also blocks an https page from calling http://localhost.",
      );
    }
    throw new ProviderError(
      "network",
      browserBlockedHint(url) ??
        "Could not reach the provider. Check your connection and the URL. Some providers do not allow calls from a browser.",
    );
  }

  if (res.ok) return res;

  let detail = "";
  try {
    const body = (await res.json()) as { error?: { message?: string } | string; message?: string };
    detail = typeof body.error === "string" ? body.error : (body.error?.message ?? body.message ?? "");
  } catch {
    /* body was not JSON */
  }
  const lower = detail.toLowerCase();
  if (res.status === 401 || res.status === 403) {
    if (cfg.kind === "openai-compatible" && isLocal(url)) {
      throw new ProviderError(
        "local-blocked",
        "Your local server refused this site's origin (403). For Ollama, set OLLAMA_ORIGINS to https://fpldecision.com and restart it.",
        res.status,
      );
    }
    throw new ProviderError("auth", "The provider rejected this key. Check it is correct and still active.", res.status);
  }
  if (res.status === 402 || lower.includes("credit") || lower.includes("quota") || lower.includes("billing")) {
    throw new ProviderError("credit", `The provider says this key is out of credit or quota.${detail ? ` (${detail})` : ""}`, res.status);
  }
  const retryAfter = Number(res.headers.get("retry-after"));
  const retryAfterMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : undefined;
  if (res.status === 429) {
    throw new ProviderError("rate", "The provider is rate limiting this key. Wait a moment and try again.", res.status, retryAfterMs);
  }
  throw new ProviderError("server", `The provider returned ${res.status}.${detail ? ` ${detail}` : ""}`, res.status, retryAfterMs);
}

// ------------------------------------------------------------------ models

const NOT_CHAT = /embed|whisper|tts|dall-e|moderation|transcribe|realtime|audio|image|davinci|babbage|search/i;

export async function listModels(cfg: Omit<ProviderConfig, "model">, signal?: AbortSignal): Promise<string[]> {
  const base = baseOf(cfg);
  if (!base) throw new ProviderError("network", "Enter a base URL first.");

  if (cfg.kind === "anthropic") {
    const data = (await request(cfg, `${base}/models?limit=100`, {
      headers: anthropicHeaders(cfg.apiKey),
      signal,
    })) as { data: { id: string }[] };
    return data.data.map((m) => m.id);
  }
  if (cfg.kind === "gemini") {
    const data = (await request(cfg, `${base}/models?pageSize=200`, {
      headers: { "x-goog-api-key": cfg.apiKey },
      signal,
    })) as { models: { name: string; supportedGenerationMethods?: string[] }[] };
    return data.models
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => m.name.replace(/^models\//, ""))
      .filter((id) => !NOT_CHAT.test(id));
  }
  const data = (await request(cfg, `${base}/models`, {
    headers: cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {},
    signal,
  })) as { data: { id: string }[] };
  const ids = data.data.map((m) => m.id);
  return (cfg.kind === "openai" ? ids.filter((id) => !NOT_CHAT.test(id)) : ids).sort();
}

/**
 * What a local Ollama says about one model (POST /api/show): tool support and context size.
 * Best effort. Any other server has no such endpoint, and a failure here must never block saving settings,
 * so every problem is null. Needs the same OLLAMA_ORIGINS allowance the chat itself needs.
 */
export async function modelInfo(cfg: Pick<ProviderConfig, "kind" | "baseUrl">, model: string, signal?: AbortSignal): Promise<ModelInfo | null> {
  if (cfg.kind !== "openai-compatible" || !model) return null;
  const base = baseOf(cfg);
  if (!base || !isLocal(base)) return null;
  try {
    const res = await fetch(`${base.replace(/\/v1$/, "")}/api/show`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model }),
      signal,
    });
    return res.ok ? parseOllamaShow(await res.json()) : null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ chat

export async function chatTurn(
  cfg: ProviderConfig,
  system: string,
  messages: ChatMessage[],
  tools: ToolSpec[],
  signal?: AbortSignal,
  opts?: ChatOptions,
): Promise<ChatTurn> {
  switch (cfg.kind) {
    case "anthropic":
      return anthropicTurn(cfg, system, messages, tools, signal, opts);
    case "gemini":
      return geminiTurn(cfg, system, messages, tools, signal, opts);
    default:
      return openaiTurn(cfg, system, messages, tools, signal, opts);
  }
}

const parseArgs = (s: unknown): Record<string, unknown> => {
  if (s && typeof s === "object") return s as Record<string, unknown>;
  try {
    const v = JSON.parse(String(s || "{}"));
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
};

/** Like parseArgs, but says so when the model sent text that is not a JSON object, so the call can be refused. */
function parseArgsStrict(s: unknown): { args: Record<string, unknown>; error?: string } {
  if (s && typeof s === "object") return { args: s as Record<string, unknown> };
  const str = String(s ?? "").trim();
  if (!str) return { args: {} };
  try {
    const v = JSON.parse(str);
    return v && typeof v === "object" && !Array.isArray(v)
      ? { args: v as Record<string, unknown> }
      : { args: {}, error: "The arguments must be a JSON object." };
  } catch {
    return { args: {}, error: "The arguments were not valid JSON." };
  }
}

// ---- Anthropic

const anthropicHeaders = (key: string) => ({
  "x-api-key": key,
  "anthropic-version": "2023-06-01",
  // Required for a browser call; the key is the user's own and stays on their device.
  "anthropic-dangerous-direct-browser-access": "true",
  "content-type": "application/json",
});

async function anthropicTurn(
  cfg: ProviderConfig,
  system: string,
  messages: ChatMessage[],
  tools: ToolSpec[],
  signal?: AbortSignal,
  opts?: ChatOptions,
): Promise<ChatTurn> {
  const wire = messages.map((m) => {
    if (m.role === "user") return { role: "user", content: m.text };
    if (m.role === "tool") {
      return {
        role: "user",
        content: m.results.map((r) => ({
          type: "tool_result",
          tool_use_id: r.id,
          content: r.content,
          ...(r.isError ? { is_error: true } : {}),
        })),
      };
    }
    const content: unknown[] = [];
    if (m.text) content.push({ type: "text", text: m.text });
    for (const c of m.toolCalls ?? []) content.push({ type: "tool_use", id: c.id, name: c.name, input: c.args });
    return { role: "assistant", content };
  });

  const init: RequestInit = {
    method: "POST",
    headers: anthropicHeaders(cfg.apiKey),
    signal,
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: opts?.maxTokens ?? 4096,
      ...(opts?.onText ? { stream: true } : {}),
      ...(opts?.temperature !== undefined ? { temperature: opts.temperature } : {}),
      // The system prompt and tool list are identical on every call of every turn, so mark them
      // cacheable: the provider reads them back at a fraction of the cost and latency.
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: wire,
      tools: tools.map((t, i) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters,
        ...(i === tools.length - 1 ? { cache_control: { type: "ephemeral" } } : {}),
      })),
    }),
  };
  const data = (opts?.onText ? await streamAnthropic(cfg, `${ANTHROPIC_URL}/messages`, init, opts.onText) : await request(cfg, `${ANTHROPIC_URL}/messages`, init)) as AnthropicReply;

  return {
    usage: anthropicUsage(data.usage),
    text: data.content
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("\n")
      .trim(),
    toolCalls: data.content
      .filter((b) => b.type === "tool_use")
      .map((b) => ({ id: b.id as string, name: b.name as string, args: parseArgs(b.input) })),
    truncated: data.stop_reason === "max_tokens",
  };
}

interface AnthropicUsage {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
}
interface AnthropicReply {
  content: { type: string; text?: string; id?: string; name?: string; input?: unknown }[];
  stop_reason?: string;
  usage?: AnthropicUsage;
}

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
/** Drops fields the provider did not report, and returns undefined when it reported none. */
function usageOf(u: Usage): Usage | undefined {
  const out: Usage = {};
  if (u.input !== undefined) out.input = u.input;
  if (u.output !== undefined) out.output = u.output;
  if (u.cached !== undefined) out.cached = u.cached;
  return Object.keys(out).length > 0 ? out : undefined;
}

// Anthropic's input_tokens counts only the part not served from cache, so cached reads are added back to show the
// size of the prompt, and are reported separately too.
function anthropicUsage(u: AnthropicUsage | undefined): Usage | undefined {
  if (!u) return undefined;
  const fresh = num(u.input_tokens);
  const cached = num(u.cache_read_input_tokens);
  return usageOf({ input: fresh === undefined && cached === undefined ? undefined : (fresh ?? 0) + (cached ?? 0), output: num(u.output_tokens), cached });
}

/** Reads Anthropic's event stream into the same object the non-streamed call returns. */
async function streamAnthropic(cfg: ProviderConfig, url: string, init: RequestInit, onText: (d: string) => void): Promise<AnthropicReply> {
  const blocks: { type: string; text: string; id?: string; name?: string; json: string }[] = [];
  let stop: string | undefined;
  const usage: AnthropicUsage = {};
  await requestStream(cfg, url, init, (e) => {
    let d: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    try {
      d = JSON.parse(e.data);
    } catch {
      return;
    }
    switch (d.type) {
      case "message_start":
        Object.assign(usage, d.message?.usage ?? {});
        break;
      case "content_block_start":
        blocks[d.index] = { type: d.content_block?.type, text: d.content_block?.text ?? "", id: d.content_block?.id, name: d.content_block?.name, json: "" };
        break;
      case "content_block_delta": {
        const b = blocks[d.index];
        if (!b) break;
        if (d.delta?.type === "text_delta") {
          b.text += d.delta.text ?? "";
          if (d.delta.text) onText(d.delta.text);
        } else if (d.delta?.type === "input_json_delta") b.json += d.delta.partial_json ?? "";
        break;
      }
      case "message_delta":
        stop = d.delta?.stop_reason ?? stop;
        if (d.usage?.output_tokens !== undefined) usage.output_tokens = d.usage.output_tokens;
        break;
      case "error":
        throw new ProviderError("server", `The provider stopped the reply: ${d.error?.message ?? "unknown error"}`);
    }
  });
  return {
    content: blocks
      .filter(Boolean)
      .map((b) => (b.type === "tool_use" ? { type: "tool_use", id: b.id, name: b.name, input: b.json } : { type: b.type, text: b.text })),
    stop_reason: stop,
    usage,
  };
}

// ---- OpenAI and OpenAI-compatible

/** `${base}|${model}` pairs whose server asked for reasoning_effort "none" when tools are sent. Kept for the page's life. */
const needsNoReasoning = new Set<string>();
/** For tests: forget what has been learned about models. */
export function resetProviderMemory(): void {
  needsNoReasoning.clear();
}

async function openaiTurn(
  cfg: ProviderConfig,
  system: string,
  messages: ChatMessage[],
  tools: ToolSpec[],
  signal?: AbortSignal,
  opts?: ChatOptions,
): Promise<ChatTurn> {
  const wire: unknown[] = [{ role: "system", content: system }];
  for (const m of messages) {
    if (m.role === "user") wire.push({ role: "user", content: m.text });
    else if (m.role === "tool") {
      for (const r of m.results) wire.push({ role: "tool", tool_call_id: r.id, content: r.content });
    } else {
      wire.push({
        role: "assistant",
        content: m.text || null,
        ...(m.toolCalls?.length
          ? {
              tool_calls: m.toolCalls.map((c) => ({
                id: c.id,
                type: "function",
                function: { name: c.name, arguments: JSON.stringify(c.args) },
              })),
            }
          : {}),
      });
    }
  }

  const base = baseOf(cfg);
  if (!base) throw new ProviderError("network", "Enter a base URL first.");
  const send = (noReasoning: boolean) => {
    const init: RequestInit = {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      signal,
      body: JSON.stringify({
        model: cfg.model,
        messages: wire,
        ...(opts?.onText ? { stream: true, stream_options: { include_usage: true } } : {}),
        // An empty tools array is rejected by some servers, so send the key only when there are tools.
        ...(tools.length > 0
          ? { tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } })) }
          : {}),
        ...(opts?.temperature !== undefined ? { temperature: opts.temperature } : {}),
        ...(opts?.maxTokens !== undefined ? { max_tokens: opts.maxTokens } : {}),
        // Sent up front only for a local or custom server, or once OpenAI has told us this model needs it:
        // the official API rejects "none" on non-reasoning models.
        ...(noReasoning || (opts?.reasoning === "off" && cfg.kind === "openai-compatible") ? { reasoning_effort: "none" } : {}),
      }),
    };
    return opts?.onText ? streamOpenai(cfg, `${base}/chat/completions`, init, opts.onText) : request(cfg, `${base}/chat/completions`, init);
  };

  const modelKey = `${base}|${cfg.model}`;
  let raw: unknown;
  try {
    raw = await send(needsNoReasoning.has(modelKey));
  } catch (err) {
    // Reasoning models such as gpt-6-luna refuse function tools on this endpoint unless reasoning is off, and say so.
    // Retry once with it off and remember, so only a model that asks for this ever gets it.
    if (tools.length > 0 && !needsNoReasoning.has(modelKey) && err instanceof ProviderError && err.status === 400 && /reasoning_effort/i.test(err.message)) {
      needsNoReasoning.add(modelKey);
      raw = await send(true);
    } else throw err;
  }
  const data = raw as OpenaiReply;

  const msg = data.choices[0]?.message;
  if (!msg) throw new ProviderError("server", "The provider returned no answer.");
  const toolCalls: ToolCall[] = (msg.tool_calls ?? []).map((c) => {
    const parsed = parseArgsStrict(c.function.arguments);
    return { id: c.id, name: c.function.name, args: parsed.args, ...(parsed.error ? { argsError: parsed.error } : {}) };
  });
  const u = data.usage;
  return {
    text: (msg.content ?? "").trim(),
    toolCalls,
    truncated: data.choices[0]?.finish_reason === "length",
    usage: u ? usageOf({ input: num(u.prompt_tokens), output: num(u.completion_tokens), cached: num(u.prompt_tokens_details?.cached_tokens) }) : undefined,
  };
}

interface OpenaiReply {
  choices: {
    finish_reason?: string | null;
    message: {
      content: string | null;
      tool_calls?: { id: string; function: { name: string; arguments: string } }[];
    };
  }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
}

/** Reads an OpenAI-style chunk stream into the object the non-streamed call returns. */
async function streamOpenai(cfg: ProviderConfig, url: string, init: RequestInit, onText: (d: string) => void): Promise<OpenaiReply> {
  let content = "";
  let finish: string | null | undefined;
  let usage: OpenaiReply["usage"];
  const calls: { id: string; name: string; args: string }[] = [];
  await requestStream(cfg, url, init, (e) => {
    let d: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    try {
      d = JSON.parse(e.data);
    } catch {
      return;
    }
    if (d.error) throw new ProviderError("server", `The provider stopped the reply: ${d.error.message ?? "unknown error"}`);
    if (d.usage) usage = d.usage;
    const choice = d.choices?.[0];
    if (!choice) return;
    if (choice.finish_reason) finish = choice.finish_reason;
    const delta = choice.delta ?? {};
    if (typeof delta.content === "string" && delta.content) {
      content += delta.content;
      onText(delta.content);
    }
    for (const t of delta.tool_calls ?? []) {
      // Pieces of one call share an index; the id and name arrive on the first piece, the arguments in fragments.
      const c = (calls[t.index ?? 0] ??= { id: "", name: "", args: "" });
      if (t.id) c.id = t.id;
      if (t.function?.name) c.name += t.function.name;
      if (t.function?.arguments) c.args += t.function.arguments;
    }
  });
  const made = calls.filter(Boolean);
  return {
    choices: [
      {
        finish_reason: finish,
        message: {
          content: content || null,
          ...(made.length > 0 ? { tool_calls: made.map((c, i) => ({ id: c.id || `call_${i}`, function: { name: c.name, arguments: c.args } })) } : {}),
        },
      },
    ],
    usage,
  };
}

// ---- Gemini

/** Gemini's schema dialect rejects `additionalProperties`; strip it recursively. */
function geminiSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(geminiSchema);
  if (schema && typeof schema === "object") {
    return Object.fromEntries(
      Object.entries(schema as Record<string, unknown>)
        .filter(([k]) => k !== "additionalProperties")
        .map(([k, v]) => [k, geminiSchema(v)]),
    );
  }
  return schema;
}

async function geminiTurn(
  cfg: ProviderConfig,
  system: string,
  messages: ChatMessage[],
  tools: ToolSpec[],
  signal?: AbortSignal,
  opts?: ChatOptions,
): Promise<ChatTurn> {
  const contents: unknown[] = [];
  for (const m of messages) {
    if (m.role === "user") contents.push({ role: "user", parts: [{ text: m.text }] });
    else if (m.role === "tool") {
      contents.push({
        role: "user",
        parts: m.results.map((r) => ({
          functionResponse: { name: r.name, response: { content: safeJson(r.content) } },
        })),
      });
    } else if (m.raw) {
      // Replay the model's own parts so thought signatures survive.
      contents.push({ role: "model", parts: m.raw });
    } else {
      const parts: unknown[] = [];
      if (m.text) parts.push({ text: m.text });
      for (const c of m.toolCalls ?? []) parts.push({ functionCall: { name: c.name, args: c.args } });
      contents.push({ role: "model", parts });
    }
  }

  const geminiUrl = `${GEMINI_URL}/models/${encodeURIComponent(cfg.model)}:${opts?.onText ? "streamGenerateContent?alt=sse" : "generateContent"}`;
  const init: RequestInit = {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": cfg.apiKey },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      ...(tools.length > 0
        ? {
            tools: [
              {
                functionDeclarations: tools.map((t) => ({
                  name: t.name,
                  description: t.description,
                  parameters: geminiSchema(t.parameters),
                })),
              },
            ],
          }
        : {}),
      ...(opts?.temperature !== undefined || opts?.maxTokens !== undefined
        ? {
            generationConfig: {
              ...(opts?.temperature !== undefined ? { temperature: opts.temperature } : {}),
              ...(opts?.maxTokens !== undefined ? { maxOutputTokens: opts.maxTokens } : {}),
            },
          }
        : {}),
    }),
  };
  const data = (opts?.onText ? await streamGemini(cfg, geminiUrl, init, opts.onText) : await request(cfg, geminiUrl, init)) as GeminiReply;

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  if (parts.length === 0) throw new ProviderError("server", "The provider returned no answer.");
  const turnId = crypto.randomUUID();
  let n = 0;
  return {
    text: parts
      .filter((p) => p.text && !p.thought)
      .map((p) => p.text)
      .join("\n")
      .trim(),
    toolCalls: parts
      .filter((p) => p.functionCall)
      .map((p) => ({ id: `call_${turnId}_${n++}`, name: p.functionCall!.name, args: parseArgs(p.functionCall!.args) })),
    raw: parts,
    truncated: data.candidates?.[0]?.finishReason === "MAX_TOKENS",
    usage: data.usageMetadata
      ? usageOf({ input: num(data.usageMetadata.promptTokenCount), output: num(data.usageMetadata.candidatesTokenCount), cached: num(data.usageMetadata.cachedContentTokenCount) })
      : undefined,
  };
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
  functionCall?: { name: string; args?: unknown };
  [k: string]: unknown;
}
interface GeminiReply {
  candidates?: { finishReason?: string; content?: { parts?: GeminiPart[] } }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; cachedContentTokenCount?: number };
}

/** Reads Gemini's chunk stream into the object the non-streamed call returns, keeping every part (thought signatures included) in order. */
async function streamGemini(cfg: ProviderConfig, url: string, init: RequestInit, onText: (d: string) => void): Promise<GeminiReply> {
  const parts: GeminiPart[] = [];
  let finish: string | undefined;
  let usage: GeminiReply["usageMetadata"];
  await requestStream(cfg, url, init, (e) => {
    let d: GeminiReply & { error?: { message?: string } };
    try {
      d = JSON.parse(e.data);
    } catch {
      return;
    }
    if (d.error) throw new ProviderError("server", `The provider stopped the reply: ${d.error.message ?? "unknown error"}`);
    if (d.usageMetadata) usage = d.usageMetadata;
    const cand = d.candidates?.[0];
    if (cand?.finishReason) finish = cand.finishReason;
    for (const p of cand?.content?.parts ?? []) {
      if (p.text && !p.thought) onText(p.text);
      const prev = parts[parts.length - 1];
      // Neighbouring plain-text fragments are one piece of text; anything carrying more than text stays as sent.
      const plain = (x: GeminiPart | undefined) => !!x && typeof x.text === "string" && !x.thought && Object.keys(x).length === 1;
      if (plain(p) && plain(prev)) prev.text = (prev.text ?? "") + p.text;
      else parts.push({ ...p });
    }
  });
  return { candidates: [{ finishReason: finish, content: { parts } }], usageMetadata: usage };
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}
