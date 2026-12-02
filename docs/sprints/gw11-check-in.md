# GW11 check-in — fourth live v1.7.0 read

**Run 2026-11-25/26**, from [gw11-check-in-plan.md](gw11-check-in-plan.md). A routine read: **no gate, no model
change, no deploy.** `gameweeks.finished` and `data_checked` both `true` for GW11 (GW12 `false`); 10 of 10 GW11
fixtures finished; 672 GW11 archive rows, all `v1.7.0`, captured 2026-11-09 (before the 2026-11-21 deadline). The
scoreboard SQL reproduces GW6–10 exactly as in [gw10-check-in.md](gw10-check-in.md) §1. Bias is actual − predicted.

## 1. The scoreboard, GW8–11 (v1.7.0)

| GW | n | bias | MAE | r | no-show bias (n) | played bias | mean xP / realised |
|---|---|---|---|---|---|---|---|
| 8 | 668 | +0.084 | 1.280 | 0.485 | −0.615 (365) | +0.926 | 1.305 / 1.389 |
| 9 | 669 | +0.020 | 1.151 | 0.523 | −0.574 (359) | +0.708 | 1.292 / 1.312 |
| 10 | 670 | +0.067 | 1.196 | 0.543 | −0.533 (357) | +0.752 | 1.300 / 1.367 |
| **11** | **672** | **+0.116** | **1.331** | **0.445** | **−0.589 (359)** | **+0.924** | **1.289 / 1.405** |

- **GW11 is the weakest v1.7.0 week on MAE and r** (1.331 vs the 1.151–1.280 band; 0.445 vs 0.485–0.543) and
  has the highest bias so far (+0.116). It is inside every §5 trigger (|bias| 0.116 < 0.25, MAE 1.331 < 1.40).
- **It was the highest-scoring week of the four** (realised 1.405, predicted 1.289 as usual), and the played cohort's
  over-prediction (+0.924) is the largest of the four, level with GW8 (+0.926). The model's level did not move;
  the realised mean did.
- Pooled v1.7.0, GW8–11 (n=2,679): bias +0.072, MAE 1.240, r 0.497, Spearman 0.642 (GW8–10 was +0.057 / 1.209 /
  0.517 / 0.652). One bad week moves the pool by about 0.03 MAE.
- One week carries no accuracy claim.

## 2. Last-5 baseline on the same rows

| GW | arm | n | model bias / MAE / r | last-5 bias / MAE / r |
|---|---|---|---|---|
| 10 | A | 667 | +0.074 / 1.196 / 0.543 | +0.007 / 1.155 / 0.538 |
| **11** | **A** | **667** | **+0.128 / 1.330 / 0.446** | **+0.064 / 1.247 / 0.461** |
| 10 | B | 323 | +0.518 / 1.920 / 0.366 | −0.403 / 2.224 / 0.289 |
| **11** | **B** | **340** | **+0.510 / 2.053 / 0.256** | **−0.425 / 2.345 / 0.201** |

(A = last five rows of any minutes; B = last five *played* rows, players with five. GW6–9 reproduce the GW10
check-in and the earlier ones.)

- **A: last-5 wins both metrics in GW11** (MAE 1.247 vs 1.330, r 0.461 vs 0.446). Over GW6–11 last-5 has won MAE in
  **5 of 6 weeks** (the model only in GW8) and the model has won r in **4 of 6** (GW6, 7, 8, 10).
  *Correction:* the GW10 check-in and plan say "the model r in 3 of 5" for GW6–10; the tables give 4 of 5
  (GW6 0.473 vs 0.468 is a model win). Not a change to any conclusion.
- **B: the model wins both metrics again** (MAE 2.053 vs 2.345, r 0.256 vs 0.201), and has won MAE in all six weeks.
- **The gap to last-5 in arm A widened** to 0.083 MAE (GW10: 0.041), but last-5 also had a worse week than GW10
  (1.247 vs 1.155), so this was a hard week for both, harder for the model.
- Same shape as DSI-186's null: the model is ahead on players who play, behind on whether they play. Nothing here
  reopens that gate (it was closed on a null on 2026-11-09).

## 3. Components and cohorts, directly

`scripts/component-residuals.ts 2026-27 11 --cohort` reproduces §1 exactly (n=672, bias +0.116, MAE 1.331, r
0.445). Mean predicted / realised per player-fixture, as shipped:

