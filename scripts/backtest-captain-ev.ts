// TKT-002 / DSI-218 — Captain EV Backtest.
//
// Compares the current `captainScore` heuristic in `lib/lineup.ts` against
// the candidate Expected Value rule:
//
//   EV(c, v) = xP_c + P(c no-show) * xP_v
//            = xP_c + (1 - playProbability(c)) * xP_v
//
// on identical starting XIs, across two suites:
//   Suite A: Walk-forward across 2023-24, 2024-25, 2025-26, and 2026-27 (GW1-15)
//            using `supabase/functions/_shared/xp-model.ts` + `lib/fdr-derived.ts`.
//   Suite B: Real 2026-27 manager squads from `manager_picks` (12 entries, GW2-15)
//            scored against actual pre-deadline `player_prediction_archive` rows.
//
// Also tests whether adding a penalty-taker bonus term `w * isPenaltyTaker` to
// EV(c, v) improves realised captain points on 2026-27 (where `players.penalties_order`
// is available).
//
// Usage:
//   npx tsx --env-file=.env.local scripts/backtest-captain-ev.ts

import {
  CAPTAIN_WEIGHTS,
  optimiseLineup,
  playProbability,
  type LineupCandidate,
} from "../lib/lineup.ts";
import {
  DEFAULT_PRIOR_GAMES,
  fdrForEvent,
  resultsFromGameweekStats,
} from "../lib/fdr-derived.ts";
import { mean } from "../lib/stats.ts";
import {
  deriveDcEligibleSeasons,
  deriveRates,
  fitAssistsPerXa,
  MODEL_PARAMS,
  MODEL_VERSION,
  predict,
  type ModelParams,
  type PlayerInput,
  type ScoringRules,
  type SeasonRow,
} from "../supabase/functions/_shared/xp-model.ts";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY not set — pass --env-file=.env.local");
}

async function fetchAll<T>(
  table: string,
  select: string,
  extra = "",
  order = "",
): Promise<T[]> {
  if (!order) throw new Error(`fetchAll(${table}): an explicit unique 'order' is required`);
  const out: T[] = [];
  let from = 0;
  for (;;) {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/${table}?select=${encodeURIComponent(select)}${extra}` +
        `&order=${encodeURIComponent(order)}&limit=1000&offset=${from}`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } },
    );
    if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${await res.text()}`);
    const rows = (await res.json()) as T[];
    out.push(...rows);
    if (rows.length < 1000) break;
    from += 1000;
  }
  return out;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const ARCHIVE_POSITION_TO_ELEMENT_TYPE: Record<string, number> = {
  GK: 1,
  GKP: 1,
  DEF: 2,
  MID: 3,
  FWD: 4,
};

interface PlayerRow {
  id: number;
  code: number;
  web_name: string | null;
  element_type: number;
  penalties_order: number | null;
}
interface ElementTypeRow {
  id: number;
  singular_name_short: string;
}
interface ScoringRow {
  stat: string;
  position: string;
  value: number;
}
interface GwTruthRow {
  season: string;
  player_id: number;
  player_code: number;
  event: number | null;
  fixture: number;
  opponent_team: number | null;
  was_home: boolean | null;
  minutes: number | null;
  total_points: number | null;
  team_h_score: number | null;
  team_a_score: number | null;
}
interface ArchivePredRow {
  event: number;
  player_id: number;
  fixture: number;
  fdr: number | null;
  expected_minutes: number | null;
  start_probability: number | null;
  appearance_probability: number | null;
  availability: number | null;
  xp: number | null;
  deadline_time: string | null;
  captured_at: string;
}
interface ManagerPickRow {
  entry_id: number;
  event: number;
  position: number;
  element: number;
  is_captain: boolean;
  is_vice_captain: boolean;
}

function buildScoring(rows: ScoringRow[]): ScoringRules {
  const table = new Map<string, number>();
  for (const r of rows) table.set(`${r.stat}:${r.position}`, Number(r.value));
  return { get: (stat, position) => table.get(`${stat}:${position}`) ?? table.get(`${stat}:ALL`) ?? 0 };
}

