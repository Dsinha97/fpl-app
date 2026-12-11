import { test } from "node:test";
import assert from "node:assert/strict";
import { runAgent, type AgentEvent } from "../agent";
import { PartialTurnError, salvage, stoppedNote } from "../partial";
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

test("a very large tool result is cut but stays valid JSON that says it was cut", async () => {
  const big = tool("big", async () => ({ s: "x".repeat(20_000) }));
  const { chat } = scripted([call("big"), say("ok")]);
  const out = await runAgent({ cfg, history: userQ, env, chat, tools: [big] });
  const tm = out[1];
  const content = tm.role === "tool" ? tm.results[0].content : "";
  const parsed = JSON.parse(content) as { truncated: boolean; original_characters: number; partial: string };
  assert.equal(parsed.truncated, true);
  assert.ok(parsed.original_characters > 20_000);
  assert.ok(parsed.partial.length < 14_000);
});

test("arguments that were not valid JSON are refused, not run on defaults", async () => {
  let ran = false;
  const t = tool("t", async () => {
    ran = true;
    return {};
  });
  const bad: ChatTurn = { text: "", toolCalls: [{ id: "x", name: "t", args: {}, argsError: "The arguments were not valid JSON." }] };
  const { chat } = scripted([bad, say("ok")]);
  const out = await runAgent({ cfg, history: userQ, env, chat, tools: [t] });
  assert.equal(ran, false);
  const tm = out[1];
  assert.ok(tm.role === "tool" && tm.results[0].isError);
  assert.match(tm.role === "tool" ? tm.results[0].content : "", /not valid JSON/);
});

test("arguments that break the tool's schema come back as an error the model can fix", async () => {
  let ran = false;
  const strict: ToolDef = {
    name: "strict",
    description: "d",
    parameters: { type: "object", properties: { days: { type: "integer" } }, required: ["days"], additionalProperties: false },
    run: async () => {
      ran = true;
      return {};
    },
  };
  const { chat } = scripted([call("strict", { days: "soon", extra: 1 }), say("ok")]);
  const out = await runAgent({ cfg, history: userQ, env, chat, tools: [strict] });
  assert.equal(ran, false);
  const content = out[1].role === "tool" ? out[1].results[0].content : "";
  assert.match(content, /days must be an integer/);
  assert.match(content, /extra is not a parameter/);
});

test("a tool call cut off by the output limit is not run", async () => {
  let ran = false;
  const t = tool("t", async () => {
    ran = true;
    return {};
  });
  const cut: ChatTurn = { text: "", toolCalls: [{ id: "x", name: "t", args: {} }], truncated: true };
  const { chat } = scripted([cut]);
  await assert.rejects(
    runAgent({ cfg, history: userQ, env, chat, tools: [t] }),
    (e: unknown) => e instanceof ProviderError && /ran out of output space/.test(e.message),
  );
  assert.equal(ran, false);
});

test("an answer cut off by the output limit is kept and flagged", async () => {
  const events: AgentEvent[] = [];
  const cut: ChatTurn = { text: "The plan is", toolCalls: [], truncated: true };
  const { chat } = scripted([cut]);
  const out = await runAgent({ cfg, history: userQ, env, chat, tools: [echo], onEvent: (e) => events.push(e) });
  assert.equal(out.length, 1);
  const check = events.find((e) => e.type === "check");
  assert.ok(check && check.type === "check" && check.findings.some((f) => f.kind === "truncated"));
});

test("an empty closing answer after the step cap is an error", async () => {
  const { chat } = scripted([call("echo", {}, "a"), call("echo", {}, "b"), call("echo", {}, "c"), call("echo", {}, "d"), call("echo", {}, "e"), call("echo", {}, "f"), say("")]);
  await assert.rejects(
    runAgent({ cfg, history: userQ, env, chat, tools: [echo] }),
    (e: unknown) => e instanceof PartialTurnError && e.original instanceof ProviderError && e.original.kind === "server",
    "the error is the same, now carrying the six steps of tool work",
  );
});

