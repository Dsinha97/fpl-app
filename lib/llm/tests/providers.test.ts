// Wire-format tests for the provider adapters. fetch is replaced, so nothing
// leaves the machine; each test checks what we send and how we read the reply.

import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { chatTurn, guessProvider, listModels, presetFor, resetProviderMemory, retryPolicy } from "../providers";
import { ProviderError, type ChatMessage, type ProviderConfig, type ToolSpec } from "../types";

// No test should really wait out a retry delay; the retry tests below record the waits instead.
retryPolicy.sleep = async () => {};

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

interface Sent {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
}

function stubFetch(reply: (sent: Sent) => Response | Error): Sent[] {
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const s: Sent = {
      url: String(url),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
    };
    sent.push(s);
    const r = reply(s);
    if (r instanceof Error) throw r;
    return r;
  }) as typeof fetch;
  return sent;
}

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
const status = (code: number, body: unknown = {}) => new Response(JSON.stringify(body), { status: code, headers: { "content-type": "application/json" } });

const TOOLS: ToolSpec[] = [
  {
    name: "t",
    description: "d",
    parameters: { type: "object", properties: { a: { type: "object", additionalProperties: false, properties: {} } }, additionalProperties: false },
  },
];

const THREAD: ChatMessage[] = [
  { role: "user", text: "hi" },
  { role: "assistant", text: "checking", toolCalls: [{ id: "c1", name: "t", args: { a: 1 } }] },
  { role: "tool", results: [{ id: "c1", name: "t", content: '{"v":2}', isError: true }] },
];

const anthropic: ProviderConfig = { kind: "anthropic", apiKey: "sk-ant-x", model: "claude-x" };
const openai: ProviderConfig = { kind: "openai", apiKey: "sk-x", model: "gpt-x" };
const gemini: ProviderConfig = { kind: "gemini", apiKey: "AIza-x", model: "gem-x" };
const local: ProviderConfig = { kind: "openai-compatible", apiKey: "", baseUrl: "http://localhost:11434/v1", model: "llama" };

// ---------------------------------------------------------------- Anthropic

test("anthropic: request carries the key header, tool schema and mapped thread", async () => {
  const sent = stubFetch(() => ok({ content: [{ type: "text", text: "ok" }] }));
  await chatTurn(anthropic, "SYS", THREAD, TOOLS);
  const s = sent[0];
  assert.equal(s.url, "https://api.anthropic.com/v1/messages");
  assert.equal(s.headers["x-api-key"], "sk-ant-x");
  assert.equal(s.headers["anthropic-dangerous-direct-browser-access"], "true");
  assert.equal((s.body?.system as { text: string }[])[0].text, "SYS");
  const tools = s.body?.tools as { name: string; input_schema: unknown }[];
  assert.deepEqual(tools[0].input_schema, TOOLS[0].parameters);
  const msgs = s.body?.messages as { role: string; content: unknown }[];
  assert.deepEqual(msgs[1].content, [
    { type: "text", text: "checking" },
    { type: "tool_use", id: "c1", name: "t", input: { a: 1 } },
  ]);
  assert.deepEqual(msgs[2], {
    role: "user",
    content: [{ type: "tool_result", tool_use_id: "c1", content: '{"v":2}', is_error: true }],
  });
});

test("anthropic: text blocks are joined and tool_use blocks become calls", async () => {
  stubFetch(() =>
    ok({
      content: [
        { type: "text", text: "one" },
        { type: "tool_use", id: "u1", name: "t", input: { x: 1 } },
        { type: "text", text: "two" },
      ],
    }),
  );
  const turn = await chatTurn(anthropic, "s", THREAD, TOOLS);
  assert.equal(turn.text, "one\ntwo");
  assert.deepEqual(turn.toolCalls, [{ id: "u1", name: "t", args: { x: 1 } }]);
});

// ------------------------------------------------------------------- OpenAI

test("openai: system first, tool results as tool-role messages, arguments stringified", async () => {
  const sent = stubFetch(() => ok({ choices: [{ message: { content: "ok" } }] }));
  await chatTurn(openai, "SYS", THREAD, TOOLS);
  const s = sent[0];
  assert.equal(s.url, "https://api.openai.com/v1/chat/completions");
  assert.equal(s.headers.Authorization, "Bearer sk-x");
  const msgs = s.body?.messages as Record<string, unknown>[];
  assert.deepEqual(msgs[0], { role: "system", content: "SYS" });
  assert.deepEqual(msgs[2].tool_calls, [{ id: "c1", type: "function", function: { name: "t", arguments: '{"a":1}' } }]);
  assert.deepEqual(msgs[3], { role: "tool", tool_call_id: "c1", content: '{"v":2}' });
});

