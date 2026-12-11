// One loader for everything the transfer and chip engines need from the
// database, taking the Supabase client as a parameter so it runs in the browser
// and in a Node harness alike.
//
// This mirrors the assembly in app/transfers/page.tsx and components/chip-timing.tsx.
// Those two pages still carry their own copies; migrating them onto this loader
// is a separate change (see DSI-226 notes) so this one does not touch them.
// Until then, a change to either copy must be made in all three places.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChipDefinitionRow, EventPrediction, PredAt } from "./chip-plan";
import type { EventFixtureCounts } from "./chips";
import { loadPredictionSeries } from "./player-pool";
import { availabilityFromStatus, type ScoredPlayer } from "./scoring";
import {
  DEFAULT_RULES,
  type HorizonXp,
  type PlayerMeta,
  type SquadRules,
  type XpByEvent,
} from "./team-state";

export interface PlayerRow {
  id: number;
  code: number;
  web_name: string;
  first_name: string | null;
  second_name: string | null;
  known_name: string | null;
  team_id: number;
  element_type: number;
  now_cost: number | null;
  selected_by_percent: number | null;
  points_per_game: number | null;
  status: string | null;
  news: string | null;
  chance_of_playing_next_round: number | null;
  penalties_order: number | null;
}

/** Fallback when `player_xp_horizons` has no rows yet, matching `generate-predictions`' own floor. */
const FALLBACK_SEASON_WINDOW = 8;

export interface EngineContext {
  season: string;
  nextEvent: number;
  /** Last gameweek with a real projection. */
  lastEvent: number;
  seasonWindow: number;
  rules: SquadRules;
  rowById: Map<number, PlayerRow>;
  scoredById: Map<number, ScoredPlayer>;
  pool: ScoredPlayer[];
  seriesById: Map<number, XpByEvent>;
  chipDefinitions: ChipDefinitionRow[];
  /** Whether a wildcard window covers the next gameweek. Says nothing about whether it was already spent. */
  wildcardWindow: { available: boolean; reason: string | null };
  fixturesPerEvent: Map<number, EventFixtureCounts>;
  teamShort: Map<number, string>;
  lookup: (playerId: number) => PlayerMeta | undefined;
  xpOf: (playerId: number) => HorizonXp | undefined;
  availabilityOf: (playerId: number) => number;
  isPenaltyTaker: (playerId: number) => boolean;
  predAt: PredAt;
  seriesOf: (playerId: number) => XpByEvent | undefined;
}

