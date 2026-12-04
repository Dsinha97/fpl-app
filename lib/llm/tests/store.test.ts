import { test } from "node:test";
import assert from "node:assert/strict";
import { trimHistory } from "../store";
import type { ChatMessage } from "../types";

const u = (n: number): ChatMessage => ({ role: "user", text: `q${n}` });
const a = (n: number): ChatMessage => ({ role: "assistant", text: `a${n}` });
const t = (id: string): ChatMessage => ({ role: "tool", results: [{ id, name: "x", content: "{}" }] });

test("a short thread is returned as is", () => {
  const h = [u(1), a(1)];
  assert.deepEqual(trimHistory(h), h);
});

test("a long thread is cut from the front to 60 and starts on a user message", () => {
  const h: ChatMessage[] = [];
  for (let i = 0; i < 40; i++) h.push(u(i), a(i), t(`c${i}`));
  const out = trimHistory(h);
  assert.ok(out.length <= 60);
  assert.equal(out[0].role, "user");
});

test("a cut that would leave an orphan tool result drops it", () => {
  const h: ChatMessage[] = [u(0), ...Array.from({ length: 59 }, (_, i) => (i % 2 ? a(i) : t(`c${i}`)))];
  h.push(u(99), a(99));
  const out = trimHistory(h);
  assert.equal(out[0].role, "user");
  assert.equal(out[0].role === "user" && out[0].text, "q99");
});
