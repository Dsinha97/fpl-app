// What the model has actually been told by the engines this turn, kept in code
// so propose_action can refuse a change the engines did not recommend. The
// system prompt already says "use exactly the moves the engine recommended";
// this is the check behind that sentence, so a model that ignores the prompt
// still cannot put an invented move on an Apply card.
//
// One Grounding is created per user turn (runAgent) and shared by the tools.
// It is deliberately not carried across turns: a plan from three messages ago
// may describe a squad that has since changed.

import type { ChipKind } from "../team-state";
import type { ActionSpec } from "./actions";

export interface Grounding {
  /** get_squad ran this turn. */
  squadRead: boolean;
  /** Latest plan_transfers result: the opening step's moves and chip. null = it has not run. */
  transfers: { pairs: Set<string>; openingChip: ChipKind | null } | null;
  /** evaluate_chips ran this turn. */
  chipsEvaluated: boolean;
  /** `${chip}:${gameweek}` pairs the engines put forward (chip engine picks and planner steps). */
  chips: Set<string>;
  /** Latest pick_captain result: the lineup engine's captain and vice. null = it has not run. */
  captain: { captainId: number; viceCaptainId: number | null } | null;
}

export function newGrounding(): Grounding {
  return { squadRead: false, transfers: null, chipsEvaluated: false, chips: new Set(), captain: null };
}

export const pairKey = (outId: number, inId: number) => `${outId}:${inId}`;
export const chipKey = (chip: ChipKind, event: number) => `${chip}:${event}`;

export function recordSquad(g: Grounding): void {
  g.squadRead = true;
}

/** `plan` is null when the planner ran but recommended nothing. */
export function recordPlan(
  g: Grounding,
  plan: {
    openingMoves: { outId: number; inId: number }[];
    openingChip: ChipKind | null;
    steps: { event: number; chip: ChipKind | null }[];
  } | null,
): void {
  g.transfers = {
    pairs: new Set((plan?.openingMoves ?? []).map((m) => pairKey(m.outId, m.inId))),
    openingChip: plan?.openingChip ?? null,
  };
  for (const s of plan?.steps ?? []) if (s.chip) g.chips.add(chipKey(s.chip, s.event));
}

export function recordChips(g: Grounding, picks: { chip: ChipKind; event: number }[]): void {
  g.chipsEvaluated = true;
  for (const p of picks) g.chips.add(chipKey(p.chip, p.event));
}

export function recordCaptain(g: Grounding, pick: { captainId: number; viceCaptainId: number | null }): void {
  g.captain = pick;
}

/**
 * Returns a message for the model when the proposal is not backed by this
 * turn's engine results, or null when it is. The message says what to do next,
 * because the model reads it as the tool result.
 */
export function checkProposal(spec: ActionSpec, g: Grounding): string | null {
  if (!g.squadRead && !g.transfers && !g.chipsEvaluated && !g.captain) {
    return "Nothing has been checked this turn. Call get_squad, plan_transfers, evaluate_chips or pick_captain first, then propose only what they recommend.";
  }

  if (spec.kind === "transfers") {
    if (!g.transfers) return "Run plan_transfers first and propose only its opening move.";
    if (g.transfers.openingChip) {
      return "The planner's opening step uses a chip. Propose that chip (kind 'chip'), not a list of transfers.";
    }
    if (g.transfers.pairs.size === 0) {
      return "The planner recommends no transfer for this gameweek (roll the free transfer or make no move). Say that instead of proposing a transfer.";
    }
    const off = spec.moves.filter((m) => !g.transfers!.pairs.has(pairKey(m.outId, m.inId)));
    if (off.length > 0) {
      return `These moves are not the planner's recommended opening move: ${off
        .map((m) => `out_id ${m.outId} -> in_id ${m.inId}`)
        .join(", ")}. Use only the out_id and in_id that plan_transfers returned.`;
    }
    return null;
  }

  if (spec.kind === "chip") {
    if (!g.chipsEvaluated && !g.transfers) return "Run evaluate_chips first and propose only a chip and gameweek it recommends.";
    if (!g.chips.has(chipKey(spec.chip, spec.event))) {
      return `The engines did not recommend ${spec.chip} in GW${spec.event} this turn. Propose only a chip and gameweek from evaluate_chips or the planner's steps.`;
    }
    return null;
  }

  // Captain. Once pick_captain has run, the proposal must be its pick. Without it (a model that skipped the
  // tool) the most we can require is that the squad was read.
  if (g.captain) {
    if (spec.captainId !== g.captain.captainId) {
      return "That is not the captain pick_captain returned this turn. Propose its captain, or say what it returned instead of proposing a different player.";
    }
    if (spec.viceCaptainId !== null && spec.viceCaptainId !== g.captain.viceCaptainId) {
      return "That is not the vice captain pick_captain returned this turn. Use its vice captain, or leave vice_captain out.";
    }
    return null;
  }
  if (!g.squadRead) return "Call get_squad or pick_captain first so the captain choice rests on the current squad.";
  return null;
}
