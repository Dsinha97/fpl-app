// Read-only tools the chat model can call. Each one wraps an existing engine
// and returns the engine's own numbers, cost terms and disclosure notes.
// Nothing here scores anything itself (CLAUDE.md: one quantity, one
// implementation), and nothing mutates a draft.

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  candidatesAt,
  chipEntriesInForce,
  chipLabel,
  fplActiveChipAt,
  playedAt,
  validateChipPlan,
  type PlayedChip,
} from "../chip-plan";
import { runChipEngine } from "../chips";
import { describe, specFromArgs } from "./actions";
import { cleanFeedText, FEED_TEXT_NOTE } from "./untrusted";
import { checkProposal, recordCaptain, recordChips, recordPlan, recordSquad, type Grounding } from "./grounding";
import type { EngineContext } from "../engine-context";
import { CAPTAIN_MODEL_NOTE, optimiseLineup, type CaptainPick } from "../lineup";
import { confidentEntities, dedupeByUrl, type NewsRow } from "../news-feed";
import { squadBank } from "../squad-budget";
import { DEFAULT_DECISION_MARGIN } from "../transfer-optimizer";
import { planTransferPath, stepNet, TRANSFER_PATH_NOTE, type TransferPathStep } from "../transfer-path";
import { freeTransfersDisplay, MAX_FREE_TRANSFERS } from "../transfers";
import { HORIZONS, horizonLabel, type Horizon, type TeamState } from "../team-state";

export interface ToolEnv {
  ctx: EngineContext;
  /** The squad being discussed. Read-only: no tool changes it. */
  team: TeamState;
  /** Chips FPL's own history reports played, for this squad's entry. Empty when unknown. */
  playedChips: PlayedChip[];
  client: SupabaseClient;
  /** What the engines have returned this turn. propose_action refuses anything outside it. */
  grounding: Grounding;
}

export interface ToolDef {
  name: string;
  description: string;
  /** JSON Schema for the arguments, the shape every provider's tool calling accepts. */
  parameters: Record<string, unknown>;
  run(args: Record<string, unknown>, env: ToolEnv): Promise<unknown>;
}

/**
 * Standing caveat attached to every projection-based result.
 * Dated 2026-12-04, from docs/wiki/xp-model.md: the DSI-186 accuracy gate was
 * not met and current-season form is not in the model. Update this when the
 * wiki page changes, not the other way round.
 */
export const XP_MODEL_CAVEAT =
  "The xP model has not met its accuracy gate (DSI-186) and has no current-season form term. Treat these numbers as estimates, not forecasts.";

/** The same caveat in a sentence for Lite mode's code-written answers. Carries no figures. */
export const XP_MODEL_CAVEAT_SHORT = "These are estimates, not forecasts. The projection model has not met its accuracy gate and has no current-season form term.";

const POSITION: Record<number, string> = { 1: "GKP", 2: "DEF", 3: "MID", 4: "FWD" };
const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;
const money = (tenths: number) => round(tenths / 10, 1);

function nameOf(ctx: EngineContext, id: number): string {
  return ctx.rowById.get(id)?.web_name ?? `player ${id}`;
}

function horizonArg(v: unknown): Horizon {
  if (v === "season") return "season";
  const n = Number(v);
  return (HORIZONS as (number | string)[]).includes(n) ? (n as Horizon) : 5;
}

function freeTransfersOf(team: TeamState, event: number): number {
  const ft = freeTransfersDisplay(team, event);
  return ft.kind === "unlimited" ? MAX_FREE_TRANSFERS : ft.n;
}

/** Headline in the form CLAUDE.md requires: every term separate, never a bare net. */
function termsLine(s: Pick<TransferPathStep, "eventXp" | "chipBonus" | "pointsCost" | "riskPointsDelta" | "decisionMargin">) {
  const parts = [`${s.eventXp >= 0 ? "+" : "-"}${Math.abs(round(s.eventXp, 1))} xP`];
  if (s.chipBonus) parts.push(`+ ${round(s.chipBonus, 1)} chip bonus`);
  parts.push(`- ${round(s.pointsCost, 1)} hit`);
  // A negative risk delta means the move lowers risk: that is a gain, so say so
  // instead of printing a double negative.
  parts.push(
    s.riskPointsDelta >= 0
      ? `- ${round(s.riskPointsDelta, 1)} risk`
      : `+ ${Math.abs(round(s.riskPointsDelta, 1))} lower risk`,
  );
  if (s.decisionMargin) parts.push(`+ ${round(s.decisionMargin, 1)} assumed value of waiting`);
  return `${parts.join(" ")} = ${round(stepNet(s as TransferPathStep), 1)}`;
}

