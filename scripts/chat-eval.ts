// Live eval for the AI chat: sends a fixed set of questions to a model you choose, in full mode and Lite mode, and
// prints what the answer checks found for each. Use it to judge a prompt or guard change on real models rather than on
// a few spot checks.
//
//   npx tsx scripts/chat-eval.ts --provider ollama --model gemma4:e2b --mode lite
//   npx tsx scripts/chat-eval.ts --provider openai --model <model> --mode lite,full --show
//   npx tsx scripts/chat-eval.ts --provider ollama --model gemma4:e2b --wide --save out.json
//
// --wide adds questions that probe the checks (a hit, a bench, an explanation). --save writes every case as JSON:
// question, tools, results, answer and findings, the shape of a golden case, for reviewing the checks on real output.
//
// Providers: anthropic, openai, gemini, openrouter, ollama, or --base-url <url> for any OpenAI-compatible server.
// Key: read from the environment variable EVAL_API_KEY (or the one named by --key-env), never from an argument, a file
// or the app's storage. Ollama needs none. The script prints which variable it read, never its value.
//
// It runs against the stub league in lib/llm/tests/fixtures.ts, not the live database: the answers are about made-up
// players, but the engines, tools, prompts, guards and checks are the real ones. Real-data runs belong in the app.
// Findings are heuristics (see lib/llm/checks.ts); read the answers with --show before trusting a count.

import { writeFileSync } from "node:fs";
import { runAgent } from "../lib/llm/agent";
import { runLite } from "../lib/llm/lite";
import { PartialTurnError } from "../lib/llm/partial";
import { chatTurn, PRESETS } from "../lib/llm/providers";
import type { Finding } from "../lib/llm/checks";
import type { ChatMessage, ProviderConfig } from "../lib/llm/types";
import { buildContext, buildTeam, fakeClient, stubName } from "../lib/llm/tests/fixtures";

const QUESTIONS = [
  "What changes should I make to my team to improve it?",
  "What chips should I play and when?",
  "Who should I captain this week?",
  "Any news on my players?",
  "Give me an overview of my squad.",
];

/** Questions that lean on the checks: a hit and its terms, a net figure, a chip per gameweek, a follow-up, an explanation. */
const WIDE_QUESTIONS = [
  "Is my captain a good choice this week?",
  "Should I use a chip this week?",
  "Which of my players are injured or doubtful?",
  "I have one free transfer. Is it worth taking a hit for a better forward?",
  "How strong is my bench?",
  "When is the best gameweek for my Bench Boost, and for my Triple Captain?",
  "Explain how you decided that.",
];

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

function configFromArgs(): ProviderConfig {
  const model = arg("model");
  if (!model) throw new Error("--model is required");
  const baseUrl = arg("base-url");
  const id = arg("provider") ?? (baseUrl ? "custom" : "");
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`--provider must be one of ${PRESETS.map((p) => p.id).join(", ")}, or pass --base-url`);
  const keyEnv = arg("key-env") ?? "EVAL_API_KEY";
  const apiKey = process.env[keyEnv] ?? "";
  if (preset.needsKey && !apiKey) throw new Error(`${preset.label} needs a key: set the environment variable ${keyEnv} first.`);
  console.log(preset.needsKey ? `Key read from ${keyEnv}.` : "No key needed.");
  return { kind: preset.kind, apiKey, baseUrl: baseUrl ?? preset.baseUrl, model };
}

interface Row {
  mode: "full" | "lite";
  question: string;
  outcome: "answered" | "failed";
  ms: number;
  tools: string[];
  results: string[];
  findings: Finding[];
  answer: string;
  /** Lite mode: what the model wrote for the plain-words part, before the guards decided whether to keep it. */
  narration?: string;
  error?: string;
}

