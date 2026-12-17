---
author: antigravity
model: Gemini 4 Neon (Medium)
status: draft
reviewed_by: 
---

# Sprint — Captain EV Backtest (`TKT-002` / `DSI-218`)

**Verdict: No edge on the archive seasons (`−37` pts across `2023-24`..`2025-26`, `−58` pts / `−0.017` pts/GW across all of Suite A, with Suite A `2026-27` at `−0.054` / `−21` pts); a positive (`+0.400` pts/GW, `+56` pts) but small, correlated, unvalidated result on Suite B (`n = 140`, 10 managers across 14 correlated gameweeks). Penalty-taker term: unproven.**

This note reports the backtest of `lib/lineup.ts`'s current `captainScore` heuristic against the candidate Expected Value rule from `docs/sources/ml-model-audit.md`:

$$\text{EV}(c, v) = \text{xP}_c + P(\text{no-show}_c) \cdot \text{xP}_v = \text{xP}_c + (1 - \text{playProbability}(c)) \cdot \text{xP}_v$$

No changes were made to `lib/lineup.ts` or any scoring module.

---

## 1. Rules Compared (on Identical Starting XIs)

1. **`current`** (`lib/lineup.ts` `captainScore`):
   `0.556 * (xP / maxXp) + 0.222 * fixture + 0.167 * startProb + 0.056 * isPenaltyTaker - 0.15 * (1 - availability)`, with captain = rank 1, vice-captain = rank 2.
2. **`ev_pair`** (candidate rule):
   `argmax_{c != v in XI} [ xP_c + (1 - playProbability(c)) * xP_v ]`.
3. **`max_xp`** (reference):
   Captain = highest `xP` in XI, vice-captain = second-highest `xP`.