// ------------------------------------------------------------------ get_squad

const getSquad: ToolDef = {
  name: "get_squad",
  description:
    "The squad being discussed: players with position, club, price, projected points over the next 5 gameweeks, availability and any injury news; captain, vice captain, bank, free transfers and any active chip. Call this first when you need to refer to specific players.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  async run(_args, { ctx, team, playedChips, grounding }) {
    recordSquad(grounding);
    const bank = squadBank(team, (id) => ctx.rowById.get(id)?.now_cost ?? undefined);
    const ft = freeTransfersDisplay(team, ctx.nextEvent);
    return {
      draft: team.name,
      next_gameweek: ctx.nextEvent,
      players: team.players.map((pick) => {
        const row = ctx.rowById.get(pick.playerId);
        const scored = ctx.scoredById.get(pick.playerId);
        return {
          id: pick.playerId,
          name: nameOf(ctx, pick.playerId),
          position: row ? POSITION[row.element_type] : null,
          club: scored?.teamShort ?? null,
          price_m: row?.now_cost != null ? money(row.now_cost) : null,
          xp_next_5_gw: scored?.xp[5] != null ? round(scored.xp[5]) : null,
          availability_pct: scored ? Math.round(scored.availability * 100) : null,
          fpl_status: row?.status ?? null,
          news: row?.news || null,
          is_captain: team.captain === pick.playerId,
          is_vice_captain: team.viceCaptain === pick.playerId,
        };
      }),
      bank_m: money(bank),
      free_transfers: ft.kind === "unlimited" ? "unlimited" : ft.n,
      active_chip: chipLabel(fplActiveChipAt(team, ctx.nextEvent)),
      chips_already_played: playedChips.map((p) => ({ chip: chipLabel(p.chip), gameweek: p.event })),
      note: XP_MODEL_CAVEAT,
    };
  },
};

// ---------------------------------------------------------------- pick_captain

const pickCaptain: ToolDef = {
  name: "pick_captain",
  description:
    "Runs the app's lineup engine on the squad for the next gameweek: the best legal starting XI and the captain and vice captain it picks, each with its expected points, fixture difficulty, confidence, reasons and caveats. Use for 'who should I captain' questions. It ranks the starting XI only and returns one captain and one vice captain, not a full ranking, so do not invent a third choice. Propose its captain with propose_action kind 'captain'.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  async run(_args, { ctx, team, grounding }) {
    if (team.players.length === 0) return { error: "The squad is empty, so there is no one to captain." };
    const candidates = candidatesAt(team.players, ctx.nextEvent, ctx.predAt, ctx.lookup, ctx.isPenaltyTaker);
    const lineup = candidates.length > 0 ? optimiseLineup(candidates) : null;
    if (!lineup || !lineup.captain) return { error: "The lineup engine could not pick a captain for this squad." };

    const out = (p: CaptainPick | null) => {
      if (!p) return null;
      const c = candidates.find((x) => x.playerId === p.playerId);
      return {
        id: p.playerId,
        name: p.webName,
        xp_this_gameweek: c?.xp != null ? round(c.xp) : null,
        fixture_difficulty: c?.fdr ?? null,
        confidence_pct: Math.round(p.confidence * 100),
        reasons: p.reasons,
        caveats: p.caveats,
      };
    };
    recordCaptain(grounding, { captainId: lineup.captain.playerId, viceCaptainId: lineup.vice?.playerId ?? null });
    return {
      next_gameweek: ctx.nextEvent,
      formation: lineup.formation,
      captain: out(lineup.captain),
      vice_captain: out(lineup.vice),
      current_captain: team.captain !== null ? nameOf(ctx, team.captain) : null,
      current_vice_captain: team.viceCaptain !== null ? nameOf(ctx, team.viceCaptain) : null,
      note: `Only the starting XI is considered. ${CAPTAIN_MODEL_NOTE} ${XP_MODEL_CAVEAT}`,
    };
  },
};

// -------------------------------------------------------------- plan_transfers

