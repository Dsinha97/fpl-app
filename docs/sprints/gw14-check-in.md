# GW14 check-in — sixth and seventh live v1.7.0 reads, and DSI-221 verdict

**Run 2026-12-09**, from the method in [gw11-check-in-plan.md](gw11-check-in-plan.md). Covers GW13 and GW14 plus the
scheduled GW14 re-read of **DSI-221**: **no gate triggered, no model change, no deploy.** `gameweeks.finished` and
`data_checked` both `true` for GW13 and GW14 (GW15 `false`/`false`); 10 of 10 fixtures finished in both GW13 and GW14.
Archive: GW13 has 675 rows, all `v1.7.0`, captured 2026-11-30 15:06 UTC (before the 2026-12-01 18:30 UTC deadline); GW14
has 677 rows, all `v1.7.0`, captured 2026-12-04 12:36 UTC (before the 2026-12-05 11:00 UTC deadline). The scoreboard
SQL reproduces GW8–12 exactly as in [gw12-check-in.md](gw12-check-in.md) §1–2. Bias is actual − predicted.

## 1. The scoreboard, GW8–14 (v1.7.0)

| GW | n | bias | MAE | r | no-show bias (n) | played bias | mean xP / realised |
|---|---|---|---|---|---|---|---|
| 8 | 668 | +0.084 | 1.280 | 0.485 | −0.615 (365) | +0.926 | 1.305 / 1.389 |
| 9 | 669 | +0.020 | 1.151 | 0.523 | −0.574 (359) | +0.708 | 1.292 / 1.312 |
| 10 | 670 | +0.067 | 1.196 | 0.543 | −0.533 (357) | +0.752 | 1.300 / 1.367 |
| 11 | 672 | +0.116 | 1.331 | 0.445 | −0.589 (359) | +0.924 | 1.289 / 1.405 |
| 12 | 674 | +0.032 | 1.243 | 0.436 | −0.572 (364) | +0.741 | 1.278 / 1.310 |
| **13** | **675** | **+0.070** | **1.134** | **0.517** | **−0.555 (368)** | **+0.821** | **1.276 / 1.347** |
| **14** | **677** | **+0.070** | **1.257** | **0.465** | **−0.575 (368)** | **+0.838** | **1.281 / 1.352** |