// The exact message gpt-6-luna returned on 2026-12-10 when tools were sent without reasoning_effort.
const REASONING_400 = {
  error: { message: "Function tools with reasoning_effort are not supported for gpt-6-luna in /v1/chat/completions. To use function tools, use /v1/responses or set reasoning_effort to 'none'." },
};

test("openai: a model that refuses tools while reasoning is retried once with reasoning_effort none, then remembered", async () => {
  resetProviderMemory();
  const cfg: ProviderConfig = { ...openai, model: "gpt-6-luna" };
  let n = 0;
  const sent = stubFetch(() => (n++ === 0 ? status(400, REASONING_400) : ok({ choices: [{ message: { content: "ok" } }] })));
  const first = await chatTurn(cfg, "s", [{ role: "user", text: "q" }], TOOLS);
  assert.equal(first.text, "ok");
  assert.equal(sent.length, 2, "one refusal, one retry");
  assert.equal(sent[0].body?.reasoning_effort, undefined, "nothing is sent until the model asks for it");
  assert.equal(sent[1].body?.reasoning_effort, "none");

  await chatTurn(cfg, "s", [{ role: "user", text: "q2" }], TOOLS);
  assert.equal(sent.length, 3, "the next call goes straight through");
  assert.equal(sent[2].body?.reasoning_effort, "none");
  resetProviderMemory();
});

test("openai: the memory is per model, and a model that never complained never gets reasoning_effort", async () => {
  resetProviderMemory();
  const sent = stubFetch(() => ok({ choices: [{ message: { content: "ok" } }] }));
  await chatTurn({ ...openai, model: "gpt-4o" }, "s", [{ role: "user", text: "q" }], TOOLS);
  assert.equal(sent[0].body?.reasoning_effort, undefined);
});

test("openai: any other 400 is reported as it is, with no retry", async () => {
  resetProviderMemory();
  const sent = stubFetch(() => status(400, { error: { message: "Invalid schema for function 'x'." } }));
  await assert.rejects(chatTurn(openai, "s", [{ role: "user", text: "q" }], TOOLS), (e: unknown) => e instanceof ProviderError && e.status === 400);
  assert.equal(sent.length, 1);
});

test("openai: a reasoning 400 with no tools in the request is not retried", async () => {
  resetProviderMemory();
  const sent = stubFetch(() => status(400, REASONING_400));
  await assert.rejects(chatTurn(openai, "s", [{ role: "user", text: "q" }], []), (e: unknown) => e instanceof ProviderError);
  assert.equal(sent.length, 1);
});

test("openai: tool arguments arrive as a JSON string and are parsed; bad JSON becomes {}", async () => {
  stubFetch(() =>
    ok({
      choices: [
        {
          message: {
            content: null,
            tool_calls: [
              { id: "a", function: { name: "t", arguments: '{"n":3}' } },
              { id: "b", function: { name: "t", arguments: "{not json" } },
            ],
          },
        },
      ],
    }),
  );
  const turn = await chatTurn(openai, "s", [{ role: "user", text: "hi" }], TOOLS);
  assert.deepEqual(turn.toolCalls.map((c) => c.args), [{ n: 3 }, {}]);
  assert.equal(turn.toolCalls[0].argsError, undefined);
  assert.match(turn.toolCalls[1].argsError ?? "", /not valid JSON/);
  assert.equal(turn.text, "");
});

test("openai: empty arguments mean no arguments, not an error", async () => {
  stubFetch(() => ok({ choices: [{ message: { content: null, tool_calls: [{ id: "a", function: { name: "t", arguments: "" } }] } }] }));
  const turn = await chatTurn(openai, "s", [{ role: "user", text: "hi" }], TOOLS);
  assert.deepEqual(turn.toolCalls[0].args, {});
  assert.equal(turn.toolCalls[0].argsError, undefined);
});

// ------------------------------------------------------- finish reason, caching

test("finish reasons that mean 'ran out of output' set truncated on every provider", async () => {
  stubFetch(() => ok({ content: [{ type: "text", text: "cut" }], stop_reason: "max_tokens" }));
  assert.equal((await chatTurn(anthropic, "s", [{ role: "user", text: "q" }], [])).truncated, true);
  stubFetch(() => ok({ choices: [{ finish_reason: "length", message: { content: "cut" } }] }));
  assert.equal((await chatTurn(openai, "s", [{ role: "user", text: "q" }], [])).truncated, true);
  stubFetch(() => ok({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "cut" }] } }] }));
  assert.equal((await chatTurn(gemini, "s", [{ role: "user", text: "q" }], [])).truncated, true);
});

