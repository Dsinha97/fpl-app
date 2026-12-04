import { test } from "node:test";
import assert from "node:assert/strict";
import { runAgent, type AgentEvent } from "../agent";
import type { chatTurn } from "../providers";
import type { ToolDef, ToolEnv } from "../tools";
import { ProviderError, type ChatMessage, type ChatTurn, type ProviderConfig, type ToolSpec } from "../types";

const cfg: ProviderConfig = { kind: "openai", apiKey: "k", model: "m" };
const env = {} as Omit<ToolEnv, "grounding">;
const userQ: ChatMessage[] = [{ role: "user", text: "What should I do?" }];

const say = (text: string): ChatTurn => ({ text, toolCalls: [] });
const call = (name: string, args: Record<string, unknown> = {}, id = `c_${name}`): ChatTurn => ({
  text: "",
  toolCalls: [{ id, name, args }],
});

/** A scripted model: returns the turns in order (the last one repeats) and records what it was sent. */
function scripted(turns: ChatTurn[]) {
  const seen: { tools: ToolSpec[]; messages: ChatMessage[] }[] = [];
  let i = 0;
  const chat: typeof chatTurn = async (_cfg, _system, messages, tools) => {
    seen.push({ tools, messages: [...messages] });
    return turns[Math.min(i++, turns.length - 1)];
  };
  return { chat, seen };
}

const tool = (name: string, run: ToolDef["run"]): ToolDef => ({ name, description: name, parameters: { type: "object" }, run });
const echo = tool("echo", async (args) => ({ said: args.x ?? null }));

test("a plain answer returns one assistant message", async () => {
  const { chat } = scripted([say("Hello.")]);
  const out = await runAgent({ cfg, history: userQ, env, chat, tools: [echo] });
  assert.deepEqual(out.map((m) => m.role), ["assistant"]);
});

test("a tool call is run and its result is sent back before the answer", async () => {
  const { chat, seen } = scripted([call("echo", { x: 7 }), say("Done.")]);
  const out = await runAgent({ cfg, history: userQ, env, chat, tools: [echo] });
  assert.deepEqual(out.map((m) => m.role), ["assistant", "tool", "assistant"]);
  const tm = out[1];
  assert.equal(tm.role === "tool" && tm.results[0].content, JSON.stringify({ said: 7 }));
  assert.equal(seen[1].messages.length, 3, "second model call sees the question, the call and the result");
});

test("an unknown tool becomes an error result and the loop carries on", async () => {
  const { chat } = scripted([call("nope"), say("I could not check that.")]);
  const out = await runAgent({ cfg, history: userQ, env, chat, tools: [echo] });
  const tm = out[1];
  assert.ok(tm.role === "tool" && tm.results[0].isError);
  assert.match(tm.role === "tool" ? tm.results[0].content : "", /unknown tool nope/);
  assert.equal(out[2].role, "assistant");
});

test("a tool that throws becomes an error result", async () => {
  const boom = tool("boom", async () => {
    throw new Error("engine fell over");
  });
  const { chat } = scripted([call("boom"), say("It failed.")]);
  const out = await runAgent({ cfg, history: userQ, env, chat, tools: [boom] });
  const tm = out[1];
  assert.ok(tm.role === "tool" && tm.results[0].isError);
  assert.match(tm.role === "tool" ? tm.results[0].content : "", /engine fell over/);
});

test("tool events fire in order with ok and timing", async () => {
  const events: AgentEvent[] = [];
  const { chat } = scripted([call("echo"), say("ok")]);
  await runAgent({ cfg, history: userQ, env, chat, tools: [echo], onEvent: (e) => events.push(e) });
  assert.deepEqual(events.map((e) => e.type), ["tool-start", "tool-end"]);
  const end = events[1];
  assert.ok(end.type === "tool-end" && end.ok && end.ms >= 0);
});

test("after six tool steps the loop asks once more with no tools offered", async () => {
  const { chat, seen } = scripted([call("echo", {}, "a"), call("echo", {}, "b"), call("echo", {}, "c"), call("echo", {}, "d"), call("echo", {}, "e"), call("echo", {}, "f"), say("Best I can do.")]);
  const out = await runAgent({ cfg, history: userQ, env, chat, tools: [echo] });
  assert.equal(seen.length, 7);
  assert.equal(seen[6].tools.length, 0, "the closing call offers no tools");
  assert.ok(seen.slice(0, 6).every((s) => s.tools.length === 1));
  const last = out[out.length - 1];
  assert.ok(last.role === "assistant" && last.text === "Best I can do.");
});

test("an empty answer with no tool call is an error, not a blank reply", async () => {
  const { chat } = scripted([say("")]);
  await assert.rejects(
    runAgent({ cfg, history: userQ, env, chat, tools: [echo] }),
    (e: unknown) => e instanceof ProviderError && e.kind === "server",
  );
});

test("an aborted signal stops before the next tool runs", async () => {
  const ctl = new AbortController();
  let ran = false;
  const slow = tool("slow", async () => {
    ran = true;
    return {};
  });
  const { chat } = scripted([call("slow")]);
  ctl.abort();
  await assert.rejects(
    runAgent({ cfg, history: userQ, env, chat, tools: [slow], signal: ctl.signal }),
    (e: unknown) => e instanceof ProviderError && e.kind === "aborted",
  );
  assert.equal(ran, false);
});

test("a very large tool result is cut and says how much was omitted", async () => {
  const big = tool("big", async () => ({ s: "x".repeat(20_000) }));
  const { chat } = scripted([call("big"), say("ok")]);
  const out = await runAgent({ cfg, history: userQ, env, chat, tools: [big] });
  const tm = out[1];
  const content = tm.role === "tool" ? tm.results[0].content : "";
  assert.match(content, /\[truncated: \d+ characters omitted\]$/);
  assert.ok(content.length < 14_100);
});

test("the grounding record is shared by tools within a turn and fresh for the next turn", async () => {
  const writer = tool("writer", async (_a, e) => {
    e.grounding.squadRead = true;
    return {};
  });
  let sawBefore: boolean | null = null;
  const reader = tool("reader", async (_a, e) => {
    sawBefore = e.grounding.squadRead;
    return {};
  });
  const turn1 = scripted([call("writer"), call("reader"), say("ok")]);
  await runAgent({ cfg, history: userQ, env, chat: turn1.chat, tools: [writer, reader] });
  assert.equal(sawBefore, true);

  sawBefore = null;
  const turn2 = scripted([call("reader"), say("ok")]);
  await runAgent({ cfg, history: userQ, env, chat: turn2.chat, tools: [writer, reader] });
  assert.equal(sawBefore, false, "nothing carries over from the earlier turn");
});

test("a final answer with a figure no tool returned raises a check event", async () => {
  const num = tool("num", async () => ({ gain: 1.5 }));
  const events: AgentEvent[] = [];
  const { chat } = scripted([call("num"), say("The gain is 9.7 points.")]);
  await runAgent({ cfg, history: userQ, env, chat, tools: [num], onEvent: (e) => events.push(e) });
  const check = events.find((e) => e.type === "check");
  assert.ok(check && check.type === "check");
  assert.equal(check.findings[0].kind, "ungrounded-number");
});

test("a grounded answer raises no check event", async () => {
  const num = tool("num", async () => ({ gain: 1.5 }));
  const events: AgentEvent[] = [];
  const { chat } = scripted([call("num"), say("The gain is 1.5 points.")]);
  await runAgent({ cfg, history: userQ, env, chat, tools: [num], onEvent: (e) => events.push(e) });
  assert.equal(events.some((e) => e.type === "check"), false);
});