const planTransfers: ToolDef = {
  name: "plan_transfers",
  description:
    "Runs the app's transfer planner on the squad: what to do at the next deadline (roll the free transfer, make a move, take a hit, or use a chip) and a short path of follow-up gameweeks. Returns every cost as a separate term (xP, hit, risk, assumed value of waiting). Each step's terms and headline cover that one gameweek only; the horizon figure is recommended.total. Quote a headline exactly as written, keeping its signs and the words 'lower risk'. Use for 'what changes should I make' questions.",
  parameters: {
    type: "object",
    properties: {
      horizon: {
        description: "Gameweeks the next-deadline decision is scored over: 1, 3, 5, 8, 19, or the string 'season'. Default 5.",
      },
      free_transfers: { type: "integer", description: "Override the free transfers available. Default: the squad's own count." },
      decision_margin: {
        type: "number",
        description: `Assumed points value of holding a transfer back for news. An input, not a prediction. Default ${DEFAULT_DECISION_MARGIN}.`,
      },
    },
    additionalProperties: false,
  },
  async run(args, { ctx, team, playedChips, grounding }) {
    const horizon = horizonArg(args.horizon);
    const freeTransfers = Number.isFinite(Number(args.free_transfers)) && args.free_transfers !== undefined
      ? Math.max(0, Math.floor(Number(args.free_transfers)))
      : freeTransfersOf(team, ctx.nextEvent);
    const decisionMargin = Number.isFinite(Number(args.decision_margin)) && args.decision_margin !== undefined
      ? Number(args.decision_margin)
      : DEFAULT_DECISION_MARGIN;

    if (team.players.length !== ctx.rules.squadSize) {
      return { error: `The squad has ${team.players.length} players, not ${ctx.rules.squadSize}. Transfers can only be planned for a full squad.` };
    }

    // Same resolution as app/transfers/page.tsx: the usable chip plan, and the
    // wildcard window minus a wildcard FPL's own history says is already spent.
    const active = fplActiveChipAt(team, ctx.nextEvent);
    const usable = validateChipPlan(team.chipPlan, ctx.chipDefinitions, ctx.nextEvent, ctx.lastEvent, active, playedChips).usable;
    const plan = active === "bboost" || active === "3xc" ? chipEntriesInForce(team, usable, ctx.nextEvent) : usable;
    const spent = playedAt("wildcard", ctx.nextEvent, ctx.chipDefinitions, playedChips, ctx.lastEvent);
    const wildcard =
      !ctx.wildcardWindow.available
        ? ctx.wildcardWindow
        : spent && spent.event < ctx.nextEvent
          ? { available: false, reason: `Wildcard was already played in GW${spent.event}; it returns when its next window opens.` }
          : ctx.wildcardWindow;

    const result = planTransferPath({
      team,
      pool: ctx.pool,
      scoredById: ctx.scoredById,
      lookup: ctx.lookup,
      xpOf: ctx.xpOf,
      availabilityOf: ctx.availabilityOf,
      isPenaltyTaker: ctx.isPenaltyTaker,
      seriesOf: ctx.seriesOf,
      predAt: ctx.predAt,
      rules: ctx.rules,
      horizon,
      decisionMargin,
      freeTransfers,
      event: ctx.nextEvent,
      windowEnd: ctx.lastEvent,
      plan,
      wildcard,
    });

    const best = result.recommended;
    recordPlan(
      grounding,
      best
        ? {
            openingMoves: best.openingMove.moves,
            openingChip: best.openingMove.chip,
            steps: best.steps.map((s) => ({ event: s.event, chip: s.chip })),
          }
        : null,
    );
    const stepOut = (s: TransferPathStep) => ({
      gameweek: s.event,
      chip: chipLabel(s.chip),
      moves: s.moves.map((m) => ({ out: nameOf(ctx, m.outId), in: nameOf(ctx, m.inId), out_id: m.outId, in_id: m.inId })),
      free_transfers_before: s.freeTransfersBefore,
      free_transfers_after: s.freeTransfersAfter,
      terms: {
        xp: round(s.eventXp),
        chip_bonus: round(s.chipBonus),
        hit_points: round(s.pointsCost),
        risk_points: round(s.riskPointsDelta),
        assumed_value_of_waiting: round(s.decisionMargin),
      },
      net: round(stepNet(s)),
      // Live runs on Anthropic and OpenAI both put this one-gameweek figure under a horizon label, and one flipped
      // the sign of the risk term. Say what it covers, and where the horizon figure is.
      terms_cover: `GW${s.event} only: xp is that gameweek's gain over holding the current squad, not a horizon total. The whole plan's total is recommended.total.`,
      headline: termsLine(s),
      explanation: s.explanation,
    });

    return {
      inputs: {
        horizon: horizonLabel(horizon),
        free_transfers: freeTransfers,
        decision_margin: decisionMargin,
        next_gameweek: ctx.nextEvent,
        chip_plan_entries: plan.length,
      },
      recommended: best
        ? { total: round(best.total), opening_move: stepOut(best.openingMove), steps: best.steps.map(stepOut) }
        : null,
      runner_up_total: result.runnerUp ? round(result.runnerUp.total) : null,
      margin_over_runner_up: round(result.margin),
      note: `${TRANSFER_PATH_NOTE} ${XP_MODEL_CAVEAT}`,
    };
  },
};