| component | GW11 all (672) | played (313) | no-show (359) | GW8–11 pooled (2,679) |
|---|---|---|---|---|
| appearance | 0.731 / 0.768 | 1.148 / 1.649 | 0.367 / 0 | 0.732 / 0.770 |
| **goals** | **0.183 / 0.204** | 0.319 / 0.438 | 0.064 / 0 | **0.186 / 0.165** |
| **assists** | **0.107 / 0.125** | 0.185 / 0.268 | 0.039 / 0 | **0.107 / 0.095** |
| **clean sheet** | **0.180 / 0.259** | 0.289 / 0.556 | 0.084 / 0 | **0.179 / 0.252** |
| defensive contribution | 0.100 / 0.101 | 0.161 / 0.217 | 0.047 / 0 | 0.101 / 0.112 |
| bonus | 0.091 / 0.092 | 0.154 / 0.198 | 0.037 / 0 | 0.093 / 0.094 |

The cohort split is by realised minutes, so it is opposite-signed by construction (no-show −0.589, played +0.924);
it locates error, it does not show bias. Pooled lines carry the information.

### DSI-221 watch (goals/assists over, clean sheet under) — do not act

| GW | goals gap (realised − predicted) | assists gap | clean-sheet gap |
|---|---|---|---|
| 8 | −0.068 | −0.030 | +0.116 |
| 9 | −0.054 | −0.024 | +0.080 |
| 10 | +0.017 | −0.008 | +0.018 |
| **11** | **+0.021** | **+0.018** | **+0.079** |
| pooled 8–11 | −0.021 | −0.012 | +0.073 |

- GW8–9 figures are from the GW9 check-in (derived by subtraction, ±0.002); GW10 and GW11 are read directly.
- **Goals and assists were under-predicted in GW10 and GW11**, so the over-prediction that opened the watch
  (pooled GW8–10: goals −0.035, assists −0.022) has shrunk by half over four weeks (−0.021, −0.012). Clean sheet
  is still under-predicted every week (pooled +0.073).
- The two low-scoring weeks the pattern was first read from (GW8–9) are now offset by two higher-scoring ones
  (GW10–11). That is what noise around a level model looks like; it is not evidence the rate is right. The decision is
  still **GW14 (~2026-12-08)**: `component-residuals.ts 2026-27 8-14 --cohort` plus the harness's component table.
- The replay's assists line (0.154 predicted pooled vs 0.107 shipped) is the replay's approximation, as flagged in
  the GW10 check-in; use the shipped lines.
- Appearance by predicted P(appear), GW8–11 pooled as shipped: 0.2–0.4 bucket 0.291 predicted / 0.487 realised
  (still under-predicts), 0.8–1.0 bucket 0.975 / 0.922. Unchanged from GW10.

## 4. Integrity (the Sprint 43 deploy checks), 2026-11-26

On the live `player_predictions` (18,198 rows, events 12–38):

| Check | Result |
|---|---|
| `model_version` | `v1.7.0` on every row |
| `appearance_probability` | 0 null, 0 outside 0–1, 0 below `start_probability` |
| Keeper expected minutes per club fixture | **89.9–90.1** (540 club-fixtures) |
| Outfield minutes per club fixture | **899.7**–900.2 |
| Start sums | keepers 1.000–1.001, outfield 9.998–**10.006** |
| `squad_consistency_violations` | **0** on the last four `generate-predictions` runs (all `v1.7.0`, success) |
| `prediction_models` row for v1.7.0 | one row, created 2026-10-19; no later row |

- Outfield minutes 899.7 and start sum 10.006 are marginally outside the plan's 899.8–900.2 and 10.00±0.003 bands
  (the GW10 read had 899.8–900.2 and 9.998–10.003 over 560 club-fixtures). The sums are over a different set of
  fixtures now (GW12–38, 540). **Recorded, not diagnosed**: a 0.1-minute / 0.003-start excursion is rounding-sized,
  but it is a fact, not a finding, until someone looks at which club-fixture it is.
- The last `generate-predictions` code change is `2a3b50b` (2026-11-03, write only changed rows), so no deploy
  changed `model_version` or params since the GW10 read.

## 5. Not done

- No model change, no deploy, no refit, no coefficient touched. `positionCalibration` stays 1.0.
- `prediction_models.params` was **not** compared key for key to local `MODEL_PARAMS` this time. Only the stored
  row's version and date were checked; the stored params carry `positionCalibration` 1.0 on all four positions and
  no later row exists, but that is not the full comparison.
- The 899.7 / 10.006 excursion in §4 was not traced to a club-fixture.
- DSI-186 gate, blend and FDR sweeps not re-run (plan §4); `backtest-walkforward.ts` not run (no §5 trigger).
- No FDR-level or coverage breakdown: the §5 triggers did not fire.
- Linear: nothing changed. DSI-221 stays Backlog; the GW14 re-read is the next dated item.
