// A short record of each turn: what ran, how long it took, what the checks said. Kept in this browser's
// localStorage only, under the same rule as the API key: nothing here is sent anywhere by the app. The user can copy
// one entry as text, which is shaped like a case in tests/golden.test.ts so a bad answer can be pasted in as one.
// The key and the base URL are never recorded.

import type { Finding } from "./checks";
import type { ChatMessage, ProviderConfig, Usage } from "./types";

const LOG_KEY = "fpl-chat-turnlog-v1";
const LOG_CAP = 30;
/** One tool result in an entry. Larger ones are cut and say so, which also keeps thirty entries well inside localStorage. */
const RESULT_CAP = 6_000;

export interface TurnLogEntry {
  at: string;
  mode: "full" | "lite";
  provider: ProviderConfig["kind"];
  model: string;
  question: string;
  outcome: "answered" | "failed" | "stopped";
  error?: string;
  /** Wall-clock milliseconds for the whole turn. */
  ms: number;
  /** Model calls made: one per assistant message the turn produced. */
  steps: number;
  tools: { name: string; ok: boolean; ms: number }[];
  findings: { kind: string; detail: string }[];
  /** Tokens the provider reported for the turn, summed over its calls. Absent when it reported none (not zero). */
  tokens?: Usage;
  /** The model stopped at its output limit (a "truncated" finding). */
  truncated: boolean;
  /** The finished answer, or the note saying no answer followed. */
  answer: string;
  /** Tool arguments and results (each result cut at RESULT_CAP), for turning the turn into a test case. */
  calls: { name: string; args: Record<string, unknown>; result: string }[];
}

const cut = (s: string) => (s.length > RESULT_CAP ? `${s.slice(0, RESULT_CAP)}... [cut: ${s.length} characters in all]` : s);

export function buildEntry(input: {
  cfg: Pick<ProviderConfig, "kind" | "model" | "lite">;
  question: string;
  outcome: TurnLogEntry["outcome"];
  error?: string;
  ms: number;
  /** What the turn produced, including any work kept after a failure. */
  produced: ChatMessage[];
  /** Per-call timing and success, from the tool events. */
  tools: { name: string; ok: boolean; ms: number }[];
  findings: Finding[];
  tokens?: Usage;
  now?: Date;
}): TurnLogEntry {
  const results = new Map<string, string>();
  for (const m of input.produced) if (m.role === "tool") for (const r of m.results) results.set(r.id, r.content);
  const calls = input.produced.flatMap((m) =>
    m.role === "assistant" ? (m.toolCalls ?? []).map((c) => ({ name: c.name, args: c.args, result: cut(results.get(c.id) ?? "") })) : [],
  );
  const last = input.produced[input.produced.length - 1];
  return {
    at: (input.now ?? new Date()).toISOString(),
    mode: input.cfg.lite ? "lite" : "full",
    provider: input.cfg.kind,
    model: input.cfg.model,
    question: input.question,
    outcome: input.outcome,
    ...(input.error ? { error: input.error } : {}),
    ms: Math.round(input.ms),
    steps: input.produced.filter((m) => m.role === "assistant").length,
    tools: input.tools,
    findings: input.findings.map((f) => ({ kind: f.kind, detail: f.detail })),
    ...(input.tokens ? { tokens: input.tokens } : {}),
    truncated: input.findings.some((f) => f.kind === "truncated"),
    answer: last?.role === "assistant" ? last.text : "",
    calls,
  };
}

/** Text to paste: the entry's facts, then a golden-case-shaped block (question, tools, results, answer). */
export function diagnostics(e: TurnLogEntry): string {
  const facts = {
    at: e.at,
    mode: e.mode,
    provider: e.provider,
    model: e.model,
    outcome: e.outcome,
    ...(e.error ? { error: e.error } : {}),
    ms: e.ms,
    steps: e.steps,
    ...(e.tokens ? { tokens: e.tokens } : {}),
    truncated: e.truncated,
    tools: e.tools,
    findings: e.findings,
  };
  const golden = {
    name: "",
    question: e.question,
    tools: e.calls.map((c) => c.name),
    results: e.calls.filter((c) => c.result).map((c) => c.result),
    answer: e.answer,
    expect: e.findings.map((f) => f.kind),
  };
  return `${JSON.stringify(facts, null, 2)}\n\nGolden case (fill in a name, then check that "expect" is what should be raised):\n${JSON.stringify(golden, null, 2)}`;
}

export function loadTurnLog(): TurnLogEntry[] {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    const v = raw ? (JSON.parse(raw) as TurnLogEntry[]) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Appends one entry and keeps the newest LOG_CAP. Returns the stored list. A full or blocked store just skips saving. */
export function appendTurnLog(entry: TurnLogEntry): TurnLogEntry[] {
  const next = [...loadTurnLog(), entry].slice(-LOG_CAP);
  for (const keep of [next, next.slice(-5), next.slice(-1)]) {
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(keep));
      return keep;
    } catch {
      /* storage full or blocked: retry with fewer entries */
    }
  }
  return next;
}

export function clearTurnLog(): void {
  try {
    localStorage.removeItem(LOG_KEY);
  } catch {
    /* nothing to clear */
  }
}