test("a normal finish is not truncated", async () => {
  stubFetch(() => ok({ content: [{ type: "text", text: "ok" }], stop_reason: "end_turn" }));
  assert.equal((await chatTurn(anthropic, "s", [{ role: "user", text: "q" }], [])).truncated, false);
  stubFetch(() => ok({ choices: [{ finish_reason: "stop", message: { content: "ok" } }] }));
  assert.equal((await chatTurn(openai, "s", [{ role: "user", text: "q" }], [])).truncated, false);
});

test("anthropic: the system prompt and the last tool are marked cacheable", async () => {
  const sent = stubFetch(() => ok({ content: [{ type: "text", text: "ok" }] }));
  const two: ToolSpec[] = [TOOLS[0], { ...TOOLS[0], name: "u" }];
  await chatTurn(anthropic, "SYS", [{ role: "user", text: "q" }], two);
  const body = sent[0].body as { system: { text: string; cache_control?: unknown }[]; tools: { name: string; cache_control?: unknown }[] };
  assert.equal(body.system[0].text, "SYS");
  assert.deepEqual(body.system[0].cache_control, { type: "ephemeral" });
  assert.equal(body.tools[0].cache_control, undefined);
  assert.deepEqual(body.tools[1].cache_control, { type: "ephemeral" });
});

test("anthropic: a call with no tools still sends cleanly", async () => {
  const sent = stubFetch(() => ok({ content: [{ type: "text", text: "ok" }] }));
  await chatTurn(anthropic, "SYS", [{ role: "user", text: "q" }], []);
  assert.deepEqual(sent[0].body?.tools, []);
});

// ------------------------------------------------------------ call options

test("options: a local server gets temperature, max_tokens and reasoning_effort none; empty tools are omitted", async () => {
  const sent = stubFetch(() => ok({ choices: [{ message: { content: "ok" } }] }));
  await chatTurn(local, "s", [{ role: "user", text: "q" }], [], undefined, { temperature: 0.2, maxTokens: 350, reasoning: "off" });
  const b = sent[0].body as Record<string, unknown>;
  assert.equal(b.temperature, 0.2);
  assert.equal(b.max_tokens, 350);
  assert.equal(b.reasoning_effort, "none");
  assert.equal("tools" in b, false);
});

test("options: the official OpenAI API never gets reasoning_effort none", async () => {
  const sent = stubFetch(() => ok({ choices: [{ message: { content: "ok" } }] }));
  await chatTurn(openai, "s", [{ role: "user", text: "q" }], [], undefined, { reasoning: "off", temperature: 0.2 });
  assert.equal("reasoning_effort" in (sent[0].body as object), false);
});

test("options: no options means no extra keys (full mode is unchanged)", async () => {
  const sent = stubFetch(() => ok({ choices: [{ message: { content: "ok" } }] }));
  await chatTurn(local, "s", [{ role: "user", text: "q" }], TOOLS);
  const b = sent[0].body as Record<string, unknown>;
  for (const k of ["temperature", "max_tokens", "reasoning_effort"]) assert.equal(k in b, false, k);
  assert.equal(Array.isArray(b.tools), true);
});

test("options: anthropic and gemini take temperature and a token limit", async () => {
  let sent = stubFetch(() => ok({ content: [{ type: "text", text: "ok" }] }));
  await chatTurn(anthropic, "s", [{ role: "user", text: "q" }], [], undefined, { temperature: 0.2, maxTokens: 350 });
  assert.equal(sent[0].body?.max_tokens, 350);
  assert.equal(sent[0].body?.temperature, 0.2);
  sent = stubFetch(() => ok({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }));
  await chatTurn(gemini, "s", [{ role: "user", text: "q" }], [], undefined, { temperature: 0.2, maxTokens: 350 });
  assert.deepEqual(sent[0].body?.generationConfig, { temperature: 0.2, maxOutputTokens: 350 });
  assert.equal("tools" in (sent[0].body as object), false);
});

// ------------------------------------------------------------------ retries

function fastRetries() {
  const saved = { ...retryPolicy };
  const waits: number[] = [];
  retryPolicy.sleep = async (ms: number) => {
    waits.push(ms);
  };
  return {
    waits,
    restore: () => Object.assign(retryPolicy, saved),
  };
}