4. **`ev_pair + w * isPenaltyTaker`** (Stop Point #3 check on `2026-27` only):
   Tests `w ∈ {0.10, 0.25, 0.50}` added to `EV(c, v)` when `penalties_order === 1`. Note that `isPenaltyTaker = false` for `2023-24` through `2025-26`, so the penalty term has **no archive-season test**.

Realised armband points for every rule are scored with FPL's exact handover rule:
`minutes(c) > 0 ? points(c) : (minutes(v) > 0 ? points(v) : 0)`.

---

## 2. Suite A — Walk-Forward Archive + 2026-27 (GW1–15)

Each season is trained strictly on earlier seasons (`season_name < target`) using `deriveRates` + `predict` from `supabase/functions/_shared/xp-model.ts` and backward-looking results-derived FDR (`fdrForEvent` from `lib/fdr-derived.ts`). Audited directly in `lib/fdr-derived.ts:163`: `deriveTeamRates` filters `results.filter((r) => r.event < beforeEvent)`, so Suite A's `fdrForEvent` uses only events strictly before `ev`.

Per gameweek, 26 deterministic legal 15-man squads (1 top-xP squad + 25 seeded random squads from the active pool) are passed through `optimiseLineup` to obtain identical starting XIs. No variance or bootstrap confidence interval was computed for the deltas below.

| Season | Squad-GWs (`n`) | `current` Mean (Total) | `ev_pair` Mean (Total) | Delta (`ev_pair − current`) | `max_xp` Mean | Disagreements (`ev` W / T / `cur` W) | Handovers (`cur` / `ev`) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `2023-24` | 988 | 5.055 (4,994) | 5.006 (4,946) | −0.049 (−48) | 5.058 | 730 (136 / 470 / 124) | 168 / 147 |
| `2024-25` | 988 | 5.089 (5,028) | 5.377 (5,312) | +0.287 (+284) | 5.228 | 825 (218 / 422 / 185) | 148 / 133 |
| `2025-26` | 988 | 4.584 (4,529) | 4.308 (4,256) | −0.276 (−273) | 4.583 | 805 (176 / 409 / 220) | 160 / 240 |
| `2026-27` (GW1–15) | 390 | 4.313 (1,682) | 4.259 (1,661) | −0.054 (−21) | 4.562 | 335 (71 / 198 / 66) | 50 / 64 |
| **All Suite A** | **3,354** | **4.840 (16,233)** | **4.823 (16,175)** | **−0.017 (−58)** | **4.910** | **2,695 (601 / 1,499 / 595)** | **526 / 584** |

### Suite A Penalty Sweep (`2026-27`, `n = 390`)

Every swept weight `w ∈ {0.10, 0.25, 0.50}` is worse than plain `ev_pair` (`−0.018` to `−0.026` pts/GW) and worse than `current` (`−0.072` to `−0.079` pts/GW):

| Rule | Mean | Total | Delta vs `ev_pair` | Delta vs `current` |
|---|---:|---:|---:|---:|
| `ev_pair + 0.10 * pen` | 4.238 | 1,653 | −0.021 | −0.074 |
| `ev_pair + 0.25 * pen` | 4.233 | 1,651 | −0.026 | −0.079 |
| `ev_pair + 0.50 * pen` | 4.241 | 1,654 | −0.018 | −0.072 |

---

## 3. Suite B — Real `2026-27` Manager Squads (`manager_picks`, GW2–15)

Evaluated on 10 tracked managers' actual starting XIs (`position <= 11`) in `2026-27` GW2–15 (`n = 140` squad-GWs, `0` skipped), joined to `player_prediction_archive` snapshots (latest `captured_at` per `(event, player_id, fixture)`, aggregated across DGWs) and `players.penalties_order`.

- **Pre-deadline snapshot check:** Across all `9,318` chosen archive rows, `0` were missing `deadline_time` and `0` had `captured_at > deadline_time`.
- **Non-independence & uncertainty:** Suite B's `23` wins to `6` losses over `80` disagreements is **not independent evidence** — it comes from the same 10 managers with overlapping squads across 14 correlated gameweeks. No variance or bootstrap confidence interval was computed for the Suite B delta.
- **Human comparator:** Human managers (`6.800` pts/GW, `952` pts) beat every rule in Suite B, including `ev_pair` (`6.386`, `894` pts) and the best penalty arm (`6.721`, `941` pts). Five squads had a captain or vice-captain at `position > 11` in FPL's final picks (`humanArmbandOutsideXi = 5`).

| Rule | Squad-GWs (`n`) | Mean Armband Pts | Total Armband Pts | Delta vs `current` | Disagreements (`ev` W / T / `cur` W) | Handovers |
|---|---:|---:|---:|---:|---:|---:|
| `current` (`captainScore`) | 140 | 5.986 | 838 | — | — | 0 |
| `ev_pair` (`EV(c, v)`) | 140 | 6.386 | 894 | +0.400 (+56) | 80 (23 / 51 / 6) | 0 |
| `max_xp` | 140 | 6.257 | 876 | +0.271 (+38) | — | — |
| Human managers (actual) | 140 | 6.800 | 952 | +0.814 (+114) | — | — |

### Suite B Penalty Sweep (`n = 140`, In-Sample & Look-Ahead)

The penalty-taker result is **unproven**. All three weights `w ∈ {0.10, 0.25, 0.50}` were swept and scored on the same `140` Suite B samples (**in-sample**), and `players.penalties_order` is today's roster snapshot applied retroactively to GW2–15 (**look-ahead**). On Suite A `2026-27` (`n = 390`), all three weights underperformed both `ev_pair` and `current`.

| Rule | Mean | Total | Delta vs `ev_pair` | Delta vs `current` |
|---|---:|---:|---:|---:|
| `ev_pair + 0.10 * pen` | 6.479 | 907 | +0.093 | +0.493 |
| `ev_pair + 0.25 * pen` | 6.679 | 935 | +0.293 | +0.693 |
| `ev_pair + 0.50 * pen` | 6.721 | 941 | +0.336 | +0.736 |

---

## 4. Interpretation & Disclosed Limitations

- **Why Suite A and Suite B differ:** Suite A runs `deriveRates` on strictly prior seasons without in-season minutes/form updates, `availability` fixed to `1`, and `isPenaltyTaker = false` for `2023-24..2025-26`. Under noisy prior-only `xP`, `ev_pair` occasionally selects lower-minutes, higher-`xP` picks expecting vice-captain coverage (584 handovers vs 526 for `current`), which loses points in `2025-26` (`−273` pts). Suite B uses actual pre-deadline `player_prediction_archive` snapshots (with live `availability`, in-season minutes, and official `fdr`), where `ev_pair` scores `+56` pts over `current` across 140 correlated squad-GWs.
- **Penalty duty (Stop Point #3):** Unproven — `isPenaltyTaker = false` in `2023-24..2025-26` (no archive test), negative on Suite A `2026-27` (`n = 390`), and positive only in-sample on Suite B (`n = 140`) with look-ahead `players.penalties_order`.
- **Archive coverage:** `player_prediction_archive` begins at `2026-27` GW2 (GW1 is absent).
- **Human-captain handover note:** Five squads had a captain or vice-captain outside the XI in FPL's final picks (`humanArmbandOutsideXi = 5`), of which two are GW8 cases where the captain played 0 minutes and the armband passed to the vice-captain (previously missed by the script); the corrected human figure (`952` pts, `6.800` mean) was confirmed by an independent SQL recompute.

---

## 5. Reproduction (for Independent Reviewer)

From the repo root (with `.env.local` present):

```bash
npx tsx --env-file=.env.local scripts/backtest-captain-ev.ts
```

The script prints the full JSON summary for Suite A and Suite B deterministically.
