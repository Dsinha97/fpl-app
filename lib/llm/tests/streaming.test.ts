// Streaming and usage. fetch is replaced with a stream built from fixed chunks, split mid-line on purpose so the
// reader's buffering is exercised. Event shapes follow each provider's documented stream.

import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { chatTurn, retryPolicy } from "../providers";
import { readSse } from "../sse";
import { addUsage, ProviderError, type ProviderConfig, type ToolSpec } from "../types";

retryPolicy.sleep = async () => {};
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** An SSE response whose bytes arrive in the given pieces. */
function sse(pieces: string[], status = 200): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of pieces) c.enqueue(enc.encode(p));
      c.close();
    },
  });
  return new Response(stream, { status, headers: { "content-type": "text/event-stream" } });
}
/** Splits text into pieces of n characters, so events straddle chunk boundaries. */
const chunked = (text: string, n: number) => Array.from({ length: Math.ceil(text.length / n) }, (_, i) => text.slice(i * n, (i + 1) * n));
const ev = (data: unknown, event?: string) => `${event ? `event: ${event}\n` : ""}data: ${JSON.stringify(data)}\n\n`;

function stub(reply: (body: Record<string, unknown>, url: string) => Response) {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    sent.push({ url: String(url), body });
    return reply(body, String(url));
  }) as typeof fetch;
  return sent;
}

const TOOLS: ToolSpec[] = [{ name: "t", description: "d", parameters: { type: "object" } }];
const anthropic: ProviderConfig = { kind: "anthropic", apiKey: "k", model: "m" };
const openai: ProviderConfig = { kind: "openai", apiKey: "k", model: "m" };
const gemini: ProviderConfig = { kind: "gemini", apiKey: "k", model: "m" };
const local: ProviderConfig = { kind: "openai-compatible", apiKey: "", baseUrl: "http://localhost:11434/v1", model: "m" };
const ask = [{ role: "user" as const, text: "hi" }];

// ------------------------------------------------------------------- the reader

test("readSse: events split across chunks, CRLF endings, comments and [DONE]", async () => {
  const text = ": keep-alive\r\n\r\nevent: a\r\ndata: one\r\n\r\ndata: two\ndata: lines\n\ndata: [DONE]\n\ndata: after\n\n";
  const got: { event: string; data: string }[] = [];
  await readSse(sse(chunked(text, 3)), (e) => got.push(e));
  assert.deepEqual(got, [
    { event: "a", data: "one" },
    { event: "", data: "two\nlines" },
  ]);
});

test("readSse: a final event with no blank line after it is still delivered", async () => {
  const got: string[] = [];
  await readSse(sse(["data: last"]), (e) => got.push(e.data));
  assert.deepEqual(got, ["last"]);
});

test("readSse: an aborted request is 'aborted'; any other read failure is a network error", async () => {
  const failing = (err: unknown) =>
    new Response(new ReadableStream({ pull: (c) => c.error(err) }), { headers: { "content-type": "text/event-stream" } });
  await assert.rejects(readSse(failing(new DOMException("x", "AbortError")), () => {}), (e: unknown) => e instanceof ProviderError && e.kind === "aborted");
  await assert.rejects(readSse(failing(new TypeError("reset")), () => {}), (e: unknown) => e instanceof ProviderError && e.kind === "network");
});

// ------------------------------------------------------------------- Anthropic

