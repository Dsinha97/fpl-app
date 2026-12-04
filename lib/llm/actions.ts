// Actions the chat can propose and the user can apply.
//
// The model never changes anything. It calls `propose_action`, which resolves
// names to ids and validates the change against the same rules the rest of the
// app uses, and the UI shows the result as a card. A change happens only when
// the user presses Apply, and Apply re-validates against the squad as it is
// *then*, so a stale suggestion cannot corrupt a draft.
//
// Where it lands, and why:
//  - Transfers: saved as a NEW draft, the original untouched. This is what the
//    Transfers page's "apply" already does (applyAsNewDraft), so a chat change
//    is as reversible as a manual one.
//  - Captain and chip plan: edited in place, because they are small and the
//    previous values are kept for Undo.
// Nothing here writes to FPL. FPL has no write path this app can use.

import { CHIP_KINDS, chipLabel, setChipPlanEntryInHalf, validateChipPlan, type PlayedChip } from "../chip-plan";
import { deleteDraft, getDraft, saveDraft, uniqueDraftName } from "../drafts";
import type { EngineContext } from "../engine-context";
import { freeTransfersDisplay, MAX_FREE_TRANSFERS, simulateTransfers, type TransferMove } from "../transfers";
import { setCaptain, setViceCaptain, type ChipKind, type ChipPlan, type Horizon, type TeamState } from "../team-state";

export type ActionSpec =
  | { kind: "transfers"; moves: TransferMove[] }
  | { kind: "captain"; captainId: number; viceCaptainId: number | null }
  | { kind: "chip"; chip: ChipKind; event: number };

export interface Proposal {
  id: string;
  spec: ActionSpec;
  title: string;
  /** One line each: the changes, then the cost terms. */
  lines: string[];
  /** Things the user should weigh before pressing Apply. */
  warnings: string[];
  /** The draft this was checked against. */
  draftId: string;
}

