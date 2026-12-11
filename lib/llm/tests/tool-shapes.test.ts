import { test } from "node:test";
import assert from "node:assert/strict";
import { buildContext, buildTeam, fakeClient, newsRow, stubName, DOUBT_ID } from "./fixtures";
import { TOOLS, type ToolEnv } from "../tools";
import { newGrounding } from "../grounding";
import { captainSheet, chipsSheet, newsSheet, squadSheet, transfersSheet } from "../lite";

// What the real engines return, run on a small stub league (fixtures.ts). The point is the *shape*: grounding records
// (grounding.ts) and Lite's answer sheets (lite.ts) read these fields by name, so an engine that renames, drops or
// retypes one would otherwise degrade the chat quietly. Keys must match exactly: a new field fails too, so it is
// noticed and either used or consciously left out. Values are not pinned; that is the engines' own tests' job.

type Spec = string | Spec[] | { [k: string]: Spec };

function check(value: unknown, spec: Spec, path: string, errors: string[]): void {
  if (typeof spec === "string") {
    const t = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
    if (!spec.split("|").includes(t)) errors.push(`${path}: expected ${spec}, got ${t}`);
    return;
  }
  if (Array.isArray(spec)) {
    if (!Array.isArray(value)) return void errors.push(`${path}: expected an array`);
    value.forEach((v, i) => check(v, spec[0], `${path}[${i}]`, errors));
    return;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) return void errors.push(`${path}: expected an object`);
  const got = Object.keys(value as object).sort();
  const want = Object.keys(spec).sort();
  if (got.join() !== want.join()) errors.push(`${path}: keys are [${got}] but the contract is [${want}]`);
  for (const k of want) if (k in (value as object)) check((value as Record<string, unknown>)[k], spec[k], `${path}.${k}`, errors);
}

function assertShape(value: unknown, spec: Spec): void {
  const errors: string[] = [];
  check(value, spec, "result", errors);
  assert.deepEqual(errors, [], errors.join("\n"));
}

function env(over: Partial<ToolEnv> = {}): ToolEnv {
  const ctx = buildContext();
  return { ctx, team: buildTeam(ctx), playedChips: [], client: fakeClient(), grounding: newGrounding(), ...over };
}
const tool = (name: string) => {
  const t = TOOLS.find((x) => x.name === name);
  assert.ok(t, `tool ${name} is registered`);
  return t;
};
const run = (name: string, e: ToolEnv, args: Record<string, unknown> = {}) => tool(name).run(args, e);

const STEP: Spec = {
  gameweek: "number",
  chip: "string|null",
  moves: [{ out: "string", in: "string", out_id: "number", in_id: "number" }],
  free_transfers_before: "number",
  free_transfers_after: "number",
  terms: { xp: "number", chip_bonus: "number", hit_points: "number", risk_points: "number", assumed_value_of_waiting: "number" },
  net: "number",
  terms_cover: "string",
  headline: "string",
  explanation: ["string"],
};

test("the stub squad is legal and the stub league has what the shape tests rely on", () => {
  const e = env();
  assert.equal(e.team.players.length, e.ctx.rules.squadSize);
  assert.ok(e.team.captain && e.team.viceCaptain && e.team.captain !== e.team.viceCaptain);
  assert.ok((e.team.bank ?? -1) >= 0);
  assert.equal(e.ctx.rowById.get(DOUBT_ID)?.status, "d");
});

test("get_squad: the fields Lite's squad sheet and the model read", async () => {
  const out = await run("get_squad", env());
  assertShape(out, {
    draft: "string",
    next_gameweek: "number",
    players: [
      {
        id: "number",
        name: "string",
        position: "string",
        club: "string",
        price_m: "number",
        xp_next_5_gw: "number",
        availability_pct: "number",
        fpl_status: "string",
        news: "string|null",
        is_captain: "boolean",
        is_vice_captain: "boolean",
      },
    ],
    bank_m: "number",
    free_transfers: "number",
    active_chip: "string|null",
    chips_already_played: ["string"],
    note: "string",
  });
  const res = out as { players: unknown[] };
  assert.equal(res.players.length, 15);
});

