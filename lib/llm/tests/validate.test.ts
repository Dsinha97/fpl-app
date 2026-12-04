import { test } from "node:test";
import assert from "node:assert/strict";
import { validateArgs } from "../validate";
import { TOOLS } from "../tools";

const schema = {
  type: "object",
  properties: {
    kind: { type: "string", enum: ["a", "b"] },
    days: { type: "integer" },
    ratio: { type: "number" },
    flag: { type: "boolean" },
    names: { type: "array", items: { type: "string" } },
    moves: {
      type: "array",
      items: { type: "object", properties: { out: { description: "id or name" }, in: { description: "id or name" } }, required: ["out", "in"] },
    },
    free: { description: "no type, accepts anything" },
  },
  required: ["kind"],
  additionalProperties: false,
};

test("a valid call has no problems", () => {
  assert.deepEqual(validateArgs(schema, { kind: "a", days: 7, names: ["x"], moves: [{ out: 1, in: "Palmer" }], free: { any: 1 } }), []);
});

test("missing required, wrong type, bad enum and unknown keys are each reported", () => {
  const p = validateArgs(schema, { days: 1.5, flag: "yes", extra: 1 });
  assert.ok(p.includes("kind is required"));
  assert.ok(p.includes("days must be an integer"));
  assert.ok(p.includes("flag must be a boolean"));
  assert.ok(p.includes("extra is not a parameter of this tool"));
  assert.ok(validateArgs(schema, { kind: "c" }).some((m) => /kind must be one of "a", "b"/.test(m)));
});

test("numeric strings are accepted for integer and number, since the tools read them with Number()", () => {
  assert.deepEqual(validateArgs(schema, { kind: "a", days: "7", ratio: "0.5" }), []);
  assert.ok(validateArgs(schema, { kind: "a", days: "soon" }).length > 0);
});

test("nested items are checked with their path", () => {
  const p = validateArgs(schema, { kind: "a", names: ["ok", 3], moves: [{ out: 1 }] });
  assert.ok(p.includes("names[1] must be a string"));
  assert.ok(p.includes("moves[0].in is required"));
});

test("null counts as not supplied", () => {
  assert.deepEqual(validateArgs(schema, { kind: "a", days: null }), []);
  assert.ok(validateArgs(schema, { kind: null }).includes("kind is required"));
});

test("every real tool accepts the arguments its description promises", () => {
  const by = (n: string) => TOOLS.find((t) => t.name === n)!.parameters;
  assert.deepEqual(validateArgs(by("get_squad"), {}), []);
  assert.deepEqual(validateArgs(by("plan_transfers"), { horizon: "season", free_transfers: 2, decision_margin: 0.5 }), []);
  assert.deepEqual(validateArgs(by("plan_transfers"), { horizon: 5 }), []);
  assert.deepEqual(validateArgs(by("evaluate_chips"), {}), []);
  assert.deepEqual(validateArgs(by("get_news"), { players: ["Saka"], days: 3, limit: 5 }), []);
  assert.deepEqual(validateArgs(by("search_news"), { query: "who might be rotated" }), []);
  assert.deepEqual(validateArgs(by("propose_action"), { kind: "transfers", moves: [{ out: 1, in: 2 }] }), []);
  assert.deepEqual(validateArgs(by("propose_action"), { kind: "chip", chip: "bboost", gameweek: 24 }), []);
});

test("real tools reject the mistakes a model makes", () => {
  const by = (n: string) => TOOLS.find((t) => t.name === n)!.parameters;
  assert.ok(validateArgs(by("search_news"), {}).includes("query is required"));
  assert.ok(validateArgs(by("propose_action"), { kind: "swap" }).length > 0);
  assert.ok(validateArgs(by("propose_action"), { kind: "chip", chip: "superhit" }).length > 0);
  assert.ok(validateArgs(by("get_squad"), { player: "Saka" }).length > 0);
});