export interface ActionEnv {
  ctx: EngineContext;
  team: TeamState;
  playedChips: PlayedChip[];
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

const HORIZON: Horizon = 5;
const round = (n: number, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;
const money = (tenths: number) => `£${(tenths / 10).toFixed(1)}m`;
const signed = (n: number) => `${n >= 0 ? "+" : "-"}${Math.abs(round(n))}`;

// --------------------------------------------------------------- resolving

/** A model-supplied reference: a player id, or a name. Resolved against `candidates`. */
function resolvePlayer(ctx: EngineContext, ref: unknown, candidates: Iterable<number>, label: string): Outcome<number> {
  const ids = new Set(candidates);
  if (typeof ref === "number" || (typeof ref === "string" && /^\d+$/.test(ref.trim()))) {
    const id = Number(ref);
    return ids.has(id) ? { ok: true, value: id } : fail(`${label}: no player with id ${id} is available here.`);
  }
  const wanted = String(ref ?? "").trim().toLowerCase();
  if (!wanted) return fail(`${label}: a player is required.`);
  const exact: number[] = [];
  const loose: number[] = [];
  for (const id of ids) {
    const r = ctx.rowById.get(id);
    if (!r) continue;
    const names = [r.web_name, r.known_name, `${r.first_name ?? ""} ${r.second_name ?? ""}`].map((n) => (n ?? "").trim().toLowerCase());
    if (names.includes(wanted)) exact.push(id);
    else if (names.some((n) => n.includes(wanted))) loose.push(id);
  }
  const hits = exact.length > 0 ? exact : loose;
  if (hits.length === 1) return { ok: true, value: hits[0] };
  if (hits.length === 0) return fail(`${label}: no player matching "${ref}" was found.`);
  return fail(
    `${label}: "${ref}" matches several players (${hits
      .slice(0, 5)
      .map((id) => `${ctx.rowById.get(id)?.web_name} id ${id}`)
      .join(", ")}). Use the id.`,
  );
}

/** Model arguments to a spec. Pure resolution: nothing is checked against the rules yet. */
export function specFromArgs(args: Record<string, unknown>, env: ActionEnv): Outcome<ActionSpec> {
  const { ctx, team } = env;
  const squadIds = team.players.map((p) => p.playerId);

  if (args.kind === "transfers") {
    const raw = Array.isArray(args.moves) ? (args.moves as Record<string, unknown>[]) : [];
    if (raw.length === 0) return fail("transfers needs at least one move.");
    if (raw.length > 5) return fail('A proposal can hold at most 5 moves. A bigger rebuild is a Wildcard or Free Hit: propose that chip instead (kind "chip").');
    const moves: TransferMove[] = [];
    const allPlayers = ctx.rowById.keys();
    const pool = [...allPlayers];
    for (const m of raw) {
      const out = resolvePlayer(ctx, m.out, squadIds, "out");
      if (!out.ok) return out;
      const inn = resolvePlayer(ctx, m.in, pool, "in");
      if (!inn.ok) return inn;
      moves.push({ outId: out.value, inId: inn.value });
    }
    return { ok: true, value: { kind: "transfers", moves } };
  }

  if (args.kind === "captain") {
    const cap = resolvePlayer(ctx, args.captain, squadIds, "captain");
    if (!cap.ok) return cap;
    let vice: number | null = null;
    if (args.vice_captain !== undefined && args.vice_captain !== null && args.vice_captain !== "") {
      const v = resolvePlayer(ctx, args.vice_captain, squadIds, "vice_captain");
      if (!v.ok) return v;
      vice = v.value;
    }
    return { ok: true, value: { kind: "captain", captainId: cap.value, viceCaptainId: vice } };
  }

  if (args.kind === "chip") {
    const chip = String(args.chip ?? "") as ChipKind;
    if (!CHIP_KINDS.includes(chip)) return fail(`chip must be one of ${CHIP_KINDS.join(", ")}.`);
    const event = Math.floor(Number(args.gameweek));
    if (!Number.isFinite(event)) return fail("gameweek is required for a chip.");
    return { ok: true, value: { kind: "chip", chip, event } };
  }

  return fail('kind must be "transfers", "captain" or "chip".');
}

// -------------------------------------------------------------- validating

const nameOf = (ctx: EngineContext, id: number) => ctx.rowById.get(id)?.web_name ?? `player ${id}`;

function freeTransfersOf(team: TeamState, event: number): number {
  const ft = freeTransfersDisplay(team, event);
  return ft.kind === "unlimited" ? MAX_FREE_TRANSFERS : ft.n;
}

function runTransfers(spec: Extract<ActionSpec, { kind: "transfers" }>, env: ActionEnv) {
  const { ctx, team } = env;
  return simulateTransfers({
    team,
    moves: spec.moves,
    freeTransfers: freeTransfersOf(team, ctx.nextEvent),
    scoredById: ctx.scoredById,
    isPenaltyTaker: ctx.isPenaltyTaker,
    lookup: ctx.lookup,
    xpOf: ctx.xpOf,
    availabilityOf: ctx.availabilityOf,
    rules: ctx.rules,
    horizon: HORIZON,
  });
}

/** Checks a spec against the squad as it is now and describes it. The only place a proposal is built. */
export function describe(spec: ActionSpec, env: ActionEnv): Outcome<Omit<Proposal, "id">> {
  const { ctx, team } = env;
  const base = { spec, draftId: team.draftId, warnings: [] as string[] };

  if (spec.kind === "transfers") {
    if (team.players.length !== ctx.rules.squadSize) return fail(`The squad has ${team.players.length} players, not ${ctx.rules.squadSize}.`);
    const outs = new Set(spec.moves.map((m) => m.outId));
    const ins = new Set(spec.moves.map((m) => m.inId));
    if (outs.size !== spec.moves.length || ins.size !== spec.moves.length) return fail("The same player appears in more than one move.");
    const held = new Set(team.players.map((p) => p.playerId));
    for (const m of spec.moves) {
      if (!held.has(m.outId)) return fail(`${nameOf(ctx, m.outId)} is not in the squad.`);
      if (held.has(m.inId)) return fail(`${nameOf(ctx, m.inId)} is already in the squad.`);
    }
    const sim = runTransfers(spec, env);
    if (!sim.legal) return fail(`These moves would not make a legal squad: ${sim.problems.join("; ")}`);

    const lines = sim.moves.map(
      (m) => `${m.outName} (sells for ${money(m.sellPrice)}) to ${m.inName} (${money(m.buyPrice)})`,
    );
    lines.push(
      `${signed(sim.xpDelta)} xP - ${round(sim.cost.pointsCost)} hit ${sim.riskPointsDelta >= 0 ? "-" : "+"} ${Math.abs(round(sim.riskPointsDelta))} ${sim.riskPointsDelta >= 0 ? "risk" : "lower risk"} = ${signed(sim.transferGain)}`,
    );
    lines.push(
      sim.cost.transfers <= sim.cost.freeTransfers
        ? `Uses ${sim.cost.transfers} of ${sim.cost.freeTransfers} free transfer${sim.cost.freeTransfers === 1 ? "" : "s"}.`
        : `${sim.cost.transfers} transfers with ${sim.cost.freeTransfers} free: ${sim.cost.hits} hit${sim.cost.hits === 1 ? "" : "s"}.`,
    );
    if (sim.transferGain <= 0) base.warnings.push("By the model's numbers this is not an improvement after costs.");
    if (sim.armbandNote) base.warnings.push(sim.armbandNote);
    base.warnings.push(`Over the next ${HORIZON} gameweeks. The xP model has not met its accuracy gate; treat these as estimates.`);
    return {
      ok: true,
      value: { ...base, title: `${sim.moves.length} transfer${sim.moves.length === 1 ? "" : "s"}: ${sim.moves.map((m) => `${m.outName} to ${m.inName}`).join(", ")}`, lines },
    };
  }

  if (spec.kind === "captain") {
    const held = new Set(team.players.map((p) => p.playerId));
    if (!held.has(spec.captainId)) return fail(`${nameOf(ctx, spec.captainId)} is not in the squad.`);
    if (spec.viceCaptainId !== null && !held.has(spec.viceCaptainId)) return fail(`${nameOf(ctx, spec.viceCaptainId)} is not in the squad.`);
    if (spec.viceCaptainId === spec.captainId) return fail("Captain and vice captain must be different players.");
    const lines = [`Captain: ${nameOf(ctx, spec.captainId)}${team.captain ? ` (now ${nameOf(ctx, team.captain)})` : ""}`];
    if (spec.viceCaptainId !== null) lines.push(`Vice captain: ${nameOf(ctx, spec.viceCaptainId)}${team.viceCaptain ? ` (now ${nameOf(ctx, team.viceCaptain)})` : ""}`);
    const avail = ctx.availabilityOf(spec.captainId);
    if (avail < 1) base.warnings.push(`${nameOf(ctx, spec.captainId)} is only ${Math.round(avail * 100)}% likely to play.`);
    return { ok: true, value: { ...base, title: `Captain ${nameOf(ctx, spec.captainId)}`, lines } };
  }

  // chip
  const next = setChipPlanEntryInHalf(team.chipPlan, spec.chip, spec.event, ctx.chipDefinitions, ctx.lastEvent);
  const verdict = validateChipPlan(next, ctx.chipDefinitions, ctx.nextEvent, ctx.lastEvent, team.activeChip, env.playedChips);
  const problem = verdict.problems.find((p) => p.chip === spec.chip && p.event === spec.event);
  if (problem) return fail(problem.message);
  const label = chipLabel(spec.chip) ?? spec.chip;
  const existing = (team.chipPlan?.entries ?? []).find((e) => e.chip === spec.chip && e.event !== spec.event);
  const lines = [`Pin ${label} to GW${spec.event} in this squad's chip plan.`];
  if (existing) lines.push(`Replaces the ${label} pinned to GW${existing.event}.`);
  base.warnings.push("This records a plan in the app. It does not activate the chip on FPL.");
  return { ok: true, value: { ...base, title: `${label} in GW${spec.event}`, lines } };
}

// ---------------------------------------------------------------- applying

export interface AppliedRecord {
  proposalId: string;
  at: string;
  kind: ActionSpec["kind"];
  /** The draft the chat should talk about from now on. */
  resultDraftId: string;
  resultDraftName: string;
  /** How to undo it. */
  undo:
    | { type: "delete-draft"; draftId: string; restoreDraftId: string }
    | { type: "restore-armband"; draftId: string; captain: number | null; viceCaptain: number | null }
    | { type: "restore-chip-plan"; draftId: string; chipPlan: ChipPlan | undefined };
}

/** Applies a proposal to the *current* draft after re-checking it. Returns the draft to continue with. */
export function applyProposal(
  proposal: Proposal,
  env: ActionEnv,
): Outcome<{ record: AppliedRecord; team: TeamState }> {
  // The draft this was made for, as saved now: another tab or page may have
  // changed it, and a later proposal must never land on a different squad.
  const current = getDraft(proposal.draftId);
  if (!current) return fail("The squad this was suggested for no longer exists.");
  const live: ActionEnv = { ...env, team: current };
  const checked = describe(proposal.spec, live);
  if (!checked.ok) return fail(`The squad has changed since this was suggested. ${checked.error}`);
  const spec = proposal.spec;
  const at = new Date().toISOString();

  if (spec.kind === "transfers") {
    const sim = runTransfers(spec, live);
    const count = sim.cost.transfers;
    const copy: TeamState = {
      ...sim.resultingTeam,
      draftId: crypto.randomUUID(),
      name: uniqueDraftName(`${current.name} +${count} transfer${count === 1 ? "" : "s"}`),
      freeTransfers: sim.resultingTeam.freeTransfers,
      activeChip: sim.resultingTeam.activeChip,
      createdAt: at,
    };
    const saved = saveDraft(copy);
    return {
      ok: true,
      value: {
        team: saved,
        record: {
          proposalId: proposal.id,
          at,
          kind: "transfers",
          resultDraftId: saved.draftId,
          resultDraftName: saved.name,
          undo: { type: "delete-draft", draftId: saved.draftId, restoreDraftId: current.draftId },
        },
      },
    };
  }

  if (spec.kind === "captain") {
    let next = setCaptain(current, spec.captainId);
    if (spec.viceCaptainId !== null) next = setViceCaptain(next, spec.viceCaptainId);
    const saved = saveDraft(next);
    return {
      ok: true,
      value: {
        team: saved,
        record: {
          proposalId: proposal.id,
          at,
          kind: "captain",
          resultDraftId: saved.draftId,
          resultDraftName: saved.name,
          undo: { type: "restore-armband", draftId: saved.draftId, captain: current.captain, viceCaptain: current.viceCaptain },
        },
      },
    };
  }

  const saved = saveDraft({
    ...current,
    chipPlan: setChipPlanEntryInHalf(current.chipPlan, spec.chip, spec.event, live.ctx.chipDefinitions, live.ctx.lastEvent),
  });
  return {
    ok: true,
    value: {
      team: saved,
      record: {
        proposalId: proposal.id,
        at,
        kind: "chip",
        resultDraftId: saved.draftId,
        resultDraftName: saved.name,
        undo: { type: "restore-chip-plan", draftId: saved.draftId, chipPlan: current.chipPlan },
      },
    },
  };
}

/** Reverses an applied action. Returns the draft the chat should return to, or null if it is gone. */
export function undoApplied(record: AppliedRecord): TeamState | null {
  const u = record.undo;
  if (u.type === "delete-draft") {
    deleteDraft(u.draftId);
    return getDraft(u.restoreDraftId);
  }
  const draft = getDraft(u.draftId);
  if (!draft) return null;
  if (u.type === "restore-armband") return saveDraft({ ...draft, captain: u.captain, viceCaptain: u.viceCaptain });
  return saveDraft({ ...draft, chipPlan: u.chipPlan });
}
