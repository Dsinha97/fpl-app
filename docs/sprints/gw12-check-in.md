# GW12 check-in — fifth live v1.7.0 read

**Run 2026-12-01**, from the method in [gw11-check-in-plan.md](gw11-check-in-plan.md). A routine read: **no gate, no
model change, no deploy.** `gameweeks.finished` and `data_checked` both `true` for GW12 (GW13 `false`); 10 of 10 GW12
fixtures finished; 674 GW12 archive rows, all `v1.7.0`, captured 2026-11-24 14:36 UTC (before the 2026-11-27 18:30 UTC
deadline). The scoreboard SQL reproduces GW6–11 exactly as in [gw11-check-in.md](gw11-check-in.md) §1–2. Bias is
actual − predicted.

## 1. The scoreboard, GW8–12 (v1.7.0)

| GW | n | bias | MAE | r | no-show bias (n) | played bias | mean xP / realised |
|---|---|---|---|---|---|---|---|
| 8 | 668 | +0.084 | 1.280 | 0.485 | −0.615 (365) | +0.926 | 1.305 / 1.389 |
| 9 | 669 | +0.020 | 1.151 | 0.523 | −0.574 (359) | +0.708 | 1.292 / 1.312 |
| 10 | 670 | +0.067 | 1.196 | 0.543 | −0.533 (357) | +0.752 | 1.300 / 1.367 |
| 11 | 672 | +0.116 | 1.331 | 0.445 | −0.589 (359) | +0.924 | 1.289 / 1.405 |
| **12** | **674** | **+0.032** | **1.243** | **0.436** | **−0.572 (364)** | **+0.741** | **1.278 / 1.310** |