test("pick_captain: the fields the captain sheet and grounding read", async () => {
  const e = env();
  const out = await run("pick_captain", e);
  const pick: Spec = {
    id: "number",
    name: "string",
    xp_this_gameweek: "number",
    fixture_difficulty: "number|null",
    confidence_pct: "number",
    reasons: ["string"],
    caveats: ["string"],
  };
  assertShape(out, {
    next_gameweek: "number",
    formation: "string",
    captain: pick,
    vice_captain: pick,
    current_captain: "string|null",
    current_vice_captain: "string|null",
    note: "string",
  });
  const held = new Set(e.team.players.map((p) => p.playerId));
  const res = out as { captain: { id: number }; vice_captain: { id: number } };
  assert.ok(held.has(res.captain.id) && held.has(res.vice_captain.id), "the picks are from the squad");
});

test("plan_transfers: the plan, its steps and the terms Lite and the Apply card read", async () => {
  const out = await run("plan_transfers", env());
  assertShape(out, {
    inputs: { horizon: "string", free_transfers: "number", decision_margin: "number", next_gameweek: "number", chip_plan_entries: "number" },
    recommended: { total: "number", opening_move: STEP, steps: [STEP] },
    runner_up_total: "number|null",
    margin_over_runner_up: "number|null",
    note: "string",
  });
});

test("plan_transfers: every step says its terms cover one gameweek only (the label the A2 run depended on)", async () => {
  const out = (await run("plan_transfers", env())) as { recommended: { steps: { gameweek: number; terms_cover: string }[] } };
  for (const s of out.recommended.steps) assert.match(s.terms_cover, new RegExp(`^GW${s.gameweek} only`));
});

test("plan_transfers: the opening move's ids are in the squad (out) and outside it (in)", async () => {
  const e = env();
  const out = (await run("plan_transfers", e)) as { recommended: { opening_move: { moves: { out_id: number; in_id: number }[] } } };
  const held = new Set(e.team.players.map((p) => p.playerId));
  for (const m of out.recommended.opening_move.moves) {
    assert.ok(held.has(m.out_id), `out ${m.out_id} is held`);
    assert.ok(!held.has(m.in_id), `in ${m.in_id} is not held`);
  }
});

test("evaluate_chips: windows, best gameweeks and the schedules the chips sheet and grounding read", async () => {
  const out = (await run("evaluate_chips", env())) as { best_gameweeks: Record<string, unknown> };
  const best = (terms: Spec): Spec => [{ gameweek: "number", gain: "number", terms, formula: "string" }];
  assertShape(out, {
    next_gameweek: "number",
    windows: [{ chip: "string", label: "string", from: "number", to: "number", blocked: "string|null" }],
    best_gameweeks: {
      "Bench Boost": best({ benchXp: "number", benchExpectedContribution: "number" }),
      "Triple Captain": best({ withCurrentArmband: "number", withBestArmband: "number" }),
      "Free Hit": best({ rebuiltXp: "number", currentSquadXp: "number" }),
      Wildcard: best({ rebuiltXp: "number", currentSquadXp: "number" }),
    },
    schedules: [
      {
        half: "string",
        one_off_chips: { entries: [{ chip: "string", gameweek: "number", gain: "number" }], total: "number", margin_over_next_best: "number|null" },
        wildcard: { gameweek: "number", cumulative_gain: "number" },
        already_played: ["string"],
      },
    ],
    note: "string",
    summary: "string",
    caveat: "string",
  });
  assert.deepEqual(Object.keys(out.best_gameweeks).sort(), ["Bench Boost", "Free Hit", "Triple Captain", "Wildcard"]);
});