// --------------------------------------------------------------- evaluate_chips

const evaluateChips: ToolDef = {
  name: "evaluate_chips",
  description:
    "Runs the app's chip engine on the squad: for each chip (Wildcard, Free Hit, Bench Boost, Triple Captain) its available window, the best gameweeks with the value of each (xP with the chip minus xP without), chips already played, and a schedule. Blocked chips and gameweeks say why. Use for 'what chips should I play' questions.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  async run(_args, { ctx, team, playedChips, grounding }) {
    if (team.players.length !== ctx.rules.squadSize) {
      return { error: `The squad has ${team.players.length} players, not ${ctx.rules.squadSize}. Chips can only be valued for a full squad.` };
    }
    const result = runChipEngine({
      team,
      pool: ctx.pool,
      lookup: ctx.lookup,
      predAt: ctx.predAt,
      availabilityOf: ctx.availabilityOf,
      isPenaltyTaker: ctx.isPenaltyTaker,
      rules: ctx.rules,
      chipDefinitions: ctx.chipDefinitions,
      fixturesPerEvent: ctx.fixturesPerEvent,
      windowStart: ctx.nextEvent,
      windowEnd: ctx.lastEvent,
      playedChips,
    });

    // Everything the engine puts in front of the model is a chip and gameweek it may propose.
    recordChips(grounding, [
      ...(["bboost", "3xc", "freehit", "wildcard"] as const).flatMap((chip) =>
        result.valuationsByChip[chip]
          .filter((v) => v.blocked === null)
          .slice()
          .sort((a, b) => b.gain - a.gain)
          .slice(0, 3)
          .map((v) => ({ chip, event: v.event })),
      ),
      ...result.schedules.flatMap((h) => [
        ...(h.oneOff?.entries ?? []).map((e) => ({ chip: e.chip, event: e.event })),
        ...(h.wildcard ? [{ chip: "wildcard" as const, event: h.wildcard.event }] : []),
      ]),
    ]);

    const top = (chip: keyof typeof result.valuationsByChip, n = 3) =>
      result.valuationsByChip[chip]
        .filter((v) => v.blocked === null)
        .slice()
        .sort((a, b) => b.gain - a.gain)
        .slice(0, n)
        .map((v) => ({
          gameweek: v.event,
          gain: round(v.gain),
          terms: Object.fromEntries(Object.entries(v.terms).map(([k, x]) => [k, round(x)])),
          formula: "xP(with chip) - xP(without chip)",
        }));

    return {
      next_gameweek: ctx.nextEvent,
      windows: result.windows.map((w) => ({
        chip: chipLabel(w.chip),
        label: w.label,
        from: w.startEvent,
        to: w.stopEvent,
        blocked: w.blocked,
      })),
      best_gameweeks: Object.fromEntries(
        (["bboost", "3xc", "freehit", "wildcard"] as const).map((c) => [chipLabel(c), top(c)]),
      ),
      schedules: result.schedules.map((h) => ({
        half: h.label,
        one_off_chips: h.oneOff
          ? {
              entries: h.oneOff.entries.map((e) => ({ chip: chipLabel(e.chip), gameweek: e.event, gain: round(e.gain) })),
              total: round(h.oneOff.total),
              margin_over_next_best: round(h.oneOff.margin),
            }
          : null,
        wildcard: h.wildcard ? { gameweek: h.wildcard.event, cumulative_gain: round(h.wildcard.gain) } : null,
        already_played: h.spent.map((p) => ({ chip: chipLabel(p.chip), gameweek: p.event })),
      })),
      note: result.note,
      summary: result.noteSummary,
      caveat: XP_MODEL_CAVEAT,
    };
  },
};

// -------------------------------------------------------------------- get_news

const NEWS_DAYS_DEFAULT = 7;
const NEWS_LIMIT_DEFAULT = 12;
const NEWS_LIMIT_MAX = 25;

