// Golden transcripts for the answer checks. Each case is a fixed question,
// the tool results the model saw, and an answer; the test pins which findings
// the checks raise. When the system prompt gains a rule that code can check,
// add a case here first. Results are shaped like the real tool output.

import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAnswer, numbersIn, type FindingKind } from "../checks";

const PLAN = JSON.stringify({
  inputs: { horizon: "next 5 gameweeks", free_transfers: 1, next_gameweek: 14 },
  recommended: {
    total: 9.7,
    opening_move: {
      gameweek: 14,
      moves: [{ out: "Saka", in: "Palmer", out_id: 11, in_id: 22 }],
      terms: { xp: 8.46, chip_bonus: 0, hit_points: 4, risk_points: 0.2 },
      net: 4.26,
      headline: "+8.5 xP - 4 hit - 0.2 risk = +4.3",
    },
  },
  margin_over_runner_up: 0.31,
  note: "The xP model has not met its accuracy gate (DSI-186). Treat these numbers as estimates, not forecasts.",
});

const CHIPS = JSON.stringify({
  next_gameweek: 14,
  windows: [{ chip: "Bench Boost", from: 14, to: 38 }],
  best_gameweeks: { "Bench Boost": [{ gameweek: 24, gain: 6.2 }], "Triple Captain": [{ gameweek: 30, gain: 4.9 }] },
});

interface Case {
  name: string;
  tools: string[];
  results: string[];
  answer: string;
  question?: string;
  expect: FindingKind[];
}

const CASES: Case[] = [
  {
    name: "transfer answer that quotes the headline terms is clean",
    tools: ["get_squad", "plan_transfers"],
    results: [PLAN],
    answer: "Swap Saka for Palmer in GW14: +8.5 xP - 4 hit - 0.2 risk = +4.3 over the next 5 gameweeks. The margin is 0.31, so trust it only a little.",
    expect: [],
  },
  {
    name: "model-made sum is an ungrounded number",
    tools: ["plan_transfers"],
    results: [PLAN],
    answer: "Palmer adds 8.5 xP and the whole plan comes to 12.3 points.",
    expect: ["ungrounded-number"],
  },
  {
    name: "a bare net figure with no terms is flagged",
    tools: ["plan_transfers"],
    results: [PLAN],
    answer: "The net gain is +4.3 points.",
    expect: ["bare-net"],
  },
  {
    name: "rounding to the precision written is accepted",
    tools: ["plan_transfers"],
    results: [PLAN],
    answer: "The raw xP gain is 8.46, or about 8.5.",
    expect: [],
  },
  {
    name: "a rounding that does not match is flagged",
    tools: ["plan_transfers"],
    results: [PLAN],
    answer: "The xP gain is about 8.6.",
    expect: ["ungrounded-number"],
  },
  {
    name: "gameweek labels, dates and years are not figures",
    tools: ["plan_transfers"],
    results: [PLAN],
    answer: "Planned for GW14 and GW15-GW19, dated 2026-12-04, season 2026/27.",
    expect: [],
  },
  {
    name: "chip answer that names the chip on every line is clean",
    tools: ["evaluate_chips"],
    results: [CHIPS],
    answer: "- Bench Boost: GW24, gain 6.2\n- Triple Captain: GW30, gain 4.9",
    expect: [],
  },
  {
    name: "chip answer with a bare gameweek line is flagged",
    tools: ["evaluate_chips"],
    results: [CHIPS],
    answer: "Best options:\n- GW24, gain 6.2\n- Triple Captain: GW30, gain 4.9",
    expect: ["chip-line-unnamed"],
  },
  {
    name: "chip table rows with the chip in a column are clean",
    tools: ["evaluate_chips"],
    results: [CHIPS],
    answer: "| Chip | Gameweek | Gain |\n|---|---|---|\n| Bench Boost | GW24 | 6.2 |",
    expect: [],
  },
  {
    name: "figures with no tool call are flagged",
    tools: [],
    results: [],
    answer: "Palmer should score about 6.4 xP over the next five gameweeks.",
    expect: ["no-tools"],
  },
  {
    name: "a plain reply with no figures and no tools is fine",
    tools: [],
    results: [],
    answer: "I can look at your squad, transfers, chips and news. What would you like to know?",
    expect: [],
  },
  {
    name: "a number the user typed may be repeated",
    tools: ["plan_transfers"],
    results: [PLAN],
    question: "I have 12.5 in the bank, what now?",
    answer: "With 12.5 in the bank the planner recommends Saka to Palmer: +8.5 xP - 4 hit - 0.2 risk = +4.3.",
    expect: [],
  },
  {
    name: "an empty answer raises nothing here (agent.ts handles it)",
    tools: [],
    results: [],
    answer: "",
    expect: [],
  },
];

for (const c of CASES) {
  test(`golden: ${c.name}`, () => {
    const kinds = checkAnswer({
      answer: c.answer,
      toolsCalled: c.tools,
      toolResults: c.results,
      context: c.question ? [c.question] : [],
    })
      .map((f) => f.kind)
      .sort();
    assert.deepEqual(kinds, [...c.expect].sort());
  });
}

test("numbersIn drops gameweek labels, ranges and dates but keeps figures", () => {
  assert.deepEqual(
    numbersIn("GW14 to GW19, gameweek 20, 2026-12-04T10:00:00Z: +8.5 xP, 12 pts").map((n) => n.raw),
    ["8.5", "12"],
  );
});