test("earlier turns reach the model without their raw tool output; the current turn keeps it", async () => {
  const big = JSON.stringify({ players: "p".repeat(1000) });
  const old: ChatMessage[] = [
    { role: "user", text: "first question" },
    { role: "assistant", text: "", toolCalls: [{ id: "o1", name: "get_squad", args: {} }] },
    { role: "tool", results: [{ id: "o1", name: "get_squad", content: big }] },
    { role: "assistant", text: "first answer" },
    { role: "user", text: "second question" },
  ];
  const { chat, seen } = scripted([call("echo", { x: 1 }), say("done")]);
  await runAgent({ cfg, history: old, env, chat, tools: [echo] });
  const oldTool = seen[0].messages[2];
  assert.ok(oldTool.role === "tool" && /dropped to save space/.test(oldTool.results[0].content));
  assert.ok(oldTool.role === "tool" && !oldTool.results[0].content.includes("pppp"));
  // The result produced this turn is sent back whole on the next step.
  const fresh = seen[1].messages[seen[1].messages.length - 1];
  assert.ok(fresh.role === "tool" && fresh.results[0].content === JSON.stringify({ said: 1 }));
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

// ------------------------------------------------------------ keeping partial work

test("a failure after tool work keeps the finished tool rows and says no answer followed", async () => {
  const { chat } = scripted([call("echo", { x: 1 }), say("")]);
  const err = await runAgent({ cfg, history: userQ, env, chat, tools: [echo] }).catch((e: unknown) => e);
  assert.ok(err instanceof PartialTurnError);
  assert.ok(err.original instanceof ProviderError);
  const kept = err.salvaged;
  assert.deepEqual(kept.map((m) => m.role), ["assistant", "tool", "assistant"]);
  const last = kept[2];
  assert.ok(last.role === "assistant" && /No answer followed: The model returned an empty answer/.test(last.text));
  assert.ok(kept[1].role === "tool" && kept[1].results[0].content.includes('"said":1'));
});

test("a failure before any tool ran throws the plain error: there is nothing to keep", async () => {
  const { chat } = scripted([say("")]);
  const err = await runAgent({ cfg, history: userQ, env, chat, tools: [echo] }).catch((e: unknown) => e);
  assert.ok(err instanceof ProviderError && !(err instanceof PartialTurnError));
});

test("a Stop part-way through a step answers the calls that did not run, so the exchange stays whole", async () => {
  const ctl = new AbortController();
  const stopper = tool("stopper", async () => {
    ctl.abort();
    return { done: true };
  });
  const { chat } = scripted([{ text: "", toolCalls: [call("stopper", {}, "a").toolCalls[0], call("echo", {}, "b").toolCalls[0]] }]);
  const err = await runAgent({ cfg, history: userQ, env, chat, tools: [stopper, echo], signal: ctl.signal }).catch((e: unknown) => e);
  assert.ok(err instanceof PartialTurnError);
  assert.ok(err.original instanceof ProviderError && err.original.kind === "aborted");
  const toolMsg = err.salvaged[1];
  assert.ok(toolMsg.role === "tool");
  assert.deepEqual(toolMsg.results.map((r) => [r.id, r.isError ?? false]), [["a", false], ["b", true]]);
  assert.match(toolMsg.results[1].content, /Stopped before this ran/);
  const last = err.salvaged[2];
  assert.ok(last.role === "assistant" && /^Stopped before an answer/.test(last.text));
});

test("salvage: cuts back to the last tool message, drops a dangling call, and null when no tool finished", () => {
  const a = (id: string): ChatMessage => ({ role: "assistant", text: "", toolCalls: [{ id, name: "echo", args: {} }] });
  const t = (id: string): ChatMessage => ({ role: "tool", results: [{ id, name: "echo", content: "{}" }] });
  assert.equal(salvage([], new Error("x")), null);
  assert.equal(salvage([a("1")], new Error("x")), null, "a call with no result is not kept");
  const kept = salvage([a("1"), t("1"), a("2")], new Error("boom."));
  assert.deepEqual(kept?.map((m) => m.role), ["assistant", "tool", "assistant"]);
  assert.match(stoppedNote(new Error("boom.")), /^No answer followed: boom\./);
});

// ------------------------------------------------------------ streaming and usage events

test("full mode streams: text pieces reach onEvent, and the model is asked to stream", async () => {
  let asked: unknown;
  const chat: typeof chatTurn = async (_c, _s, _m, _t, _sig, opts) => {
    asked = opts?.onText;
    opts?.onText?.("Hel");
    opts?.onText?.("lo.");
    return { text: "Hello.", toolCalls: [] };
  };
  const events: AgentEvent[] = [];
  await runAgent({ cfg, history: userQ, env, chat, tools: [echo], onEvent: (e) => events.push(e) });
  assert.equal(typeof asked, "function");
  assert.deepEqual(events.filter((e) => e.type === "text").map((e) => (e as { delta: string }).delta), ["Hel", "lo."]);
});

test("without an event listener nothing is streamed", async () => {
  let opts: unknown = "unset";
  const chat: typeof chatTurn = async (_c, _s, _m, _t, _sig, o) => {
    opts = o;
    return { text: "Hello.", toolCalls: [] };
  };
  await runAgent({ cfg, history: userQ, env, chat, tools: [echo] });
  assert.equal(opts, undefined);
});

test("usage is summed across the model calls of a turn and reported as a running total", async () => {
  const turns: ChatTurn[] = [
    { ...call("echo", { x: 1 }), usage: { input: 100, output: 10 } },
    { ...say("Done."), usage: { input: 150, output: 20, cached: 90 } },
  ];
  const { chat } = scripted(turns);
  const totals: unknown[] = [];
  await runAgent({ cfg, history: userQ, env, chat, tools: [echo], onEvent: (e) => e.type === "usage" && totals.push(e.usage) });
  assert.deepEqual(totals, [{ input: 100, output: 10 }, { input: 250, output: 30, cached: 90 }]);
});

test("a provider that reports no usage sends no usage event", async () => {
  const { chat } = scripted([say("Hello.")]);
  const events: AgentEvent[] = [];
  await runAgent({ cfg, history: userQ, env, chat, tools: [echo], onEvent: (e) => events.push(e) });
  assert.equal(events.some((e) => e.type === "usage"), false);
});
