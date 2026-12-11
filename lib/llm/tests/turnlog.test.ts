import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { appendTurnLog, buildEntry, clearTurnLog, diagnostics, loadTurnLog } from "../turnlog";
import type { ChatMessage } from "../types";

// A minimal in-memory localStorage.
const store = new Map<string, string>();
let quota = Infinity;
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (v.length > quota) throw new Error("QuotaExceededError");
    store.set(k, v);
  },
  removeItem: (k: string) => void store.delete(k),
};
beforeEach(() => {
  store.clear();
  quota = Infinity;
});

const cfg = { kind: "openai-compatible" as const, model: "gemma4:e2b", lite: true };
const produced: ChatMessage[] = [
  { role: "assistant", text: "", toolCalls: [{ id: "1", name: "evaluate_chips", args: { a: 1 } }] },
  { role: "tool", results: [{ id: "1", name: "evaluate_chips", content: '{"windows":[]}' }] },
  { role: "assistant", text: "Play the Wildcard in GW19." },
];
const base = { cfg, question: "What chips?", outcome: "answered" as const, ms: 1234.6, produced, tools: [{ name: "evaluate_chips", ok: true, ms: 12 }], findings: [] };

test("buildEntry: the facts of one turn, with no key or address in it", () => {
  const e = buildEntry({ ...base, now: new Date("2026-12-10T10:00:00Z") });
  assert.equal(e.at, "2026-12-10T10:00:00.000Z");
  assert.deepEqual([e.mode, e.provider, e.model, e.outcome, e.ms, e.steps], ["lite", "openai-compatible", "gemma4:e2b", "answered", 1235, 2]);
  assert.deepEqual(e.calls, [{ name: "evaluate_chips", args: { a: 1 }, result: '{"windows":[]}' }]);
  assert.equal(e.answer, "Play the Wildcard in GW19.");
  assert.equal(e.truncated, false);
  const text = JSON.stringify(e);
  assert.ok(!/apiKey|baseUrl|localhost/.test(text));
});

test("buildEntry: tokens are kept when the provider reported them and absent when it did not", () => {
  assert.deepEqual(buildEntry({ ...base, tokens: { input: 1200, output: 80, cached: 1000 } }).tokens, { input: 1200, output: 80, cached: 1000 });
  assert.equal("tokens" in buildEntry(base), false, "no report is not zero");
  assert.ok(diagnostics(buildEntry({ ...base, tokens: { input: 5 } })).includes('"tokens"'));
});

test("buildEntry: a failed turn records the error, and a truncation finding sets the flag", () => {
  const e = buildEntry({ ...base, outcome: "failed", error: "boom", findings: [{ kind: "truncated", detail: "cut" }] });
  assert.equal(e.outcome, "failed");
  assert.equal(e.error, "boom");
  assert.equal(e.truncated, true);
});

test("buildEntry: a very large tool result is cut and says so", () => {
  const big: ChatMessage[] = [
    { role: "assistant", text: "", toolCalls: [{ id: "1", name: "get_squad", args: {} }] },
    { role: "tool", results: [{ id: "1", name: "get_squad", content: "x".repeat(20_000) }] },
  ];
  const e = buildEntry({ ...base, produced: big });
  assert.ok(e.calls[0].result.length < 6_200);
  assert.match(e.calls[0].result, /\[cut: 20000 characters in all\]$/);
});

test("diagnostics: facts, then a block shaped like a golden case", () => {
  const e = buildEntry({ ...base, findings: [{ kind: "chip-line-unnamed", detail: "x" }] });
  const text = diagnostics(e);
  const golden = JSON.parse(text.slice(text.indexOf('{\n  "name"')));
  assert.deepEqual(Object.keys(golden), ["name", "question", "tools", "results", "answer", "expect"]);
  assert.deepEqual(golden.tools, ["evaluate_chips"]);
  assert.deepEqual(golden.expect, ["chip-line-unnamed"]);
  assert.equal(golden.question, "What chips?");
});

test("the log keeps the newest 30, survives a full store, and clears", () => {
  for (let i = 0; i < 35; i++) appendTurnLog(buildEntry({ ...base, question: `q${i}` }));
  const all = loadTurnLog();
  assert.equal(all.length, 30);
  assert.equal(all[0].question, "q5");
  assert.equal(all.at(-1)?.question, "q34");

  quota = 3_000; // too small for thirty entries; the log falls back to fewer rather than throwing
  const kept = appendTurnLog(buildEntry({ ...base, question: "last" }));
  assert.equal(kept.at(-1)?.question, "last");

  clearTurnLog();
  assert.deepEqual(loadTurnLog(), []);
});

test("loadTurnLog: damaged storage is an empty log, not an error", () => {
  store.set("fpl-chat-turnlog-v1", "{not json");
  assert.deepEqual(loadTurnLog(), []);
  store.set("fpl-chat-turnlog-v1", '{"a":1}');
  assert.deepEqual(loadTurnLog(), []);
});