async function positionsForSeason(
  season: string,
  fallback: Map<number, number>,
): Promise<Map<number, number>> {
  const rows = await fetchAll<{ player_code: number; position: string | null }>(
    "player_gameweek_stats",
    "player_code,position:raw->>position",
    `&season=eq.${season}`,
    "player_code,fixture",
  );
  const byCode = new Map<number, number>();
  for (const r of rows) {
    const id = r.position ? ARCHIVE_POSITION_TO_ELEMENT_TYPE[r.position] : undefined;
    if (id !== undefined) byCode.set(r.player_code, id);
  }
  for (const r of rows) {
    if (byCode.has(r.player_code)) continue;
    const id = fallback.get(r.player_code);
    if (id !== undefined) byCode.set(r.player_code, id);
  }
  return byCode;
}

// ------------------------------------------------------------------ Captain rules

interface CaptainDecision {
  captainId: number;
  viceId: number;
}

/** Exact replica of `captainScore` in `lib/lineup.ts` (which is module-private). */
function currentCaptainScore(c: LineupCandidate, maxXp: number): number {
  const xpNorm = maxXp > 0 ? clamp((c.xp ?? 0) / maxXp, 0, 1) : 0;
  const fixture = c.fdr === null ? 0.5 : clamp((5 - c.fdr) / 4, 0, 1);
  const minutes = c.startProbability ?? playProbability(c);
  const penalty = c.isPenaltyTaker ? 1 : 0;
  return (
    CAPTAIN_WEIGHTS.xp * xpNorm +
    CAPTAIN_WEIGHTS.fixture * fixture +
    CAPTAIN_WEIGHTS.minutes * minutes +
    CAPTAIN_WEIGHTS.penalty * penalty -
    CAPTAIN_WEIGHTS.riskPenalty * (1 - c.availability)
  );
}

function pickCurrent(xi: LineupCandidate[]): CaptainDecision {
  const maxXp = Math.max(0, ...xi.map((c) => c.xp ?? 0));
  const ranked = [...xi].sort((a, b) => currentCaptainScore(b, maxXp) - currentCaptainScore(a, maxXp));
  return { captainId: ranked[0].playerId, viceId: ranked[1].playerId };
}

function pickEvPair(xi: LineupCandidate[], penaltyWeight = 0): CaptainDecision {
  let bestScore = -Infinity;
  let best: CaptainDecision = { captainId: xi[0].playerId, viceId: xi[1].playerId };
  for (const c of xi) {
    const xpC = c.xp ?? 0;
    const pNoShow = 1 - playProbability(c);
    const penBonus = penaltyWeight * (c.isPenaltyTaker ? 1 : 0);
    for (const v of xi) {
      if (v.playerId === c.playerId) continue;
      const xpV = v.xp ?? 0;
      const ev = xpC + pNoShow * xpV + penBonus;
      if (ev > bestScore) {
        bestScore = ev;
        best = { captainId: c.playerId, viceId: v.playerId };
      }
    }
  }
  return best;
}

function pickMaxXp(xi: LineupCandidate[]): CaptainDecision {
  const ranked = [...xi].sort((a, b) => (b.xp ?? 0) - (a.xp ?? 0));
  return { captainId: ranked[0].playerId, viceId: ranked[1].playerId };
}

// ------------------------------------------------------------------ Scoring & reporting

interface TruthStat {
  points: number;
  minutes: number;
}

function realisedArmbandPoints(
  decision: CaptainDecision,
  truthByPlayer: Map<number, TruthStat>,
): { points: number; handedOver: boolean } {
  const cap = truthByPlayer.get(decision.captainId) ?? { points: 0, minutes: 0 };
  if (cap.minutes > 0) return { points: cap.points, handedOver: false };
  const vice = truthByPlayer.get(decision.viceId) ?? { points: 0, minutes: 0 };
  if (vice.minutes > 0) return { points: vice.points, handedOver: true };
  return { points: 0, handedOver: false };
}