const ANTHROPIC_STREAM =
  ev({ type: "message_start", message: { usage: { input_tokens: 10, cache_read_input_tokens: 90, output_tokens: 1 } } }, "message_start") +
  ev({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, "content_block_start") +
  ev({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Let me " } }, "content_block_delta") +
  ev({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "check." } }, "content_block_delta") +
  ev({ type: "content_block_stop", index: 0 }, "content_block_stop") +
  ev({ type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "tu1", name: "t", input: {} } }, "content_block_start") +
  ev({ type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"a":' } }, "content_block_delta") +
  ev({ type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: "1}" } }, "content_block_delta") +
  ev({ type: "content_block_stop", index: 1 }, "content_block_stop") +
  ev({ type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 42 } }, "message_delta") +
  ev({ type: "message_stop" }, "message_stop");

test("anthropic stream: text arrives in pieces, tool arguments are assembled, usage is read", async () => {
  const sent = stub(() => sse(chunked(ANTHROPIC_STREAM, 37)));
  const deltas: string[] = [];
  const turn = await chatTurn(anthropic, "sys", ask, TOOLS, undefined, { onText: (d) => deltas.push(d) });
  assert.equal(sent[0].body.stream, true);
  assert.deepEqual(deltas, ["Let me ", "check."]);
  assert.equal(turn.text, "Let me check.");
  assert.deepEqual(turn.toolCalls, [{ id: "tu1", name: "t", args: { a: 1 } }]);
  assert.equal(turn.truncated, false);
  assert.deepEqual(turn.usage, { input: 100, output: 42, cached: 90 }, "input is the whole prompt: fresh plus cached");
});

test("anthropic stream: max_tokens sets truncated; an error event is a server error", async () => {
  stub(() => sse([ev({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }), ev({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "cut" } }), ev({ type: "message_delta", delta: { stop_reason: "max_tokens" }, usage: { output_tokens: 3 } })]));
  assert.equal((await chatTurn(anthropic, "s", ask, [], undefined, { onText: () => {} })).truncated, true);
  stub(() => sse([ev({ type: "error", error: { message: "overloaded" } })]));
  await assert.rejects(chatTurn(anthropic, "s", ask, [], undefined, { onText: () => {} }), /overloaded/);
});

test("without onText nothing is streamed and the request has no stream key", async () => {
  const sent = stub(() => new Response(JSON.stringify({ content: [{ type: "text", text: "hi" }], usage: { input_tokens: 5, output_tokens: 2 } }), { status: 200 }));
  const turn = await chatTurn(anthropic, "s", ask, [], undefined);
  assert.equal("stream" in sent[0].body, false);
  assert.deepEqual(turn.usage, { input: 5, output: 2 });
});

// ------------------------------------------------------------------- OpenAI and compatible

const chunk = (delta: unknown, finish: string | null = null) => ev({ choices: [{ delta, finish_reason: finish }] });
const OPENAI_STREAM =
  chunk({ role: "assistant", content: "" }) +
  chunk({ content: "Checking " }) +
  chunk({ content: "now." }) +
  chunk({ tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: "t", arguments: "" } }] }) +
  chunk({ tool_calls: [{ index: 0, function: { arguments: '{"a"' } }] }) +
  chunk({ tool_calls: [{ index: 0, function: { arguments: ":2}" } }] }) +
  chunk({ tool_calls: [{ index: 1, id: "call_2", function: { name: "u", arguments: "{}" } }] }) +
  chunk({}, "tool_calls") +
  ev({ choices: [], usage: { prompt_tokens: 120, completion_tokens: 30, prompt_tokens_details: { cached_tokens: 100 } } }) +
  "data: [DONE]\n\n";

test("openai stream: content pieces, fragmented tool calls by index, usage from the last chunk", async () => {
  const sent = stub(() => sse(chunked(OPENAI_STREAM, 29)));
  const deltas: string[] = [];
  const turn = await chatTurn(openai, "sys", ask, TOOLS, undefined, { onText: (d) => deltas.push(d) });
  assert.equal(sent[0].body.stream, true);
  assert.deepEqual(sent[0].body.stream_options, { include_usage: true });
  assert.deepEqual(deltas, ["Checking ", "now."]);
  assert.equal(turn.text, "Checking now.");
  assert.deepEqual(turn.toolCalls, [
    { id: "call_1", name: "t", args: { a: 2 } },
    { id: "call_2", name: "u", args: {} },
  ]);
  assert.deepEqual(turn.usage, { input: 120, output: 30, cached: 100 });
});

test("openai stream: finish_reason length is truncated; bad tool JSON is flagged, not run", async () => {
  stub(() => sse([chunk({ content: "partial" }), chunk({}, "length")]));
  assert.equal((await chatTurn(local, "s", ask, [], undefined, { onText: () => {} })).truncated, true);
  stub(() => sse([chunk({ tool_calls: [{ index: 0, id: "c", function: { name: "t", arguments: '{"a":' } }] }), chunk({}, "tool_calls")]));
  const turn = await chatTurn(local, "s", ask, TOOLS, undefined, { onText: () => {} });
  assert.equal(turn.toolCalls[0].argsError, "The arguments were not valid JSON.");
});