test("retries: a 429 then success returns the answer after one wait", async () => {
  const r = fastRetries();
  try {
    let n = 0;
    const sent = stubFetch(() => (n++ === 0 ? status(429) : ok({ choices: [{ message: { content: "ok" } }] })));
    const turn = await chatTurn(openai, "s", [{ role: "user", text: "q" }], []);
    assert.equal(turn.text, "ok");
    assert.equal(sent.length, 2);
    assert.deepEqual(r.waits, [1000]);
  } finally {
    r.restore();
  }
});

test("retries: a 503 is retried twice with growing waits, then reported", async () => {
  const r = fastRetries();
  try {
    const sent = stubFetch(() => status(503));
    await assert.rejects(chatTurn(openai, "s", [{ role: "user", text: "q" }], []), (e: unknown) => e instanceof ProviderError && e.kind === "server" && e.status === 503);
    assert.equal(sent.length, 3);
    assert.deepEqual(r.waits, [1000, 2000]);
  } finally {
    r.restore();
  }
});

test("retries: Retry-After is honoured, up to the cap", async () => {
  const r = fastRetries();
  try {
    let n = 0;
    stubFetch(() =>
      n++ < 2 ? new Response("{}", { status: 429, headers: { "retry-after": n === 1 ? "3" : "60" } }) : ok({ choices: [{ message: { content: "ok" } }] }),
    );
    await chatTurn(openai, "s", [{ role: "user", text: "q" }], []);
    assert.deepEqual(r.waits, [3000, 8000]);
  } finally {
    r.restore();
  }
});

test("retries: auth, credit, bad request and network failures are not retried", async () => {
  const r = fastRetries();
  try {
    for (const reply of [() => status(401), () => status(402), () => status(400, { error: { message: "bad" } }), () => new TypeError("failed to fetch")]) {
      const sent = stubFetch(reply);
      await assert.rejects(chatTurn(openai, "s", [{ role: "user", text: "q" }], []));
      assert.equal(sent.length, 1);
    }
    assert.deepEqual(r.waits, []);
  } finally {
    r.restore();
  }
});

test("retries: a stop pressed during the wait ends the call as aborted", async () => {
  const r = fastRetries();
  try {
    const ctl = new AbortController();
    retryPolicy.sleep = async () => ctl.abort();
    stubFetch(() => status(429));
    await assert.rejects(
      chatTurn(openai, "s", [{ role: "user", text: "q" }], [], ctl.signal),
      (e: unknown) => e instanceof ProviderError && e.kind === "aborted",
    );
  } finally {
    r.restore();
  }
});

test("openai-compatible: no key means no Authorization header, and the base URL is used", async () => {
  const sent = stubFetch(() => ok({ choices: [{ message: { content: "ok" } }] }));
  await chatTurn(local, "s", [{ role: "user", text: "hi" }], []);
  assert.equal(sent[0].url, "http://localhost:11434/v1/chat/completions");
  assert.equal("Authorization" in sent[0].headers, false);
});

test("openai: a reply with no choices is a server error", async () => {
  stubFetch(() => ok({ choices: [] }));
  await assert.rejects(chatTurn(openai, "s", [{ role: "user", text: "hi" }], []), (e: unknown) => e instanceof ProviderError && e.kind === "server");
});

// ------------------------------------------------------------------- Gemini

test("gemini: additionalProperties is stripped at every depth, key goes in a header", async () => {
  const sent = stubFetch(() => ok({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }));
  await chatTurn(gemini, "SYS", [{ role: "user", text: "hi" }], TOOLS);
  const s = sent[0];
  assert.match(s.url, /models\/gem-x:generateContent$/);
  assert.equal(s.headers["x-goog-api-key"], "AIza-x");
  assert.equal(JSON.stringify(s.body).includes("additionalProperties"), false);
});

test("gemini: tool results become functionResponse parts with parsed content", async () => {
  const sent = stubFetch(() => ok({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }));
  await chatTurn(gemini, "s", THREAD, TOOLS);
  const contents = sent[0].body?.contents as { role: string; parts: unknown[] }[];
  assert.deepEqual(contents[2].parts, [{ functionResponse: { name: "t", response: { content: { v: 2 } } } }]);
});

