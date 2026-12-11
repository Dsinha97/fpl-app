import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { describeInfo, FULL_MODE_MIN_CONTEXT, fullModeOverheadTokens, fullModeWarning, liteRecommended, parseOllamaShow, type ModelInfo } from "../model-info";
import { modelInfo } from "../providers";

// Trimmed from POST /api/show on Ollama 0.40.21, 2026-12-10. Only the fields the parser reads are kept.
const GEMMA4_E2B = {
  capabilities: ["completion", "vision", "audio", "tools", "thinking"],
  parameters: "draft_num_predict              3\nnum_ctx                        8192\ntemperature                    1\ntop_k                          64\ntop_p                          0.95",
  model_info: { "general.architecture": "gemma4", "gemma4.context_length": 131072 },
};
const QWEN35_2B = {
  capabilities: ["tools", "thinking", "completion"],
  parameters: "num_ctx                        8192",
  model_info: { "general.architecture": "qwen35", "qwen35.context_length": 262144 },
};

test("parseOllamaShow: reads tool support, the context the server will use, and the model's own limit", () => {
  assert.deepEqual(parseOllamaShow(GEMMA4_E2B), { tools: true, context: 8192, maxContext: 131072 });
  assert.deepEqual(parseOllamaShow(QWEN35_2B), { tools: true, context: 8192, maxContext: 262144 });
});

test("parseOllamaShow: the context is num_ctx, never the model's maximum", () => {
  assert.equal(parseOllamaShow(GEMMA4_E2B).context, 8192, "not 131072");
});

test("parseOllamaShow: what the server does not say is null, not a guess", () => {
  // An older Ollama sends no capabilities; a model with no num_ctx line uses the server's default.
  assert.deepEqual(parseOllamaShow({ parameters: "temperature 1", model_info: {} }), { tools: null, context: null, maxContext: null });
  assert.deepEqual(parseOllamaShow({ capabilities: ["completion"] }), { tools: false, context: null, maxContext: null });
  for (const junk of [null, undefined, 5, "x", [], {}]) assert.deepEqual(parseOllamaShow(junk), { tools: null, context: null, maxContext: null });
});

test("parseOllamaShow: a malformed num_ctx line is ignored", () => {
  assert.equal(parseOllamaShow({ parameters: "num_ctx lots" }).context, null);
  assert.equal(parseOllamaShow({ parameters: 42 }).context, null);
});

test("liteRecommended: no tools, or a context of 8192 or less; otherwise not", () => {
  assert.equal(liteRecommended(null), false, "no report, no opinion");
  assert.equal(liteRecommended({ tools: false, context: 65536, maxContext: null }), true);
  assert.equal(liteRecommended({ tools: true, context: 8192, maxContext: 131072 }), true);
  assert.equal(liteRecommended({ tools: true, context: 4096, maxContext: null }), true);
  assert.equal(liteRecommended({ tools: true, context: 8193, maxContext: null }), false);
  assert.equal(liteRecommended({ tools: true, context: 32768, maxContext: null }), false);
  assert.equal(liteRecommended({ tools: null, context: null, maxContext: null }), false, "unknown is not a reason");
});

test("fullModeWarning: no tools, or a context under 16k, with the reason; silent otherwise", () => {
  const noTools = fullModeWarning({ tools: false, context: 65536, maxContext: null }, 2500);
  assert.match(noTools?.title ?? "", /no tool support/);
  assert.match(noTools?.text ?? "", /Lite mode/);

  const small = fullModeWarning({ tools: true, context: 8192, maxContext: 131072 }, 2500);
  assert.equal(small?.title, "Small context: 8,192 tokens");
  assert.match(small?.text ?? "", /about 2,500 tokens/);
  assert.match(small?.text ?? "", /drops the oldest text without an error/);
  assert.match(small?.text ?? "", /Raise num_ctx/);

  assert.equal(fullModeWarning({ tools: true, context: FULL_MODE_MIN_CONTEXT, maxContext: null }, 2500), null, "16k is enough");
  assert.equal(fullModeWarning({ tools: true, context: null, maxContext: 131072 }, 2500), null, "an unknown context is not warned about");
  assert.equal(fullModeWarning(null, 2500), null);
});

test("fullModeWarning: no tool support is reported before a small context", () => {
  assert.match(fullModeWarning({ tools: false, context: 2048, maxContext: null }, 2500)?.title ?? "", /no tool support/);
});

test("describeInfo: shows the context the server uses and the model's limit, as the settings page does", () => {
  assert.equal(describeInfo(parseOllamaShow(GEMMA4_E2B)), "Context 8,192 tokens (the model can take 131,072) · supports tools");
  assert.equal(describeInfo(parseOllamaShow(QWEN35_2B)), "Context 8,192 tokens (the model can take 262,144) · supports tools");
  assert.equal(describeInfo({ tools: true, context: 32768, maxContext: 32768 }), "Context 32,768 tokens · supports tools");
  assert.equal(describeInfo({ tools: false, context: null, maxContext: null }), "no tool support");
  assert.match(describeInfo({ tools: null, context: null, maxContext: 131072 }), /default context applies and this page cannot see it/);
  assert.equal(describeInfo({ tools: null, context: null, maxContext: null }), "");
});

test("fullModeOverheadTokens: about a quarter of the characters sent", () => {
  assert.equal(fullModeOverheadTokens("a".repeat(400), []), Math.ceil((400 + 2) / 4));
  const big = fullModeOverheadTokens("x".repeat(4000), [{ name: "t", description: "d".repeat(4000), parameters: {} }]);
  assert.ok(big > 2000 && big < 2300, String(big));
});

// ---------------------------------------------------------------- modelInfo

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function stub(reply: (url: string, init?: RequestInit) => Response | Error) {
  const calls: { url: string; body: unknown }[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null });
    const r = reply(String(url), init);
    if (r instanceof Error) throw r;
    return r;
  }) as typeof fetch;
  return calls;
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const local = { kind: "openai-compatible" as const, baseUrl: "http://localhost:11434/v1" };

test("modelInfo: asks the local Ollama's /api/show about the chosen model", async () => {
  const calls = stub(() => json(GEMMA4_E2B));
  const info = await modelInfo(local, "gemma4:e2b");
  assert.deepEqual(info, { tools: true, context: 8192, maxContext: 131072 } satisfies ModelInfo);
  assert.deepEqual(calls, [{ url: "http://localhost:11434/api/show", body: { model: "gemma4:e2b" } }]);
});

test("modelInfo: only a local OpenAI-compatible server is asked; nothing else gets a request", async () => {
  const calls = stub(() => json(GEMMA4_E2B));
  assert.equal(await modelInfo({ kind: "openai", baseUrl: undefined }, "gpt-x"), null);
  assert.equal(await modelInfo({ kind: "anthropic", baseUrl: undefined }, "claude-x"), null);
  assert.equal(await modelInfo({ kind: "openai-compatible", baseUrl: "https://openrouter.ai/api/v1" }, "m"), null);
  assert.equal(await modelInfo(local, ""), null);
  assert.deepEqual(calls, [], "the user's key and model names never go to a host that is not local");
});

test("modelInfo: a server with no /api/show, an error or a blocked origin is null, never a thrown error", async () => {
  stub(() => json({}, 404));
  assert.equal(await modelInfo(local, "m"), null);
  stub(() => new TypeError("failed to fetch"));
  assert.equal(await modelInfo(local, "m"), null);
  stub(() => new Response("not json", { status: 200 }));
  assert.equal(await modelInfo(local, "m"), null);
});