const getNews: ToolDef = {
  name: "get_news",
  description:
    "Recent headlines from the app's own news feed (BBC, Guardian, Sky, Fantasy Football Scout), linked to players the app is confident about. Defaults to players in the squad; pass player names to look at others. Returns title, source, date, link and a short excerpt only, not article text. If this returns nothing useful, say so before relying on any other source.",
  parameters: {
    type: "object",
    properties: {
      players: { type: "array", items: { type: "string" }, description: "Player names to look up. Default: the squad." },
      days: { type: "integer", description: `How many days back. Default ${NEWS_DAYS_DEFAULT}.` },
      limit: { type: "integer", description: `Maximum items. Default ${NEWS_LIMIT_DEFAULT}, at most ${NEWS_LIMIT_MAX}.` },
    },
    additionalProperties: false,
  },
  async run(args, { ctx, team, client }) {
    const days = Math.min(30, Math.max(1, Math.floor(Number(args.days) || NEWS_DAYS_DEFAULT)));
    const limit = Math.min(NEWS_LIMIT_MAX, Math.max(1, Math.floor(Number(args.limit) || NEWS_LIMIT_DEFAULT)));

    const wanted = Array.isArray(args.players) ? (args.players as unknown[]).map((p) => String(p).toLowerCase().trim()).filter(Boolean) : [];
    const codeToName = new Map<number, string>();
    const unmatched = new Set(wanted);
    if (wanted.length > 0) {
      for (const r of ctx.rowById.values()) {
        const names = [r.web_name, r.known_name, r.second_name, `${r.first_name ?? ""} ${r.second_name ?? ""}`].map((n) => (n ?? "").toLowerCase());
        for (const w of wanted) {
          if (names.some((n) => n.includes(w))) {
            codeToName.set(r.code, r.web_name);
            unmatched.delete(w);
          }
        }
      }
    } else {
      for (const pick of team.players) {
        const r = ctx.rowById.get(pick.playerId);
        if (r) codeToName.set(r.code, r.web_name);
      }
    }
    if (codeToName.size === 0) {
      return { items: [], note: "No matching players, so no player news was looked up." };
    }

    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const { data, error } = await client
      .from("news_feed")
      .select("*")
      .gte("published_at", since)
      .order("published_at", { ascending: false })
      .limit(300);
    if (error) return { error: `The news feed could not be read: ${error.message}` };

    const items = dedupeByUrl((data ?? []) as NewsRow[])
      .map((row) => {
        const players = confidentEntities(row)
          .filter((e) => e.entity_type === "player" && codeToName.has(e.entity_id))
          .map((e) => codeToName.get(e.entity_id) as string);
        return { row, players: [...new Set(players)] };
      })
      .filter((x) => x.players.length > 0)
      .slice(0, limit)
      .map(({ row, players }) => {
        const title = cleanFeedText(row.title, 200);
        const excerpt = row.excerpt ? cleanFeedText(row.excerpt, 300) : null;
        return {
          title: title.text,
          source: row.source_name,
          published_at: row.published_at,
          published_date_is_estimated: row.published_estimated,
          url: row.url,
          excerpt: excerpt?.text ?? null,
          players,
          ...(title.flagged || excerpt?.flagged ? { text_removed: true } : {}),
        };
      });

    return {
      period_days: days,
      names_not_found: [...unmatched],
      items,
      note: `App feed only: headlines and short excerpts from six RSS sources, not article text. Links to a player are included only where the match confidence is 0.85 or higher. An empty list means nothing was matched, not that nothing happened. ${FEED_TEXT_NOTE}`,
    };
  },
};

// ----------------------------------------------------------------- search_news

interface SearchNewsItem {
  title: string;
  excerpt: string | null;
  url: string;
  source: string;
  published_at: string;
  published_estimated: boolean;
  similarity: number;
  player_codes: number[];
}