interface RuleOutcome {
  rule: string;
  squads: number;
  totalArmbandPts: number;
  meanArmbandPts: number;
  handovers: number;
}

interface PairComparison {
  label: string;
  squads: number;
  currentTotal: number;
  currentMean: number;
  evTotal: number;
  evMean: number;
  deltaTotal: number;
  deltaMean: number;
  disagreements: number;
  evWins: number;
  ties: number;
  currentWins: number;
  currentHandovers: number;
  evHandovers: number;
  maxXpMean: number;
  penaltyArms?: { weight: number; mean: number; total: number; deltaVsEv: number; deltaVsCurrent: number }[];
}

function evaluateSuite(
  label: string,
  cases: { xi: LineupCandidate[]; truth: Map<number, TruthStat> }[],
  includePenaltySweep: boolean,
): PairComparison {
  let currentTotal = 0;
  let evTotal = 0;
  let maxXpTotal = 0;
  let disagreements = 0;
  let evWins = 0;
  let ties = 0;
  let currentWins = 0;
  let currentHandovers = 0;
  let evHandovers = 0;

  const penWeights = [0.1, 0.25, 0.5];
  const penTotals = penWeights.map(() => 0);

  for (const { xi, truth } of cases) {
    const dCur = pickCurrent(xi);
    const dEv = pickEvPair(xi, 0);
    const dMax = pickMaxXp(xi);

    const rCur = realisedArmbandPoints(dCur, truth);
    const rEv = realisedArmbandPoints(dEv, truth);
    const rMax = realisedArmbandPoints(dMax, truth);

    currentTotal += rCur.points;
    evTotal += rEv.points;
    maxXpTotal += rMax.points;
    if (rCur.handedOver) currentHandovers++;
    if (rEv.handedOver) evHandovers++;

    if (dCur.captainId !== dEv.captainId || dCur.viceId !== dEv.viceId) {
      disagreements++;
      if (rEv.points > rCur.points) evWins++;
      else if (rEv.points < rCur.points) currentWins++;
      else ties++;
    }

    if (includePenaltySweep) {
      penWeights.forEach((w, idx) => {
        const dPen = pickEvPair(xi, w);
        penTotals[idx] += realisedArmbandPoints(dPen, truth).points;
      });
    }
  }

  const n = cases.length;
  return {
    label,
    squads: n,
    currentTotal,
    currentMean: n > 0 ? currentTotal / n : 0,
    evTotal,
    evMean: n > 0 ? evTotal / n : 0,
    deltaTotal: evTotal - currentTotal,
    deltaMean: n > 0 ? (evTotal - currentTotal) / n : 0,
    disagreements,
    evWins,
    ties,
    currentWins,
    currentHandovers,
    evHandovers,
    maxXpMean: n > 0 ? maxXpTotal / n : 0,
    penaltyArms: includePenaltySweep
      ? penWeights.map((w, idx) => ({
          weight: w,
          total: penTotals[idx],
          mean: n > 0 ? penTotals[idx] / n : 0,
          deltaVsEv: n > 0 ? (penTotals[idx] - evTotal) / n : 0,
          deltaVsCurrent: n > 0 ? (penTotals[idx] - currentTotal) / n : 0,
        }))
      : undefined,
  };
}

// ------------------------------------------------------------------ Deterministic squad sampler

function buildSeededSquads(pool: LineupCandidate[], count: number, seedInit: number): LineupCandidate[][] {
  // Pool is sorted by xP descending; restrict to top 120 realistic assets (ensuring GKs exist)
  const gks = pool.filter((p) => p.elementType === 1).slice(0, 12);
  const defs = pool.filter((p) => p.elementType === 2).slice(0, 35);
  const mids = pool.filter((p) => p.elementType === 3).slice(0, 40);
  const fwds = pool.filter((p) => p.elementType === 4).slice(0, 25);

  if (gks.length < 2 || defs.length < 5 || mids.length < 5 || fwds.length < 3) return [];

  const squads: LineupCandidate[][] = [];
  // Squad 0: pure top-xP legal 15-man squad (2 GK, 5 DEF, 5 MID, 3 FWD)
  squads.push([...gks.slice(0, 2), ...defs.slice(0, 5), ...mids.slice(0, 5), ...fwds.slice(0, 3)]);

  let seed = seedInit;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const sampleK = <T>(arr: T[], k: number): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, k);
  };

  for (let s = 0; s < count; s++) {
    squads.push([...sampleK(gks, 2), ...sampleK(defs, 5), ...sampleK(mids, 5), ...sampleK(fwds, 3)]);
  }
  return squads;
}

