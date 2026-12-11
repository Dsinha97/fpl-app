// Golden transcripts for the answer checks. Each case is a fixed question,
// the tool results the model saw, and an answer; the test pins which findings
// the checks raise. When the system prompt gains a rule that code can check,
// add a case here first. Results are shaped like the real tool output.

import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAnswer, numbersIn, type CheckInput, type FindingKind } from "../checks";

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

/** A get_squad result with `n` players. */
const squadOf = (n: number) =>
  JSON.stringify({
    draft: "DS United",
    next_gameweek: 15,
    players: Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i}`, position: "MID", xp_next_5_gw: 20.5 + i / 10, is_captain: i === 0, is_vice_captain: i === 1 })),
    bank_m: 13.7,
    free_transfers: 1,
    note: n < 15 ? `Only ${n} of 15 players are picked.` : "Complete squad.",
  });

interface Case {
  name: string;
  tools: string[];
  results: string[];
  answer: string;
  question?: string;
  squadSize?: number;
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
  // ---- From real model transcripts, 2026-12-10 (qwen3.5-2b and gemma4:e2b, full mode, stub league).
  {
    name: "real: says the squad is incomplete when get_squad returned all 15",
    tools: ["get_squad"],
    results: [squadOf(15)],
    squadSize: 15,
    answer: "Your current squad is incomplete, which prevents me from analyzing your team. I cannot provide specific recommendations without knowing your full roster.",
    expect: ["contradicts-squad"],
  },
  {
    name: "real: says the squad is empty when get_squad returned all 15",
    tools: ["get_squad"],
    results: [squadOf(15)],
    squadSize: 15,
    answer: "The squad is completely empty - no players have been drafted yet. This means I cannot make any transfer recommendations.",
    expect: ["contradicts-squad"],
  },
  {
    name: "real: miscounts the squad (only 13 players listed)",
    tools: ["get_squad"],
    results: [squadOf(15)],
    squadSize: 15,
    answer: "Your squad is incomplete (only 13 players listed), so I cannot properly assess whether the captain is a good choice.",
    // 13 is "grounded" here by a player id in the result: the figure check cannot see this one, the squad check can.
    expect: ["contradicts-squad"],
  },
  {
    name: "real: states a squad count of 9, a small number the figure check never sees",
    tools: ["get_squad"],
    results: [squadOf(15)],
    squadSize: 15,
    answer: "Your squad has 9 players and the captain is P0.",
    expect: ["contradicts-squad"],
  },
  {
    name: "a short draft that really is incomplete is not contradicted",
    tools: ["get_squad"],
    results: [squadOf(11)],
    squadSize: 15,
    answer: "Your draft is incomplete: it has only 11 players, so I cannot plan transfers yet.",
    expect: [],
  },
  {
    name: "a correct squad count and an unrelated player count are not flagged",
    tools: ["get_squad"],
    results: [squadOf(15)],
    squadSize: 15,
    answer: "Your squad has 15 players. Only 2 players are doubtful.",
    expect: [],
  },
  {
    name: "no squad size known means the squad claim is not judged",
    tools: ["get_squad"],
    results: [squadOf(15)],
    answer: "Your squad is incomplete.",
    expect: [],
  },
  {
    name: "real: a net gain given as xP alone is still bare (no hit or risk beside it)",
    tools: ["plan_transfers"],
    results: [PLAN],
    answer: "The plan suggests a Wildcard in GW14, which gives you a net gain of +4.3 xP.",
    expect: ["bare-net"],
  },
  {
    name: "a net figure beside its hit and risk terms is clean",
    tools: ["plan_transfers"],
    results: [PLAN],
    answer: "Net: +8.5 xP - 4 hit - 0.2 risk = +4.3.",
    expect: [],
  },
  {
    name: "real: invented table of figures after a get_squad-only turn is flagged",
    tools: ["get_squad"],
    results: [squadOf(15)],
    squadSize: 15,
    answer: "| Headline | xP | hit |\n|---|---|---|\n| Roll the transfer | +1.5 | 0 |\n| Take a hit | +2.1 | 1 |\n| total | +3.6 | 1 |",
    expect: ["ungrounded-number"],
  },
  {
    name: "real: the news period is quoted from the result, so it is grounded",
    tools: ["search_news"],
    results: [JSON.stringify({ period_days: 14, items: [], note: "Ranked by meaning." })],
    answer: "Nothing relevant came up in the news archive for the last 14 days.",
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
      squadSize: c.squadSize,
    } satisfies CheckInput)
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