test("openai stream: the reasoning retry still works when streaming", async () => {
  let n = 0;
  const sent = stub(() => {
    n++;
    return n === 1
      ? new Response(JSON.stringify({ error: { message: "Function tools with reasoning_effort are not supported for this model" } }), { status: 400 })
      : sse([chunk({ content: "ok" }), chunk({}, "stop")]);
  });
  const turn = await chatTurn({ ...openai, model: "reasoner" }, "s", ask, TOOLS, undefined, { onText: () => {} });
  assert.equal(turn.text, "ok");
  assert.equal(sent[1].body.reasoning_effort, "none");
});

test("a streamed request that fails to open is retried like any other", async () => {
  let n = 0;
  stub(() => (++n === 1 ? new Response("{}", { status: 503 }) : sse([chunk({ content: "ok" }), chunk({}, "stop")])));
  assert.equal((await chatTurn(local, "s", ask, [], undefined, { onText: () => {} })).text, "ok");
  assert.equal(n, 2);
});

test("openai: usage is read from a plain reply too, and left out when the server sends none", async () => {
  stub(() => new Response(JSON.stringify({ choices: [{ message: { content: "hi" }, finish_reason: "stop" }], usage: { prompt_tokens: 7, completion_tokens: 3 } }), { status: 200 }));
  assert.deepEqual((await chatTurn(openai, "s", ask, [])).usage, { input: 7, output: 3 });
  stub(() => new Response(JSON.stringify({ choices: [{ message: { content: "hi" }, finish_reason: "stop" }] }), { status: 200 }));
  assert.equal((await chatTurn(openai, "s", ask, [])).usage, undefined);
});

// ------------------------------------------------------------------- Gemini

const gchunk = (parts: unknown[], extra: Record<string, unknown> = {}) => ev({ candidates: [{ content: { parts }, ...(extra.finishReason ? { finishReason: extra.finishReason } : {}) }], ...(extra.usageMetadata ? { usageMetadata: extra.usageMetadata } : {}) });

test("gemini stream: uses the streaming endpoint, merges text, keeps parts in order for replay, reads usage", async () => {
  const sent = stub(() =>
    sse(
      chunked(
        gchunk([{ text: "thinking", thought: true }]) +
          gchunk([{ text: "Hello " }]) +
          gchunk([{ text: "there." }]) +
          gchunk([{ functionCall: { name: "t", args: { a: 1 } }, thoughtSignature: "sig" }], { finishReason: "STOP", usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 9, cachedContentTokenCount: 40 } }),
        41,
      ),
    ),
  );
  const deltas: string[] = [];
  const turn = await chatTurn(gemini, "s", ask, TOOLS, undefined, { onText: (d) => deltas.push(d) });
  assert.match(sent[0].url, /:streamGenerateContent\?alt=sse$/);
  assert.deepEqual(deltas, ["Hello ", "there."], "thought text is never shown");
  assert.equal(turn.text, "Hello there.");
  assert.equal(turn.toolCalls[0].name, "t");
  assert.deepEqual(turn.toolCalls[0].args, { a: 1 });
  assert.deepEqual(turn.raw, [{ text: "thinking", thought: true }, { text: "Hello there." }, { functionCall: { name: "t", args: { a: 1 } }, thoughtSignature: "sig" }]);
  assert.deepEqual(turn.usage, { input: 50, output: 9, cached: 40 });
});

test("gemini stream: MAX_TOKENS is truncated; an empty stream is a server error", async () => {
  stub(() => sse([gchunk([{ text: "cut" }], { finishReason: "MAX_TOKENS" })]));
  assert.equal((await chatTurn(gemini, "s", ask, [], undefined, { onText: () => {} })).truncated, true);
  stub(() => sse([]));
  await assert.rejects(chatTurn(gemini, "s", ask, [], undefined, { onText: () => {} }), /no answer/);
});

// ------------------------------------------------------------------- usage totals

test("addUsage: sums what was reported, and a field nobody reported stays absent", () => {
  assert.equal(addUsage(undefined, undefined), undefined);
  assert.deepEqual(addUsage({ input: 10, output: 2 }, undefined), { input: 10, output: 2 });
  assert.deepEqual(addUsage({ input: 10, output: 2 }, { input: 5, cached: 4 }), { input: 15, output: 2, cached: 4 });
});