- **GW12 is the lowest r of any v1.7.0 week** (0.436, under GW11's 0.445), with a middling MAE (1.243) and the
  second-smallest bias (+0.032). Inside every trigger (|bias| 0.032 < 0.25, MAE 1.243 < 1.40).
- The week's realised mean (1.310) was the second-lowest of the five, close to the model's 1.278, so the small bias is
  mostly a quiet week meeting a stable forecast level. The forecast mean has drifted down 1.305 to 1.278 across the
  five weeks; realised has not.
- The weak r is the one number worth watching: two consecutive weeks at 0.44 against 0.485–0.543 before. One week
  carries no accuracy claim, and r moves with how many high-scorers a week happens to contain.
- Pooled v1.7.0, GW8–12 (n=3,353, as shipped): bias +0.064, MAE 1.240, r 0.485, Spearman 0.638 (GW8–11 was +0.072 /
  1.240 / 0.497).

## 2. Last-5 baseline on the same rows

| GW | arm | n | model bias / MAE / r | last-5 bias / MAE / r |
|---|---|---|---|---|
| 11 | A | 667 | +0.128 / 1.330 / 0.446 | +0.064 / 1.247 / 0.461 |
| **12** | **A** | **668** | **+0.042 / 1.244 / 0.436** | **−0.041 / 1.181 / 0.490** |
| 11 | B | 340 | +0.510 / 2.053 / 0.256 | −0.425 / 2.345 / 0.201 |
| **12** | **B** | **348** | **+0.415 / 1.905 / 0.261** | **−0.564 / 2.332 / 0.216** |

(A = last five rows of any minutes; B = last five *played* rows, players with five. GW6–10 reproduce the earlier
check-ins.)

- **A: last-5 wins both metrics again** (MAE 1.181 vs 1.244, r 0.490 vs 0.436). Over GW6–12 last-5 has won MAE in
  **6 of 7 weeks** (the model only in GW8) and the model has won r in **4 of 7** (GW6, 7, 8, 10); last-5 took r in
  GW9, 11 and 12.
- **B: the model wins both metrics** (MAE 1.905 vs 2.332, r 0.261 vs 0.216). The model has won MAE in all seven weeks
  and r in six of seven (last-5 took GW9, 0.349 vs 0.331).
- The arm A gap is 0.063 MAE, between GW10's 0.041 and GW11's 0.083.
- Same shape as DSI-186's null: ahead on players who play, behind on whether they play. Nothing here reopens that
  gate (closed on a null 2026-11-09).

## 3. Components and cohorts, directly

`scripts/component-residuals.ts 2026-27 12 --cohort` reproduces §1 exactly (n=674, bias +0.032, MAE 1.243, r 0.436).
Mean predicted / realised per player-fixture, as shipped:

| component | GW12 all (674) | played (310) | no-show (364) | GW8–12 pooled (3,353) |
|---|---|---|---|---|
| appearance | 0.729 / 0.760 | 1.166 / 1.652 | 0.356 / 0 | 0.731 / 0.768 |
| **goals** | **0.178 / 0.224** | 0.318 / 0.487 | 0.058 / 0 | **0.184 / 0.177** |
| **assists** | **0.104 / 0.134** | 0.180 / 0.290 | 0.038 / 0 | **0.106 / 0.103** |
| **clean sheet** | **0.179 / 0.148** | 0.291 / 0.323 | 0.083 / 0 | **0.179 / 0.231** |
| defensive contribution | 0.100 / 0.116 | 0.160 / 0.252 | 0.049 / 0 | 0.100 / 0.113 |
| bonus | 0.090 / 0.093 | 0.154 / 0.203 | 0.036 / 0 | 0.092 / 0.094 |

The cohort split is by realised minutes, so it is opposite-signed by construction (no-show −0.572, played +0.741); it
locates error, it does not show bias. Pooled lines carry the information.

### DSI-221 watch (goals/assists over, clean sheet under), do not act

| GW | goals gap (realised − predicted) | assists gap | clean-sheet gap |
|---|---|---|---|
| 8 | −0.068 | −0.030 | +0.116 |
| 9 | −0.054 | −0.024 | +0.080 |
| 10 | +0.017 | −0.008 | +0.018 |
| 11 | +0.021 | +0.018 | +0.079 |
| **12** | **+0.046** | **+0.030** | **−0.031** |
| pooled 8–12 | −0.007 | −0.003 | +0.052 |

- GW8–9 are from the GW9 check-in (by subtraction, ±0.002); GW10–12 are read directly.
- **Goals and assists were under-predicted for the third week running**, and the pooled gaps are now near zero
  (goals −0.007, assists −0.003, from −0.035 / −0.022 at GW10). The over-prediction that opened the watch is gone on
  these two terms.
- **Clean sheet is the first week the sign flipped**: GW12 over-predicted it (−0.031), against +0.018 to +0.116 in
  GW8–11. The pooled gap fell from +0.073 to +0.052 but is still the one persistent same-sign gap.
- The watch no longer describes what the pool shows (goals/assists are level, not over). That is a reason to reword
  DSI-221's description at GW14, not to act now. The decision stays at **GW14 (~2026-12-08)**:
  `component-residuals.ts 2026-27 8-14 --cohort` plus the harness's component table.
- The replay's assists line (0.149 predicted vs 0.104 shipped) is the replay's approximation, as flagged in the GW10
  check-in; use the shipped lines.

## 4. Integrity (the Sprint 43 deploy checks), 2026-12-01

On the live `player_predictions` (17,550 rows, events 13–38):

| Check | Result |
|---|---|
| `model_version` | `v1.7.0` on every row |
| `appearance_probability` | 0 null, 0 outside 0–1, 0 below `start_probability` |
| Keeper expected minutes per club fixture | **89.9–90.1** (520 club-fixtures) |
| Outfield minutes per club fixture | **899.8–900.2** (GW11's 899.7 is gone) |
| Start sums | keepers 1.000–1.001, outfield **9.996**–10.002 |
| `squad_consistency_violations` | **0** on the last four `generate-predictions` runs (all success, latest 2026-12-02 00:35 UTC) |
| `prediction_models` row for v1.7.0 | one row, created 2026-10-19; no later row |
| `prediction_models.params` vs local `MODEL_PARAMS` | all 24 keys equal by value (three nested objects differ only in key order, which jsonb does not keep) |

- The outfield start sum reaches 9.996, 0.004 under 10; 26 of 520 club-fixtures sit outside ±0.003. The same size as
  the earlier excursions (GW10: 9.998–10.003; GW11: up to 10.006), and the GW11 minutes excursion did not recur.
  Rounding-sized and still not traced to a club-fixture.
- No deploy since `2a3b50b` (2026-11-03, write only changed rows): `model_version` and params are unchanged.

## 5. Not done

- No model change, no deploy, no refit, no coefficient touched. `positionCalibration` stays 1.0.
- The start-sum excursion in §4 was not traced to a club-fixture.
- DSI-186 gate, blend and FDR sweeps not re-run; `backtest-walkforward.ts` not run (no trigger fired).
- No FDR-level or coverage breakdown: no trigger fired.
- Linear: nothing changed. DSI-221 stays Backlog; the GW14 re-read is the next dated item.
