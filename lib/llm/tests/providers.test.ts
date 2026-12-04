// Wire-format tests for the provider adapters. fetch is replaced, so nothing
// leaves the machine; each test checks what we send and how we read the reply.

import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { chatTurn, guessProvider, listModels, presetFor } from "../providers";
import { ProviderError, type ChatMessage, type ProviderConfig, type ToolSpec } from "../types";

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
  assert.equal(s.body?.system, "SYS");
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
  assert.equal(turn.text, "");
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