- **GW13 posted the lowest MAE on record** (1.134, beating GW9's 1.151) with r rebounding to 0.517 after two 0.44
  weeks; GW14 returned to middling numbers (MAE 1.257, r 0.465). Both weeks sit well inside every trigger
  (|bias| 0.070 < 0.25, MAE 1.134/1.257 < 1.40).
- Realised means (1.347 and 1.352) were steady against a flat forecast mean (1.276 and 1.281), leaving bias identical
  at +0.070 in both weeks.
- Pooled v1.7.0, GW8–14 (n=4,705, as shipped): bias +0.066, MAE 1.228, r 0.486, Spearman 0.644 (`component-residuals.ts`;
  SQL `rank()` ties give 0.651). GW8–12 was +0.064 / 1.240 / 0.485 / 0.638.

## 2. Last-5 baseline on the same rows

| GW | arm | n | model bias / MAE / r | last-5 bias / MAE / r |
|---|---|---|---|---|
| 11 | A | 667 | +0.128 / 1.330 / 0.446 | +0.064 / 1.247 / 0.461 |
| 12 | A | 668 | +0.042 / 1.244 / 0.436 | −0.041 / 1.181 / 0.490 |
| **13** | **A** | **669** | **+0.083 / 1.133 / 0.518** | **−0.001 / 1.171 / 0.470** |
| **14** | **A** | **670** | **+0.082 / 1.259 / 0.465** | **+0.013 / 1.194 / 0.482** |
| 11 | B | 340 | +0.510 / 2.053 / 0.256 | −0.425 / 2.345 / 0.201 |
| 12 | B | 348 | +0.415 / 1.905 / 0.261 | −0.564 / 2.332 / 0.216 |
| **13** | **B** | **358** | **+0.409 / 1.645 / 0.358** | **−0.560 / 2.180 / 0.184** |
| **14** | **B** | **375** | **+0.453 / 1.893 / 0.296** | **−0.455 / 2.344 / 0.172** |

(A = last five rows of any minutes; B = last five *played* rows, players with five. GW6–12 reproduce the earlier
check-ins.)

- **A:** the model won **both** MAE (1.133 vs 1.171) and r (0.518 vs 0.470) in GW13 — only the second week since GW6 that
  the model won MAE in arm A (after GW8) — before last-5 took both again in GW14 (MAE 1.194 vs 1.259, r 0.482 vs
  0.465). Over GW6–14, last-5 has won MAE in **7 of 9 weeks** and the model has won r in **5 of 9** (GW6, 7, 8, 10, 13).
- **B:** the model won both metrics in GW13 and GW14. Over GW6–14, the model has won MAE in **all 9 weeks** and r in
  **8 of 9** (last-5 took GW9).
- Same structural shape as DSI-186's null: ahead on players who play, behind on whether they play. Nothing reopens that
  gate (closed on a null 2026-11-09).

## 3. Components, cohorts, and DSI-221 GW14 verdict

`scripts/component-residuals.ts 2026-27 13 --cohort`, `14 --cohort`, and `8-14 --cohort` reproduce §1 exactly
(GW13: n=675, bias +0.070, MAE 1.134, r 0.517; GW14: n=677, bias +0.070, MAE 1.257, r 0.465; GW8–14: n=4,705, bias
+0.066, MAE 1.228, r 0.486). Mean predicted / realised per player-fixture, as shipped:

| component | GW13 all (675) | GW14 all (677) | GW14 played (309) | GW14 no-show (368) | GW8–14 pooled (4,705) |
|---|---|---|---|---|---|
| appearance | 0.726 / 0.761 | 0.724 / 0.758 | 1.163 / 1.660 | 0.356 / 0 | 0.730 / 0.766 |
| **goals** | **0.179 / 0.156** | **0.180 / 0.191** | 0.319 / 0.417 | 0.063 / 0 | **0.183 / 0.176** |
| **assists** | **0.105 / 0.084** | **0.105 / 0.097** | 0.186 / 0.214 | 0.038 / 0 | **0.106 / 0.099** |
| **clean sheet** | **0.175 / 0.169** | **0.179 / 0.222** | 0.293 / 0.485 | 0.083 / 0 | **0.179 / 0.221** |
| defensive contribution | 0.100 / 0.154 | 0.100 / 0.089 | 0.165 / 0.194 | 0.046 / 0 | 0.100 / 0.115 |
| bonus | 0.091 / 0.098 | 0.092 / 0.096 | 0.157 / 0.210 | 0.037 / 0 | 0.092 / 0.095 |

### DSI-221 watch (re-read at GW14) — closed on a null

| GW | goals gap (realised − predicted) | assists gap | clean-sheet gap |
|---|---|---|---|
| 8 | −0.068 | −0.030 | +0.116 |
| 9 | −0.054 | −0.024 | +0.080 |
| 10 | +0.017 | −0.008 | +0.018 |
| 11 | +0.021 | +0.018 | +0.079 |
| 12 | +0.046 | +0.030 | −0.031 |
| **13** | **−0.023** | **−0.021** | **−0.006** |
| **14** | **+0.011** | **−0.008** | **+0.043** |
| **pooled 8–14** | **−0.007** | **−0.007** | **+0.042** |

(GW8–9 from the GW9 check-in by subtraction, ±0.002; GW10–14 read directly.)

- **Verdict: gate not met; DSI-221 closed on a null.** The watch asked whether the GW8–10 goals/assists over-prediction
  persisted across the GW8–14 pool. Pooled over 4,705 player-fixtures, both goals (−0.007) and assists (−0.007) sit
  within 0.01 points per player-fixture of zero and alternate sign across weeks.
- Clean sheet remains modestly under-predicted pooled (+0.042, down from +0.071 at GW10 and +0.052 at GW12), with two
  negative weeks in GW12–13 (−0.031, −0.006). No fix at source, no scalar, and no walk-forward harness change.

## 4. Integrity (the Sprint 43 deploy checks), 2026-12-09

On the live `player_predictions` (16,296 rows, events 15–38):

| Check | Result |
|---|---|
| `model_version` | `v1.7.0` on every row |
| `appearance_probability` | 0 null, 0 outside 0–1, 0 below `start_probability` |
| Keeper expected minutes per club fixture | **89.90–90.10** (480 club-fixtures) |
| Outfield minutes per club fixture | **899.80–900.20** |
| Start sums | keepers 1.000–1.001, outfield **9.997–10.003** (**0 of 480** outside ±0.003) |
| `squad_consistency_violations` | **0** on the last five `generate-predictions` runs (all `success`, latest 2026-12-09 22:35 UTC) |
| `prediction_models` latest row | `v1.7.0` (`2026-10-19 23:35 UTC`); no later row |

- GW12's rounding-sized 9.996 outfield start-sum excursion did not recur. No deploy since `2a3b50b`.

## 5. Not done

- No model change, no deploy, no refit, no coefficient touched. `positionCalibration` stays 1.0.
- `backtest-walkforward.ts` not re-run (DSI-221 gate not met; no trigger fired).
- Linear updated: **DSI-221** closed as Done on a null; **DSI-73** parent reconciled and closed as Done (both split children `DSI-185` and `DSI-186` were already Done).