test("get_news: the items Lite's news sheet reads, linked by confident player matches only", async () => {
  const client = fakeClient({
    news: [
      newsRow(),
      newsRow({ id: 2, url: "https://example.test/weak", title: "Weak link", codes: [] }),
    ],
  });
  // The default is the squad; the doubt is not in it, so ask for them by name.
  const out = (await run("get_news", env({ client }), { players: [stubName(DOUBT_ID)] })) as { items: { players: string[] }[] };
  assertShape(out, {
    period_days: "number",
    names_not_found: ["string"],
    items: [
      {
        title: "string",
        source: "string",
        published_at: "string",
        published_date_is_estimated: "boolean",
        url: "string",
        excerpt: "string|null",
        players: ["string"],
      },
    ],
    note: "string",
  });
  assert.equal(out.items.length, 1, "an item with no confident player link is left out");
  assert.equal(out.items[0].players.length, 1);
});

test("get_news: asking about nobody the league has returns an empty list with a note, not an error", async () => {
  assertShape(await run("get_news", env(), { players: ["nobody by this name"] }), { items: [], note: "string" });
});

test("search_news: states its period, the default 14 days and at most 30", async () => {
  const days = async (args: Record<string, unknown>) => ((await run("search_news", env({ client: fakeClient() }), { query: "x", ...args })) as { period_days: number }).period_days;
  assert.equal(await days({}), 14);
  assert.equal(await days({ days: 5 }), 5);
  assert.equal(await days({ days: 90 }), 30);
});

test("search_news: the shape of a hit from the edge function", async () => {
  const client = fakeClient({
    search: {
      ok: true,
      items: [{ title: "t", excerpt: null, url: "https://example.test/x", source: "BBC", published_at: "2026-12-01T00:00:00Z", published_estimated: false, similarity: 0.8, player_codes: [1000 + DOUBT_ID] }],
    },
  });
  assertShape(await run("search_news", env({ client }), { query: "rotation" }), {
    period_days: "number",
    items: [
      {
        title: "string",
        source: "string",
        published_at: "string",
        published_date_is_estimated: "boolean",
        url: "string",
        excerpt: "string|null",
        similarity: "number",
        players: ["string"],
      },
    ],
    note: "string",
  });
});

// ------------------------------------------------- the consumers, on real output

test("Lite sheets build from real engine output without a gap in the text", async () => {
  const e = env({ client: fakeClient({ news: [newsRow()] }) });
  const news = (await run("get_news", e, { players: [stubName(DOUBT_ID)] })) as Parameters<typeof newsSheet>[0];
  // The sheets take loosely typed results; real tool output has to satisfy them.
  const sheets = {
    squad: squadSheet((await run("get_squad", e)) as Parameters<typeof squadSheet>[0]),
    captain: captainSheet((await run("pick_captain", e)) as Parameters<typeof captainSheet>[0], null),
    transfers: transfersSheet((await run("plan_transfers", e)) as Parameters<typeof transfersSheet>[0], null),
    chips: chipsSheet((await run("evaluate_chips", e)) as Parameters<typeof chipsSheet>[0]),
    news: newsSheet(news),
  };
  for (const [name, s] of Object.entries(sheets)) {
    assert.ok(s.lead.length > 20, `${name} has a lead`);
    for (const bad of ["undefined", "NaN", "null", "[object"]) {
      assert.ok(!s.lead.includes(bad) && !s.extra.join("\n").includes(bad), `${name} sheet contains "${bad}":\n${s.lead}`);
    }
  }
  assert.match(sheets.transfers.lead, /GW15 alone: /, "the transfers lead carries the one-gameweek label");
  assert.match(sheets.captain.lead, /captain/i);
});

test("the tools record what they returned, so propose_action can be checked against it", async () => {
  const e = env();
  await run("get_squad", e);
  await run("pick_captain", e);
  await run("plan_transfers", e);
  await run("evaluate_chips", e);
  const g = e.grounding;
  assert.ok(g.captain, "captain recorded");
  assert.equal(g.chipsEvaluated, true, "chips recorded");
  assert.ok(g.transfers && g.transfers.pairs.size > 0, "transfer pairs recorded");
  assert.ok(g.chips.size > 0, "chip keys recorded");
});