// ------------------------------------------------------------------ Main

async function main() {
  console.error("Loading reference tables...");
  const [players, elementTypes, scoringRows, seasonHistory] = await Promise.all([
    fetchAll<PlayerRow>("players", "id,code,web_name,element_type,penalties_order", "", "id"),
    fetchAll<ElementTypeRow>("element_types", "id,singular_name_short", "", "id"),
    fetchAll<ScoringRow>("scoring_rules", "stat,position,value", "&season=eq.2026-27", "stat,position"),
    fetchAll<SeasonRow & { player_code: number; start_cost: number | null; assists: number | null }>(
      "player_season_history",
      "player_code,season_name,minutes,starts,expected_goals,expected_assists,expected_goals_conceded,clean_sheets,bonus,saves,defensive_contribution,yellow_cards,start_cost,assists",
      "",
      "player_code,season_name",
    ),
  ]);

  const positionByCodeToday = new Map(players.map((p) => [p.code, p.element_type]));
  const penOrderByCodeToday = new Map(players.map((p) => [p.code, p.penalties_order]));
  const playerById = new Map(players.map((p) => [p.id, p]));
  const positionCode = new Map(elementTypes.map((t) => [t.id, t.singular_name_short]));
  const scoring = buildScoring(scoringRows);
  const dcEligibleSeasons = deriveDcEligibleSeasons(seasonHistory);

  const historyByCode = new Map<number, (SeasonRow & { player_code: number })[]>();
  for (const row of seasonHistory) {
    const list = historyByCode.get(row.player_code);
    if (list) list.push(row);
    else historyByCode.set(row.player_code, [row]);
  }

  console.error(
    `Input fingerprint: players=${players.length} seasonHistory=${seasonHistory.length} modelVersion=${MODEL_VERSION}`,
  );

  // =========================================================================
  // Suite A: Walk-forward across 2023-24, 2024-25, 2025-26, and 2026-27
  // =========================================================================
  const targets = [
    { archiveSeason: "2023-24", slashSeason: "2023/24" },
    { archiveSeason: "2024-25", slashSeason: "2024/25" },
    { archiveSeason: "2025-26", slashSeason: "2025/26" },
    { archiveSeason: "2026-27", slashSeason: "2026/27" },
  ];

  const suiteAResults: PairComparison[] = [];
  const allArchiveCases: { xi: LineupCandidate[]; truth: Map<number, TruthStat> }[] = [];

  for (const { archiveSeason, slashSeason } of targets) {
    console.error(`\n=== Suite A: ${archiveSeason} ===`);
    const positionByCode = await positionsForSeason(archiveSeason, positionByCodeToday);
    const truthRows = await fetchAll<GwTruthRow>(
      "player_gameweek_stats",
      "season,player_id,player_code,event,fixture,opponent_team,was_home,minutes,total_points,team_h_score,team_a_score",
      `&season=eq.${archiveSeason}`,
      "player_code,fixture",
    );

    const seasonResults = resultsFromGameweekStats(truthRows);
    const fdrCache = new Map<number, Map<string, number>>();
    const fdrTableFor = (ev: number) => {
      let t = fdrCache.get(ev);
      if (!t) {
        t = fdrForEvent(seasonResults, ev, DEFAULT_PRIOR_GAMES);
        fdrCache.set(ev, t);
      }
      return t;
    };

    const ratesByCode = new Map<number, ReturnType<typeof deriveRates>>();
    for (const [code, rows] of historyByCode) {
      const priorRows = rows.filter((r) => r.season_name < slashSeason);
      if (priorRows.length === 0) continue;
      ratesByCode.set(code, deriveRates(priorRows, dcEligibleSeasons));
    }

    const priorAssistRows = seasonHistory.flatMap((h) => {
      const positionId = positionByCodeToday.get(h.player_code);
      return h.season_name < slashSeason && positionId !== undefined ? [{ ...h, positionId }] : [];
    });
    const seasonParams: ModelParams = {
      ...MODEL_PARAMS,
      assistsPerXa: fitAssistsPerXa(priorAssistRows),
      dcDispersion:
        archiveSeason >= "2026-27"
          ? MODEL_PARAMS.dcDispersion
          : { 1: null, 2: null, 3: null, 4: null },
    };

    // Group truth rows by event
    const eventsMap = new Map<number, GwTruthRow[]>();
    for (const r of truthRows) {
      if (r.event === null) continue;
      const list = eventsMap.get(r.event);
      if (list) list.push(r);
      else eventsMap.set(r.event, [r]);
    }

    const seasonCases: { xi: LineupCandidate[]; truth: Map<number, TruthStat> }[] = [];
    const sortedEvents = [...eventsMap.keys()].sort((a, b) => a - b);

    for (const ev of sortedEvents) {
      const evRows = eventsMap.get(ev)!;
      const fdrTable = fdrTableFor(ev);

      // Group fixtures by player_code for this event (handles DGWs)
      const byCode = new Map<number, GwTruthRow[]>();
      for (const r of evRows) {
        const list = byCode.get(r.player_code);
        if (list) list.push(r);
        else byCode.set(r.player_code, [r]);
      }

      const candidates: LineupCandidate[] = [];
      const truthByPlayer = new Map<number, TruthStat>();

      for (const [code, rows] of byCode) {
        const rates = ratesByCode.get(code);
        if (!rates || rates.weightedMinutes < 1200) continue;
        const positionId = positionByCode.get(code);
        if (!positionId) continue;
        const posCode = positionCode.get(positionId) ?? "MID";
        const playerInput: PlayerInput = { positionId, positionCode: posCode, status: "a", chanceNextRound: null };

        let totalXp = 0;
        let totalExpMins = 0;
        let noAppearProb = 1;
        let noStartProb = 1;
        let fdrSum = 0;
        let fdrCount = 0;

        for (const r of rows) {
          const key = r.opponent_team !== null ? `${r.opponent_team}:${r.was_home ? "A" : "H"}` : "";
          const derivedFdr = (key ? fdrTable.get(key) : undefined) ?? 3;
          const pred = predict(
            playerInput,
            rates,
            { fdr: derivedFdr, isHome: r.was_home ?? true },
            scoring,
            seasonParams,
          );
          totalXp += pred.xp;
          totalExpMins += pred.expectedMinutes;
          noAppearProb *= 1 - pred.appearanceProbability;
          noStartProb *= 1 - pred.startProbability;
          fdrSum += derivedFdr;
          fdrCount++;
        }

        const isPenaltyTaker =
          archiveSeason === "2026-27" ? penOrderByCodeToday.get(code) === 1 : false;

        candidates.push({
          playerId: code, // unique per player in archive
          elementType: positionId,
          webName: `#${code}`,
          xp: totalXp,
          expectedMinutes: totalExpMins,
          startProbability: 1 - noStartProb,
          appearanceProbability: 1 - noAppearProb,
          availability: 1,
          fdr: fdrCount > 0 ? fdrSum / fdrCount : 3,
          opponent: null,
          isPenaltyTaker,
        });

        truthByPlayer.set(code, {
          points: rows.reduce((s, r) => s + (r.total_points ?? 0), 0),
          minutes: rows.reduce((s, r) => s + (r.minutes ?? 0), 0),
        });
      }

      candidates.sort((a, b) => (b.xp ?? 0) - (a.xp ?? 0));
      const squads = buildSeededSquads(candidates, 25, 202600 + ev * 31 + archiveSeason.charCodeAt(3));
      const byId = new Map(candidates.map((c) => [c.playerId, c]));

      for (const sq of squads) {
        const res = optimiseLineup(sq);
        if (!res) continue;
        const xi = res.starters.map((id) => byId.get(id)!).filter(Boolean);
        if (xi.length < 2) continue;
        seasonCases.push({ xi, truth: truthByPlayer });
      }
    }

    const res = evaluateSuite(`Suite A: ${archiveSeason}`, seasonCases, archiveSeason === "2026-27");
    suiteAResults.push(res);
    allArchiveCases.push(...seasonCases);
  }

  const suiteAAll = evaluateSuite("Suite A: ALL (2023-24..2026-27)", allArchiveCases, false);

  // =========================================================================
  // Suite B: Real 2026-27 manager squads from manager_picks (GW2-15)
  //          scored with actual pre-deadline player_prediction_archive
  // =========================================================================
  console.error("\n=== Suite B: 2026-27 Real Manager Squads (GW2-15) ===");
  const [archivePreds, managerPicks, truth2627] = await Promise.all([
    fetchAll<ArchivePredRow>(
      "player_prediction_archive",
      "event,player_id,fixture,fdr,expected_minutes,start_probability,appearance_probability,availability,xp,deadline_time,captured_at",
      "&season=eq.2026-27&event=lte.15",
      "event,player_id,fixture,captured_at",
    ),
    fetchAll<ManagerPickRow>(
      "manager_picks",
      "entry_id,event,position,element,is_captain,is_vice_captain",
      "&season=eq.2026-27&event=gte.2&event=lte.15",
      "entry_id,event,position",
    ),
    fetchAll<{ player_id: number; event: number; fixture: number; minutes: number | null; total_points: number | null }>(
      "player_gameweek_stats",
      "player_id,event,fixture,minutes,total_points",
      "&season=eq.2026-27&event=gte.2&event=lte.15",
      "player_id,fixture",
    ),
  ]);

  console.error(
    `Suite B rows: archivePreds=${archivePreds.length} managerPicks=${managerPicks.length} truth2627=${truth2627.length}`,
  );

  // Deduplicate archive predictions: latest captured_at per (event, player_id, fixture)
  const dedupPred = new Map<string, ArchivePredRow>();
  for (const r of archivePreds) {
    const k = `${r.event}:${r.player_id}:${r.fixture}`;
    const prev = dedupPred.get(k);
    if (!prev || r.captured_at > prev.captured_at) dedupPred.set(k, r);
  }

  // Verify every chosen row was captured strictly before that gameweek's deadline_time
  let missingDeadline = 0;
  let afterDeadline = 0;
  for (const r of dedupPred.values()) {
    if (r.deadline_time === null) {
      missingDeadline++;
    } else if (new Date(r.captured_at).getTime() > new Date(r.deadline_time).getTime()) {
      afterDeadline++;
    }
  }
  const deadlineCheck = {
    checkedRows: dedupPred.size,
    missingDeadline,
    afterDeadline,
  };
  console.error(`Suite B deadlineCheck: ${JSON.stringify(deadlineCheck)}`);

  // Aggregate across fixtures per (event, player_id)
  interface AggPred {
    xp: number;
    expectedMinutes: number;
    noAppearProb: number;
    noStartProb: number;
    fdrSum: number;
    fdrCount: number;
    availability: number;
  }
  const predByEventPlayer = new Map<string, AggPred>();
  for (const r of dedupPred.values()) {
    const k = `${r.event}:${r.player_id}`;
    const acc = predByEventPlayer.get(k) ?? {
      xp: 0,
      expectedMinutes: 0,
      noAppearProb: 1,
      noStartProb: 1,
      fdrSum: 0,
      fdrCount: 0,
      availability: 1,
    };
    acc.xp += Number(r.xp ?? 0);
    acc.expectedMinutes += Number(r.expected_minutes ?? 0);
    const appP = r.appearance_probability !== null ? Number(r.appearance_probability) : clamp(Number(r.expected_minutes ?? 0) / 72, 0, 1);
    const startP = r.start_probability !== null ? Number(r.start_probability) : appP;
    acc.noAppearProb *= 1 - clamp(appP, 0, 1);
    acc.noStartProb *= 1 - clamp(startP, 0, 1);
    if (r.fdr !== null) {
      acc.fdrSum += Number(r.fdr);
      acc.fdrCount += 1;
    }
    if (r.availability !== null) acc.availability = Math.min(acc.availability, Number(r.availability));
    predByEventPlayer.set(k, acc);
  }

  // Aggregate truth by (event, player_id)
  const truthByEvent = new Map<number, Map<number, TruthStat>>();
  for (const r of truth2627) {
    let m = truthByEvent.get(r.event);
    if (!m) {
      m = new Map();
      truthByEvent.set(r.event, m);
    }
    const prev = m.get(r.player_id) ?? { points: 0, minutes: 0 };
    prev.points += r.total_points ?? 0;
    prev.minutes += r.minutes ?? 0;
    m.set(r.player_id, prev);
  }

  // Group all 15 picks by (entry_id, event); XI uses position <= 11, while
  // human captain/vice lookup reads all 15 positions (e.g. when FPL moves a
  // 0-minute captain onto the bench in final picks).
  const picksBySquad = new Map<string, ManagerPickRow[]>();
  for (const p of managerPicks) {
    const k = `${p.entry_id}:${p.event}`;
    const list = picksBySquad.get(k);
    if (list) list.push(p);
    else picksBySquad.set(k, [p]);
  }

  const suiteBCases: { xi: LineupCandidate[]; truth: Map<number, TruthStat> }[] = [];
  let humanTotal = 0;
  let humanArmbandOutsideXi = 0;
  let skippedSquads = 0;

  for (const picks of picksBySquad.values()) {
    const ev = picks[0].event;
    const truthMap = truthByEvent.get(ev) ?? new Map<number, TruthStat>();
    const starters = picks.filter((p) => p.position <= 11);
    const xi: LineupCandidate[] = [];
    let missingPred = false;

    for (const p of starters) {
      const pred = predByEventPlayer.get(`${ev}:${p.element}`);
      const meta = playerById.get(p.element);
      if (!pred || !meta) {
        missingPred = true;
        break;
      }
      xi.push({
        playerId: p.element,
        elementType: meta.element_type,
        webName: meta.web_name ?? `#${p.element}`,
        xp: pred.xp,
        expectedMinutes: pred.expectedMinutes,
        startProbability: 1 - pred.noStartProb,
        appearanceProbability: 1 - pred.noAppearProb,
        availability: pred.availability,
        fdr: pred.fdrCount > 0 ? pred.fdrSum / pred.fdrCount : null,
        opponent: null,
        isPenaltyTaker: meta.penalties_order === 1,
      });
    }

    if (missingPred || xi.length < 2) {
      skippedSquads++;
      continue;
    }

    const cap = picks.find((p) => p.is_captain);
    const vice = picks.find((p) => p.is_vice_captain);
    if ((cap && cap.position > 11) || (vice && vice.position > 11)) {
      humanArmbandOutsideXi++;
    }
    if (cap && vice) {
      humanTotal += realisedArmbandPoints({ captainId: cap.element, viceId: vice.element }, truthMap).points;
    }

    suiteBCases.push({ xi, truth: truthMap });
  }

  console.error(
    `Suite B evaluated=${suiteBCases.length} skipped=${skippedSquads} humanArmbandOutsideXi=${humanArmbandOutsideXi}`,
  );
  const suiteBRes = evaluateSuite("Suite B: 2026-27 Real Squads (GW2-15)", suiteBCases, true);

  const output = {
    suiteA: [...suiteAResults, suiteAAll],
    suiteB: {
      ...suiteBRes,
      deadlineCheck,
      skippedSquads,
      humanArmbandOutsideXi,
      humanTotal,
      humanMean: suiteBCases.length > 0 ? humanTotal / suiteBCases.length : 0,
    },
  };
  console.log(JSON.stringify(output, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
