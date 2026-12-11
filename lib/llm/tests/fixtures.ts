// A small, deterministic stand-in for the database, built from the same plain types the real loader
// (lib/engine-context.ts) fills. It lets the real tools and the real engines run in Node, so a test can look at
// what an engine actually returns and not at a hand-written guess of it.
//
// Not a test file (no .test.ts suffix), so `npm run test:llm` does not run it on its own.
//
// What it contains: 10 clubs x 9 players (1 GKP, 3 DEF, 3 MID, 2 FWD) = 90 players; projections for GW15-38;
// the four chips with two half-season windows each; and a 15-man squad chosen from the weakest players so that
// better, similarly priced players exist outside it and the planner has a real move to find.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChipDefinitionRow, EventPrediction } from "../../chip-plan";
import type { EngineContext, PlayerRow } from "../../engine-context";
import type { NewsRow } from "../../news-feed";
import { availabilityFromStatus, type ScoredPlayer } from "../../scoring";
import { addPlayer, DEFAULT_RULES, emptyTeamState, setCaptain, setViceCaptain, type HorizonXp, type TeamState, type XpByEvent } from "../../team-state";

export const NEXT_EVENT = 15;
export const LAST_EVENT = 38;
export const SEASON = "2026-27";

const CLUBS = 10;
const SLOT_TYPE = [1, 2, 2, 2, 3, 3, 3, 4, 4]; // element_type per slot within a club
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
/** Letters only, four or more of them, unique: a name the chat's own name matching can find. */
const nameOf = (id: number) => `Plyr${LETTERS[Math.floor(id / 26)]}${LETTERS[id % 26]}`;

const quality = (id: number, type: number) => ({ 1: 3.2, 2: 3.6, 3: 4.4, 4: 4.8 })[type as 1 | 2 | 3 | 4]! + ((id * 7) % 11) / 10;
const priceOf = (id: number, type: number) =>
  type === 1 ? 40 + (id % 3) * 5 : type === 2 ? 40 + (id % 5) * 5 : type === 3 ? 50 + (id % 8) * 8 : 55 + (id % 7) * 10;

/** Model xP for one player in one gameweek. */
const xpAt = (id: number, type: number, event: number) => Math.round(quality(id, type) * (0.85 + 0.1 * ((id + event) % 4)) * 100) / 100;

/** The one player in the league who is a doubt, so news and availability code has something to show. */
export const DOUBT_ID = 5;

interface Stub {
  id: number;
  type: number;
  team: number;
}
const STUBS: Stub[] = [];
for (let t = 1; t <= CLUBS; t++) {
  for (let s = 0; s < SLOT_TYPE.length; s++) STUBS.push({ id: (t - 1) * SLOT_TYPE.length + s + 1, type: SLOT_TYPE[s], team: t });
}

export function buildContext(): EngineContext {
  const events = Array.from({ length: LAST_EVENT - NEXT_EVENT + 1 }, (_, i) => NEXT_EVENT + i);
  const teamShort = new Map(Array.from({ length: CLUBS }, (_, i) => [i + 1, `T${String(i + 1).padStart(2, "0")}`]));

  const rowById = new Map<number, PlayerRow>();
  const scoredById = new Map<number, ScoredPlayer>();
  const seriesById = new Map<number, XpByEvent>();
  const predsByPlayer = new Map<number, Map<number, EventPrediction>>();
  const horizons = new Map<number, HorizonXp>();

  for (const p of STUBS) {
    const doubt = p.id === DOUBT_ID;
    const row: PlayerRow = {
      id: p.id,
      code: 1000 + p.id,
      web_name: nameOf(p.id),
      first_name: "Stub",
      second_name: nameOf(p.id),
      known_name: null,
      team_id: p.team,
      element_type: p.type,
      now_cost: priceOf(p.id, p.type),
      selected_by_percent: 10,
      points_per_game: 3,
      status: doubt ? "d" : "a",
      news: doubt ? "Knock - 75% chance of playing" : "",
      chance_of_playing_next_round: doubt ? 75 : null,
      penalties_order: p.id % SLOT_TYPE.length === 7 ? 1 : null,
    };
    rowById.set(p.id, row);

    const availability = availabilityFromStatus(row.status, row.chance_of_playing_next_round);
    const series: XpByEvent = new Map();
    const preds = new Map<number, EventPrediction>();
    for (const e of events) {
      const xp = xpAt(p.id, p.type, e);
      series.set(e, xp);
      preds.set(e, { expectedMinutes: 80, startProbability: 0.9, appearanceProbability: 0.95, availability, fdr: 2 + ((p.id + e) % 3), xp });
    }
    seriesById.set(p.id, series);
    predsByPlayer.set(p.id, preds);

    const sum = (n: number) => events.slice(0, n).reduce((a, e) => a + (series.get(e) ?? 0), 0);
    const h: HorizonXp = { xp1: sum(1), xp3: sum(3), xp5: sum(5), xp8: sum(8), xp19: sum(19), xpSeason: sum(events.length) };
    horizons.set(p.id, h);

    scoredById.set(p.id, {
      id: p.id,
      webName: row.web_name,
      elementType: p.type,
      teamId: p.team,
      teamShort: teamShort.get(p.team) ?? null,
      price: row.now_cost ?? 0,
      ownership: 10,
      pointsPerGame: 3,
      xp: { 1: h.xp1, 3: h.xp3, 5: h.xp5, 8: h.xp8, 19: h.xp19, season: h.xpSeason },
      expectedMinutes: 80,
      startProbability: 0.9,
      appearanceProbability: 0.95,
      availability,
      fdrRun: events.slice(0, 6).map((e) => 2 + ((p.id + e) % 3)),
    });
  }

  const chipDefinitions: ChipDefinitionRow[] = ["bboost", "3xc", "freehit", "wildcard"].flatMap((name) => [
    { name, startEvent: name === "wildcard" ? 2 : 1, stopEvent: 19 },
    { name, startEvent: 20, stopEvent: 38 },
  ]);

  return {
    season: SEASON,
    nextEvent: NEXT_EVENT,
    lastEvent: LAST_EVENT,
    seasonWindow: events.length,
    rules: DEFAULT_RULES,
    rowById,
    scoredById,
    pool: [...scoredById.values()],
    seriesById,
    chipDefinitions,
    wildcardWindow: { available: true, reason: null },
    fixturesPerEvent: new Map(events.map((e) => [e, { fixtureSlots: CLUBS / 2, distinctClubs: CLUBS }])),
    teamShort,
    lookup: (id) => {
      const r = rowById.get(id);
      return r ? { id: r.id, elementType: r.element_type, teamId: r.team_id, nowCost: r.now_cost ?? 0, webName: r.web_name } : undefined;
    },
    xpOf: (id) => horizons.get(id),
    availabilityOf: (id) => scoredById.get(id)?.availability ?? 0,
    isPenaltyTaker: (id) => rowById.get(id)?.penalties_order === 1,
    predAt: (id, event) => predsByPlayer.get(id)?.get(event),
    seriesOf: (id) => seriesById.get(id),
  };
}