const searchNews: ToolDef = {
  name: "search_news",
  description:
    "Searches the app's news archive by meaning, not keywords: use it for open questions such as 'who might be rotated' or 'any injury worries at Arsenal'. Same sources and limits as get_news (headlines and short excerpts only). Results carry a similarity score; a low top score means nothing relevant was found, so say that instead of stretching a weak match. Requires the user to be signed in.",
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", description: "What to look for, in plain words. At most 300 characters." },
      days: { type: "integer", description: "How many days back. Default 14, at most 30." },
      limit: { type: "integer", description: "Maximum items. Default 8, at most 15." },
    },
    required: ["query"],
    additionalProperties: false,
  },
  async run(args, { ctx, client }) {
    const query = typeof args.query === "string" ? args.query.trim() : "";
    if (!query) return { error: "query is required" };

    const { data, error } = await client.functions.invoke("search-news", {
      body: { query, days: args.days, limit: args.limit },
    });
    if (error) {
      // A signed-out call is a 401 from the function. The model should fall back
      // to get_news rather than treat this as "no news".
      return {
        error: "The news archive search is unavailable. If the user is signed out, use get_news instead; it works without signing in.",
        detail: error.message,
      };
    }
    const body = data as { ok: boolean; error?: string; items?: SearchNewsItem[] };
    if (!body?.ok) return { error: body?.error ?? "The news archive search failed." };

    const nameByCode = new Map<number, string>();
    for (const r of ctx.rowById.values()) nameByCode.set(r.code, r.web_name);

    // The period is stated in the result, so an answer that says "the last 14 days" is quoting it, not guessing.
    const days = Math.min(30, Math.max(1, Math.floor(Number(args.days) || 14)));

    return {
      period_days: days,
      items: (body.items ?? []).map((i) => {
        const title = cleanFeedText(i.title, 200);
        const excerpt = i.excerpt ? cleanFeedText(i.excerpt, 300) : null;
        return {
          title: title.text,
          source: i.source,
          published_at: i.published_at,
          published_date_is_estimated: i.published_estimated,
          url: i.url,
          excerpt: excerpt?.text ?? null,
          similarity: i.similarity,
          players: i.player_codes.map((c) => nameByCode.get(c)).filter((n): n is string => Boolean(n)),
          ...(title.flagged || excerpt?.flagged ? { text_removed: true } : {}),
        };
      }),
      note: `Ranked by meaning from headlines and short excerpts only. Similarity is not a probability: judge by the text. Player links are only those the app is at least 85% sure of; an empty list means nothing matched, not that nothing happened. ${FEED_TEXT_NOTE}`,
    };
  },
};

// -------------------------------------------------------------- propose_action

const proposeAction: ToolDef = {
  name: "propose_action",
  description:
    "Offer the user a change to their squad as a card with an Apply button. You cannot apply anything: the user decides. Validated against the squad rules before it is shown. Only propose a change you have already grounded in plan_transfers (use its out_id and in_id), evaluate_chips, pick_captain (for a captain), or get_squad. kind 'transfers': moves [{out, in}] (player ids or exact names; saved as a new draft). kind 'captain': captain, optional vice_captain. kind 'chip': chip (bboost, 3xc, freehit, wildcard) and gameweek (pins it in the plan; does not activate it on FPL). One proposal per call; at most one per answer unless the user asked for alternatives. If it returns an error, say what was wrong and do not retry with invented values.",
  parameters: {
    type: "object",
    properties: {
      kind: { type: "string", enum: ["transfers", "captain", "chip"] },
      moves: {
        type: "array",
        items: {
          type: "object",
          properties: { out: { description: "Squad player id or name" }, in: { description: "Incoming player id or name" } },
          required: ["out", "in"],
        },
      },
      captain: { description: "Squad player id or name" },
      vice_captain: { description: "Squad player id or name" },
      chip: { type: "string", enum: ["bboost", "3xc", "freehit", "wildcard"] },
      gameweek: { type: "integer" },
    },
    required: ["kind"],
    additionalProperties: false,
  },
  async run(args, { ctx, team, playedChips, grounding }) {
    const env = { ctx, team, playedChips };
    const spec = specFromArgs(args, env);
    if (!spec.ok) return { ok: false, error: spec.error };
    const ungrounded = checkProposal(spec.value, grounding);
    if (ungrounded) return { ok: false, error: ungrounded };
    const checked = describe(spec.value, env);
    if (!checked.ok) return { ok: false, error: checked.error };
    return {
      ok: true,
      proposal: { id: crypto.randomUUID(), ...checked.value },
      note: "A card with an Apply button is now shown to the user. Nothing has been changed. Say in one line what it would do and that they can apply or ignore it.",
    };
  },
};

export const TOOLS: ToolDef[] = [getSquad, pickCaptain, planTransfers, evaluateChips, getNews, searchNews, proposeAction];

export function toolByName(name: string): ToolDef | undefined {
  return TOOLS.find((t) => t.name === name);
}