test("gemini: a message with raw parts is replayed untouched (thought signatures)", async () => {
  const raw = [{ functionCall: { name: "t", args: {} }, thoughtSignature: "sig" }];
  const sent = stubFetch(() => ok({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }));
  const thread: ChatMessage[] = [{ role: "user", text: "hi" }, { role: "assistant", text: "", toolCalls: [{ id: "x", name: "t", args: {} }], raw }];
  await chatTurn(gemini, "s", thread, TOOLS);
  const contents = sent[0].body?.contents as { role: string; parts: unknown }[];
  assert.deepEqual(contents[1], { role: "model", parts: raw });
});

test("gemini: thought parts are dropped from the text, function calls get distinct ids, raw is kept", async () => {
  stubFetch(() =>
    ok({
      candidates: [
        {
          content: {
            parts: [
              { text: "private reasoning", thought: true },
              { text: "answer" },
              { functionCall: { name: "t", args: { a: 1 } } },
              { functionCall: { name: "t", args: { a: 2 } } },
            ],
          },
        },
      ],
    }),
  );
  const turn = await chatTurn(gemini, "s", [{ role: "user", text: "hi" }], TOOLS);
  assert.equal(turn.text, "answer");
  assert.equal(turn.toolCalls.length, 2);
  assert.notEqual(turn.toolCalls[0].id, turn.toolCalls[1].id);
  assert.equal((turn.raw as unknown[]).length, 4);
});

test("gemini: an empty candidate list is a server error", async () => {
  stubFetch(() => ok({ candidates: [] }));
  await assert.rejects(chatTurn(gemini, "s", [{ role: "user", text: "hi" }], []), (e: unknown) => e instanceof ProviderError && e.kind === "server");
});

// ------------------------------------------------------------------- errors

async function kindOf(cfg: ProviderConfig, reply: () => Response | Error): Promise<ProviderError> {
  stubFetch(reply);
  try {
    await chatTurn(cfg, "s", [{ role: "user", text: "hi" }], []);
  } catch (e) {
    assert.ok(e instanceof ProviderError, `expected ProviderError, got ${String(e)}`);
    return e;
  }
  throw new Error("expected a rejection");
}

test("errors: 401 is auth, 429 is rate, 402 and quota wording are credit, 500 is server", async () => {
  assert.equal((await kindOf(openai, () => status(401))).kind, "auth");
  assert.equal((await kindOf(openai, () => status(429))).kind, "rate");
  assert.equal((await kindOf(openai, () => status(402))).kind, "credit");
  assert.equal((await kindOf(openai, () => status(400, { error: { message: "You exceeded your current quota" } }))).kind, "credit");
  const e = await kindOf(openai, () => status(500, { error: { message: "boom" } }));
  assert.equal(e.kind, "server");
  assert.equal(e.status, 500);
  assert.match(e.message, /boom/);
});

test("errors: a network failure is network; a local one explains the origin block", async () => {
  assert.equal((await kindOf(openai, () => new TypeError("failed to fetch"))).kind, "network");
  assert.equal((await kindOf(local, () => new TypeError("failed to fetch"))).kind, "local-blocked");
  assert.equal((await kindOf(local, () => status(403))).kind, "local-blocked");
});

test("errors: an abort is reported as aborted", async () => {
  assert.equal((await kindOf(openai, () => new DOMException("x", "AbortError"))).kind, "aborted");
});

// ------------------------------------------------------------ models and keys

test("listModels: openai drops embedding, audio and image models", async () => {
  stubFetch(() => ok({ data: [{ id: "gpt-4o" }, { id: "text-embedding-3" }, { id: "whisper-1" }, { id: "gpt-image-1" }] }));
  assert.deepEqual(await listModels({ kind: "openai", apiKey: "k" }), ["gpt-4o"]);
});

test("guessProvider reads the key prefix, with OpenRouter ahead of OpenAI", () => {
  assert.equal(guessProvider("sk-ant-abc")?.kind, "anthropic");
  assert.equal(guessProvider("AIzaabc")?.kind, "gemini");
  assert.equal(guessProvider("sk-or-abc")?.baseUrl, "https://openrouter.ai/api/v1");
  assert.equal(guessProvider("sk-abc")?.kind, "openai");
  assert.equal(guessProvider("something"), null);
});

test("presetFor maps a saved config back to its row", () => {
  assert.equal(presetFor({ kind: "openai-compatible", baseUrl: "http://localhost:11434/v1/" }).id, "ollama");
  assert.equal(presetFor({ kind: "openai-compatible", baseUrl: "https://example.com/v1" }).id, "custom");
  assert.equal(presetFor({ kind: "gemini" }).id, "gemini");
});