export async function loadEngineContext(client: SupabaseClient): Promise<EngineContext> {
  const { data: gw, error: gwError } = await client
    .from("gameweeks")
    .select("season, id")
    .eq("is_next", true)
    .limit(1)
    .maybeSingle();
  if (gwError) throw new Error(gwError.message);
  if (!gw) throw new Error("No upcoming gameweek found.");
  const season = gw.season as string;
  const nextEvent = gw.id as number;

  const [playersRes, teamsRes, typesRes, settingsRes, xpRes, fixturesRes, chipsRes, seriesRows] =
    await Promise.all([
      client
        .from("players")
        .select(
          "id, code, web_name, first_name, second_name, known_name, team_id, element_type, now_cost, selected_by_percent, points_per_game, status, news, chance_of_playing_next_round, penalties_order",
        )
        .eq("season", season)
        .limit(1000),
      client.from("teams").select("id, short_name").eq("season", season),
      client.from("element_types").select("id, squad_select").eq("season", season),
      client
        .from("game_settings")
        .select("key, value")
        .eq("season", season)
        .in("key", ["squad_total_spend", "squad_team_limit", "squad_squadsize"]),
      client
        .from("player_xp_horizons")
        .select("player_id, xp_1, xp_3, xp_5, xp_8, xp_19, xp_total, first_event, last_event")
        .eq("season", season)
        .limit(1000),
      client
        .from("fixtures")
        .select("event, team_h, team_a, team_h_difficulty, team_a_difficulty")
        .eq("season", season)
        .gte("event", nextEvent)
        .order("event"),
      client.from("chip_definitions").select("name, chip_type, start_event, stop_event").eq("season", season),
      loadPredictionSeries(season, nextEvent),
    ]);
  if (playersRes.error) throw new Error(playersRes.error.message);
  if (teamsRes.error) throw new Error(teamsRes.error.message);

  const chipDefinitions: ChipDefinitionRow[] = (chipsRes.data ?? []).map((r) => ({
    name: r.name as string,
    startEvent: r.start_event as number,
    stopEvent: r.stop_event as number | null,
  }));

  const wcWindows = chipDefinitions.filter((w) => w.name === "wildcard");
  const open = wcWindows.some((w) => w.startEvent <= nextEvent && nextEvent <= (w.stopEvent ?? 38));
  const nextOpen = wcWindows
    .map((w) => w.startEvent)
    .filter((start) => start > nextEvent)
    .sort((a, b) => a - b)[0];
  const wildcardWindow = {
    available: open,
    reason: open
      ? null
      : nextOpen !== undefined
        ? `Wildcard opens GW${nextOpen}, FPL doesn't allow it before then.`
        : "No wildcard window covers this gameweek",
  };

  const seriesById = new Map<number, XpByEvent>();
  const predsByPlayer = new Map<number, Map<number, EventPrediction>>();
  for (const r of seriesRows) {
    let byEvent = seriesById.get(r.playerId);
    if (!byEvent) seriesById.set(r.playerId, (byEvent = new Map()));
    byEvent.set(r.event, Number(r.xp ?? 0));
    let predByEvent = predsByPlayer.get(r.playerId);
    if (!predByEvent) predsByPlayer.set(r.playerId, (predByEvent = new Map()));
    predByEvent.set(r.event, {
      expectedMinutes: r.expectedMinutes,
      startProbability: r.startProbability,
      appearanceProbability: r.appearanceProbability,
      availability: r.availability,
      fdr: r.fdr,
      xp: r.xp,
    });
  }

  const teamShort = new Map((teamsRes.data ?? []).map((t) => [t.id as number, t.short_name as string]));

  const settings = new Map((settingsRes.data ?? []).map((s) => [s.key as string, Number(s.value)]));
  const quota: Record<number, number> = {};
  for (const t of typesRes.data ?? []) quota[t.id as number] = Number(t.squad_select ?? 0);
  const rules: SquadRules = {
    totalSpend: settings.get("squad_total_spend") ?? DEFAULT_RULES.totalSpend,
    teamLimit: settings.get("squad_team_limit") ?? DEFAULT_RULES.teamLimit,
    squadSize: settings.get("squad_squadsize") ?? DEFAULT_RULES.squadSize,
    positionQuota: Object.keys(quota).length > 0 ? quota : DEFAULT_RULES.positionQuota,
  };

  const fdrRuns = new Map<number, number[]>();
  const fixtureSlots = new Map<number, number>();
  const clubsByEvent = new Map<number, Set<number>>();
  for (const f of fixturesRes.data ?? []) {
    const push = (teamId: number, fdr: number) => {
      const list = fdrRuns.get(teamId);
      if (list) list.push(fdr);
      else fdrRuns.set(teamId, [fdr]);
    };
    push(f.team_h as number, (f.team_h_difficulty as number | null) ?? 3);
    push(f.team_a as number, (f.team_a_difficulty as number | null) ?? 3);
    const e = f.event as number | null;
    if (e === null) continue;
    fixtureSlots.set(e, (fixtureSlots.get(e) ?? 0) + 1);
    let s = clubsByEvent.get(e);
    if (!s) clubsByEvent.set(e, (s = new Set()));
    s.add(f.team_h as number);
    s.add(f.team_a as number);
  }
  const fixturesPerEvent = new Map<number, EventFixtureCounts>();
  for (const [e, slots] of fixtureSlots) {
    fixturesPerEvent.set(e, { fixtureSlots: slots, distinctClubs: clubsByEvent.get(e)?.size ?? 0 });
  }

  interface XpRow {
    player_id: number;
    xp_1: number | null;
    xp_3: number | null;
    xp_5: number | null;
    xp_8: number | null;
    xp_19: number | null;
    xp_total: number | null;
  }
  const xpById = new Map((xpRes.data ?? []).map((r) => [r.player_id as number, r as unknown as XpRow]));
  // first_event/last_event are constant across every row for one season and model version.
  const first = (xpRes.data ?? [])[0] as { first_event: number | null; last_event: number | null } | undefined;
  const seasonWindow =
    first?.first_event != null && first?.last_event != null
      ? first.last_event - first.first_event + 1
      : FALLBACK_SEASON_WINDOW;

  const rows = (playersRes.data ?? []) as PlayerRow[];
  const rowById = new Map(rows.map((p) => [p.id, p]));
  const scoredById = new Map<number, ScoredPlayer>();
  for (const p of rows) {
    const x = xpById.get(p.id);
    const pred = predsByPlayer.get(p.id)?.get(nextEvent);
    scoredById.set(p.id, {
      id: p.id,
      webName: p.web_name,
      elementType: p.element_type,
      teamId: p.team_id,
      teamShort: teamShort.get(p.team_id) ?? null,
      price: p.now_cost ?? 0,
      ownership: p.selected_by_percent,
      pointsPerGame: p.points_per_game,
      xp: {
        1: x?.xp_1 ?? null,
        3: x?.xp_3 ?? null,
        5: x?.xp_5 ?? null,
        8: x?.xp_8 ?? null,
        19: x?.xp_19 ?? null,
        season: x?.xp_total ?? null,
      },
      expectedMinutes: pred?.expectedMinutes ?? null,
      startProbability: pred?.startProbability ?? null,
      appearanceProbability: pred?.appearanceProbability ?? null,
      availability: availabilityFromStatus(p.status, p.chance_of_playing_next_round),
      fdrRun: fdrRuns.get(p.team_id) ?? [],
    });
  }

  return {
    season,
    nextEvent,
    // Read straight from the horizons row, as components/chip-timing.tsx does.
    // app/transfers/page.tsx derives it as nextEvent + seasonWindow - 1, which
    // overshoots by one (GW39) while player_xp_horizons.first_event lags the
    // next gameweek, so the two pages can disagree on the window's last event.
    lastEvent: first?.last_event ?? nextEvent + seasonWindow - 1,
    seasonWindow,
    rules,
    rowById,
    scoredById,
    pool: [...scoredById.values()],
    seriesById,
    chipDefinitions,
    wildcardWindow,
    fixturesPerEvent,
    teamShort,
    lookup: (id) => {
      const p = rowById.get(id);
      if (!p) return undefined;
      return {
        id: p.id,
        elementType: p.element_type,
        teamId: p.team_id,
        nowCost: p.now_cost ?? 0,
        webName: p.web_name,
      };
    },
    xpOf: (id) => {
      const r = xpById.get(id);
      if (!r) return undefined;
      return { xp1: r.xp_1, xp3: r.xp_3, xp5: r.xp_5, xp8: r.xp_8, xp19: r.xp_19, xpSeason: r.xp_total };
    },
    availabilityOf: (id) => scoredById.get(id)?.availability ?? 0,
    isPenaltyTaker: (id) => rowById.get(id)?.penalties_order === 1,
    predAt: (playerId, event) => predsByPlayer.get(playerId)?.get(event),
    seriesOf: (id) => seriesById.get(id),
  };
}