/**
 * A legal 15-man squad of the weakest players in each position (at most three per club, within budget), with the
 * best of them as captain and the next as vice. Built with the app's own emptyTeamState/addPlayer/setCaptain.
 */
export function buildTeam(ctx: EngineContext): TeamState {
  const quota = ctx.rules.positionQuota;
  const perClub = new Map<number, number>();
  const picked: number[] = [];
  for (const type of [1, 2, 3, 4]) {
    const weakest = STUBS.filter((p) => p.type === type).sort((a, b) => quality(a.id, type) - quality(b.id, type) || a.id - b.id);
    let n = 0;
    for (const p of weakest) {
      if (n >= quota[type]) break;
      if ((perClub.get(p.team) ?? 0) >= ctx.rules.teamLimit) continue;
      perClub.set(p.team, (perClub.get(p.team) ?? 0) + 1);
      picked.push(p.id);
      n++;
    }
  }

  let team = emptyTeamState(ctx.rules, "Stub squad");
  for (const id of picked) {
    const meta = ctx.lookup(id);
    if (!meta) throw new Error(`fixture: no player ${id}`);
    team = addPlayer(team, meta);
  }
  if (team.players.length !== ctx.rules.squadSize) throw new Error(`fixture: squad has ${team.players.length} players`);
  if ((team.bank ?? 0) < 0) throw new Error("fixture: squad is over budget");

  const byXp = [...picked].sort((a, b) => (ctx.xpOf(b)?.xp5 ?? 0) - (ctx.xpOf(a)?.xp5 ?? 0));
  return setViceCaptain(setCaptain(team, byXp[0]), byXp[1]);
}

/** Names the stub league's players, for tests that need one by position. */
export const stubName = nameOf;

// ------------------------------------------------------------------ Supabase

/** A news row that links to the given players with high confidence. */
export function newsRow(over: Partial<NewsRow> & { codes?: number[] } = {}): NewsRow {
  const { codes = [1000 + DOUBT_ID], ...rest } = over;
  return {
    id: 1,
    url: "https://example.test/a",
    title: "Stub player doubtful for the weekend",
    excerpt: "He picked up a knock in training.",
    author: null,
    published_at: new Date(Date.now() - 86_400_000).toISOString(),
    published_estimated: false,
    categories: ["team-news"],
    source_slug: "bbc-football",
    source_name: "BBC Sport",
    source_homepage: "https://example.test",
    source_category: "mainstream",
    entities: codes.map((c) => ({ season: SEASON, entity_type: "player" as const, entity_id: c, confidence: 0.95, matched_via: "full_name" as const })),
    ...rest,
  };
}

/**
 * Just enough of a Supabase client for get_news (a select chain on news_feed) and search_news (an edge function).
 * Anything else throws, so a tool that starts reading another table fails a test instead of passing quietly.
 */
export function fakeClient(opts: { news?: NewsRow[]; search?: { ok: boolean; error?: string; items?: unknown[] } | Error } = {}): SupabaseClient {
  const news = opts.news ?? [];
  const chain = {
    select: () => chain,
    gte: () => chain,
    order: () => chain,
    limit: async () => ({ data: news, error: null }),
  };
  return {
    from: (table: string) => {
      if (table !== "news_feed") throw new Error(`fixture: unexpected table ${table}`);
      return chain;
    },
    functions: {
      invoke: async (name: string) => {
        if (name !== "search-news") throw new Error(`fixture: unexpected function ${name}`);
        if (opts.search instanceof Error) return { data: null, error: opts.search };
        return { data: opts.search ?? { ok: true, items: [] }, error: null };
      },
    },
  } as unknown as SupabaseClient;
}