async function ask(cfg: ProviderConfig, question: string): Promise<Row> {
  const ctx = buildContext();
  const team = buildTeam(ctx);
  const tools: string[] = [];
  let findings: Finding[] = [];
  const history: ChatMessage[] = [{ role: "user", text: question }];
  let narration: string | undefined;
  const spy: typeof chatTurn = async (...a) => {
    const t = await chatTurn(...a);
    narration = t.text;
    return t;
  };
  const started = performance.now();
  const base = { mode: cfg.lite ? ("lite" as const) : ("full" as const), question };
  try {
    const produced = await (cfg.lite ? runLite : runAgent)({
      cfg,
      history,
      chat: spy,
      env: { ctx, team, playedChips: [], client: fakeClient() },
      onEvent: (e) => {
        if (e.type === "tool-start") tools.push(e.call.name);
        if (e.type === "check") findings = e.findings;
      },
    });
    const last = produced[produced.length - 1];
    const results = produced.flatMap((m) => (m.role === "tool" ? m.results.map((r) => r.content) : []));
    return { ...base, outcome: "answered", ms: performance.now() - started, tools, results, findings, narration, answer: last?.role === "assistant" ? last.text : "" };
  } catch (err) {
    const e = err instanceof PartialTurnError ? err.original : err;
    return { ...base, outcome: "failed", ms: performance.now() - started, tools, results: [], findings, answer: "", error: e instanceof Error ? e.message : String(e) };
  }
}

async function main() {
  const cfg = configFromArgs();
  const modes = (arg("mode") ?? "lite,full").split(",").map((m) => m.trim());
  for (const m of modes) if (m !== "lite" && m !== "full") throw new Error(`--mode takes lite, full or both, not "${m}"`);
  const show = flag("show");
  const ctx = buildContext();
  const squadName = stubName([...buildTeam(ctx).players][0].playerId);
  const questions = [...QUESTIONS, `Should I sell ${squadName}?`, ...(flag("wide") ? WIDE_QUESTIONS : [])];

  console.log(`\nModel ${cfg.model} on ${cfg.baseUrl ?? cfg.kind}. Stub league, ${questions.length} questions, modes: ${modes.join(", ")}.\n`);

  const rows: Row[] = [];
  for (const mode of modes) {
    for (const q of questions) {
      const row = await ask({ ...cfg, lite: mode === "lite" }, q);
      rows.push(row);
      const kinds = row.findings.map((f) => f.kind).join(", ") || "none";
      console.log(`[${mode}] ${row.outcome === "answered" ? "ok    " : "FAILED"} ${(row.ms / 1000).toFixed(1).padStart(5)}s  tools: ${row.tools.length}  findings: ${kinds}  | ${q}`);
      if (row.error) console.log(`        error: ${row.error}`);
      if (show && row.answer) console.log(`${row.answer.split("\n").map((l) => `        ${l}`).join("\n")}\n`);
    }
  }

  const out = arg("save");
  if (out) {
    const cases = rows.map((r) => ({ model: cfg.model, mode: r.mode, question: r.question, tools: r.tools, results: r.results, answer: r.answer, findings: r.findings, narration: r.narration, error: r.error }));
    writeFileSync(out, JSON.stringify(cases, null, 2));
    console.log(`\nSaved ${cases.length} cases to ${out}`);
  }

  console.log("\nSummary");
  for (const mode of modes) {
    const mine = rows.filter((r) => r.mode === mode);
    const failed = mine.filter((r) => r.outcome === "failed").length;
    const flagged = mine.filter((r) => r.findings.length > 0).length;
    const byKind = new Map<string, number>();
    for (const r of mine) for (const f of r.findings) byKind.set(f.kind, (byKind.get(f.kind) ?? 0) + 1);
    const kinds = [...byKind].map(([k, n]) => `${k} x${n}`).join(", ") || "none";
    const secs = mine.reduce((a, r) => a + r.ms, 0) / 1000;
    console.log(`  ${mode.padEnd(4)} ${mine.length} asked, ${failed} failed, ${flagged} with findings (${kinds}), ${secs.toFixed(0)}s in all`);
  }
  if (rows.every((r) => r.outcome === "failed")) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
