import { test } from "node:test";
import assert from "node:assert/strict";
import { checkProposal, newGrounding, recordCaptain, recordChips, recordPlan, recordSquad } from "../grounding";
import type { ActionSpec } from "../actions";

const transfer = (outId: number, inId: number): ActionSpec => ({ kind: "transfers", moves: [{ outId, inId }] });
const planWith = (moves: { outId: number; inId: number }[], chip: "wildcard" | null = null) => ({
  openingMoves: moves,
  openingChip: chip,
  steps: [{ event: 14, chip }],
});

test("a proposal before any engine or squad call is refused", () => {
  const g = newGrounding();
  assert.match(checkProposal(transfer(1, 2), g) ?? "", /Nothing has been checked/);
});

test("transfers: the planner's own opening move passes", () => {
  const g = newGrounding();
  recordPlan(g, planWith([{ outId: 1, inId: 2 }]));
  assert.equal(checkProposal(transfer(1, 2), g), null);
});

test("transfers: a move the planner did not recommend is refused, naming the ids", () => {
  const g = newGrounding();
  recordPlan(g, planWith([{ outId: 1, inId: 2 }]));
  const msg = checkProposal(transfer(1, 3), g);
  assert.match(msg ?? "", /out_id 1 -> in_id 3/);
});

test("transfers: refused when only get_squad ran (plan_transfers has not)", () => {
  const g = newGrounding();
  recordSquad(g);
  assert.match(checkProposal(transfer(1, 2), g) ?? "", /Run plan_transfers first/);
});

test("transfers: an empty opening step (roll / no move) refuses any transfer", () => {
  const g = newGrounding();
  recordPlan(g, planWith([]));
  assert.match(checkProposal(transfer(1, 2), g) ?? "", /no transfer/);
});

test("transfers: a planner that returned nothing also refuses", () => {
  const g = newGrounding();
  recordPlan(g, null);
  assert.match(checkProposal(transfer(1, 2), g) ?? "", /no transfer/);
});

test("transfers: an opening step that uses a chip says to propose the chip instead", () => {
  const g = newGrounding();
  recordPlan(g, planWith([{ outId: 1, inId: 2 }], "wildcard"));
  assert.match(checkProposal(transfer(1, 2), g) ?? "", /Propose that chip/);
  assert.equal(checkProposal({ kind: "chip", chip: "wildcard", event: 14 }, g), null);
});

test("a later plan_transfers call replaces the earlier opening move", () => {
  const g = newGrounding();
  recordPlan(g, planWith([{ outId: 1, inId: 2 }]));
  recordPlan(g, planWith([{ outId: 5, inId: 6 }]));
  assert.notEqual(checkProposal(transfer(1, 2), g), null);
  assert.equal(checkProposal(transfer(5, 6), g), null);
});

test("chip: only a chip and gameweek the chip engine returned passes", () => {
  const g = newGrounding();
  recordChips(g, [{ chip: "bboost", event: 24 }]);
  assert.equal(checkProposal({ kind: "chip", chip: "bboost", event: 24 }, g), null);
  assert.match(checkProposal({ kind: "chip", chip: "bboost", event: 25 }, g) ?? "", /did not recommend/);
  assert.match(checkProposal({ kind: "chip", chip: "3xc", event: 24 }, g) ?? "", /did not recommend/);
});

test("chip: refused before evaluate_chips has run", () => {
  const g = newGrounding();
  recordSquad(g);
  assert.match(checkProposal({ kind: "chip", chip: "bboost", event: 24 }, g) ?? "", /Run evaluate_chips first/);
});

test("captain: needs get_squad this turn", () => {
  const g = newGrounding();
  recordPlan(g, planWith([{ outId: 1, inId: 2 }]));
  const spec: ActionSpec = { kind: "captain", captainId: 9, viceCaptainId: null };
  assert.match(checkProposal(spec, g) ?? "", /get_squad or pick_captain first/);
  recordSquad(g);
  assert.equal(checkProposal(spec, g), null);
});

test("captain: once pick_captain has run, only its captain and vice can be proposed", () => {
  const g = newGrounding();
  recordCaptain(g, { captainId: 9, viceCaptainId: 4 });
  assert.equal(checkProposal({ kind: "captain", captainId: 9, viceCaptainId: 4 }, g), null);
  assert.equal(checkProposal({ kind: "captain", captainId: 9, viceCaptainId: null }, g), null, "vice may be left out");
  assert.match(checkProposal({ kind: "captain", captainId: 5, viceCaptainId: null }, g) ?? "", /not the captain pick_captain returned/);
  assert.match(checkProposal({ kind: "captain", captainId: 9, viceCaptainId: 5 }, g) ?? "", /not the vice captain pick_captain returned/);
});

test("captain: pick_captain alone is enough to start a proposal, with no get_squad", () => {
  const g = newGrounding();
  recordCaptain(g, { captainId: 9, viceCaptainId: null });
  assert.equal(checkProposal({ kind: "captain", captainId: 9, viceCaptainId: null }, g), null);
});
