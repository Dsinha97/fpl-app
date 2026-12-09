---
title: "The xP (Expected Points) model"
type: concept
tags: [engines-and-model]
aliases: [xP, expected points, xP model]
sources:
  - phase-4-model.md
  - sprints/dsi-185-minutes-model.md
  - sprints/sprint-17a.md
  - sprints/squad-reconciliation.md
  - sprints/sprint-38.md
  - sprints/sprint-30.md
  - sprints/sprint-34.md
  - sprints/gw5-check-in.md
  - sprints/sprint-39.md
  - linear.md
  - roadmap.md
  - sprints/gw6-check-in.md
  - sprints/gw7-check-in.md
  - sprints/gw8-check-in.md
  - sprints/gw9-check-in.md
  - sprints/gw10-check-in.md
  - sprints/gw11-check-in.md
  - sprints/gw12-check-in.md
  - sprints/gw14-check-in.md
  - sources/ml-model-audit.md
  - sprints/sprint-43.md
related:
  - moc/engines-and-model.md
  - data-pipeline.md
  - methodology.md
  - risk-scoring.md
  - fixture-difficulty.md
  - fpl-api-constraints.md
  - lineup-captain-bench.md
  - cold-start-priors.md
updated: 2026-12-09
---
# The xP (Expected Points) model

Up: [Wiki home](index.md) · [Engines and model](moc/engines-and-model.md)

Predicts each player's fantasy points per fixture from prior-season per-90 rates, adjusted for
fixture difficulty, venue, and expected minutes — the number every other engine in this app builds
on.

## What it does

For every player and every fixture in the prediction window, `xp-model.ts` (Deno,
`supabase/functions/_shared/xp-model.ts`) estimates points from per-90 rates derived from prior
seasons, weighted toward the most recent. Each scoring component (appearance, goals, assists, clean
sheet, bonus, defensive contribution, saves, goals conceded) is stored as its own column in
`player_predictions`, not summed into a bare number — the design goal is that a projection can be
debugged, not just trusted. Predictions are keyed **per fixture**, not per gameweek, so a double
gameweek sums naturally. — [phase-4-model.md](../phase-4-model.md)

**Since v1.7.0 (2026-10-19), see [the Sprint 43 section](#v170-the-components-positioncalibration-was-hiding-sprint-43)
below:** the count components are averaged over a start state and a cameo state rather than taken at mean
minutes, defensive contribution uses a negative-binomial tail, assists are scaled by FPL assists per xA,
keepers have their own 90-minute reconciliation budget, and `positionCalibration` is 1.0. The paragraph
below describes the pre-v1.7.0 form.

Discrete counts (defensive-contribution thresholds, saves, goals conceded) use **Poisson tail
probabilities** (`P(X ≥ threshold)`, `E[floor(X/d)]`) rather than a `rate / divisor` ratio — a
player averaging exactly the DC threshold does not clear it every match, they clear it about half
the time, and only a Poisson model captures that. — [phase-4-model.md](../phase-4-model.md#1-what-the-model-does)

**Since v1.6.0 (2026-10-13) start share and minutes are not purely prior-season.** For players with
≥1,200 weighted prior minutes and ≥3 games already played this season, `startShare` and
`minutesPerGame` come from an in-season logistic estimate (prior start share, last-5 and last-3 start
rates, last start, goalkeeper flag); everyone else stays on the prior-season path described above. See
[the DSI-185 section](#the-minutes-model-dsi-185-gate-port-deploy) and
[sprints/dsi-185-minutes-model.md](../sprints/dsi-185-minutes-model.md).

Fixture adjustment uses **separate attack and defence multipliers** (a hard fixture depresses
attacking returns and clean sheets by different amounts), and availability is folded into expected
minutes rather than applied as a trailing scalar.

## Calibration

The backtest compares `xp_8 / 8` against actual points-per-gameweek for players with ≥1200 minutes
and current availability, from the most recent completed season. This is explicitly an **in-sample
check** — the season being tested carries weight in the model's own rate blend, so it can't measure
predictive power. What it can measure is whether the points arithmetic is right.

The first run under-predicted by 17% uniformly across positions — traced to `startCompletion` being
set too low (0.85 → 0.92) and no per-position level correction. Fixing both took bias to +0.001,
Pearson r to 0.850. — [phase-4-model.md §2](../phase-4-model.md#2-calibration)

Calibration factors have been refit three times as the model changed underneath them, each time
gated on the same 200+-player cohort and the same three checks (bias, MAE, Pearson r unchanged or
improved):

| Version | Trigger | GKP / DEF / MID / FWD |
|---|---|---|
| v1.0.0 | Initial fit | 1.091 / 1.189 / 1.169 / 1.165 |
| v1.1.0 | Cold-start shrinkage lowered the level ~0.084 pts/GW | 1.1077 / 1.2224 / 1.2116 / 1.1972 |
| v1.4.0 | `dc90` eligible-minutes fix raised DEF/MID | 1.265 / 1.2241 / 1.2238 / 1.2576 |

| v1.7.0 | The factors were covering component errors, now fixed at source (Sprint 43) | 1 / 1 / 1 / 1 |

~~`positionCalibration` is fitted **in-sample** and must be refit once real 2026/27 results exist.~~
**Superseded 2026-10-19:** the factors were not a level to refit but a cover for three component
errors; v1.7.0 fixes those and sets the factors to 1.0, gated walk-forward. See below.

## Out-of-sample validation (Sprint 17a)

The calibration check above is season-aggregate and in-sample by construction — the season being
scored carries weight 0.6 in the model's own rate blend, and `positionCalibration` was fitted on
the same cohort. A walk-forward backtest asks a harder question: trained on strictly earlier
seasons only, how well does the model predict a gameweek it has never seen?

Backfilled `player_gameweek_stats` for 2022-23 through 2025-26 from the community-run
[Vaastav archive](https://github.com/vaastav/Fantasy-Premier-League) (`ingest-fpl-archive` — see
[data-pipeline.md](data-pipeline.md)), then ran the real, unmodified `predict()` for each of
2023-24/2024-25/2025-26, trained only on `player_season_history` rows strictly before that season.

**Result: at per-gameweek granularity, the model's MAE and Pearson r are both worse than a naive
mean-of-the-last-5-gameweeks baseline, in every one of the three seasons tested** — confirmed on
identical rows, not a row-mismatch artifact. Bias also trends more negative in more recent seasons
(−0.23 → −0.46 → −0.66), a material departure from the in-sample bias ≈ 0. This is not evidence of
a leakage bug — 2025/26 (weighted 0.6 in the rate blend) came out *worse* walk-forward than
in-sample, exactly as a real split should. It means `positionCalibration`, fitted once on a cohort
that is largely the same season as its own training data, does not survive being asked to predict
a gameweek it hasn't seen. — [sprint-17a.md](../sprints/sprint-17a.md)

Recalibration itself was deliberately **not** done in the same pass that found this — refitting on
the same run that produced the finding risks exactly the "tune until it looks reasonable" failure
[methodology.md](methodology.md) warns against. The evidence now exists; the refit is a follow-up
with its own held-out check. *(Later: the refit itself was canceled in 2026-09 once the error
turned out to be in expected minutes, not a points scale. See
[below](#the-check-in-at-n4-2026-09-20--and-why-the-refit-should-not-run) and DSI-185/186.)*

## Squad reconciliation

Per-player rates have no view of the rest of the squad, so nothing enforced that each club starts
exactly 11 (1 goalkeeper) and plays 990 minutes per fixture — summed `start_probability` ranged from
4.08 (Hull) to 14.82 (Chelsea) per club under v1.1.0. `reconcileClubSquad` (v1.2.0) fixes this with
an exact water-fill onto two budgets (starters, minutes) per club per fixture. It's a uniform
correction per club, which costs accuracy on established starters at deep squads (Pearson r on the
backtest cohort fell 0.850 → 0.761); v1.3.0's `reconcileClubSquadWeighted` fixes most of that by
weighting each player's share of the correction by their own evidence (`priorWeight`), recovering
r to 0.830. Full detail: [phase-4-model.md §3](../phase-4-model.md#3-squad-reconciliation-v120),
[squad-reconciliation.md](../sprints/squad-reconciliation.md).

## Known, disclosed gaps

- **`dc90` applies one aggregate defensive-contribution count to two different FPL scoring rules**
  (defenders score on CBIT, mid/forwards on CBIRT). The component stats exist in the database but no
  code path reads them yet — `XDC_MODEL_NOTE` in `lib/scoring.ts` discloses this in the UI.
- **The defensive-contribution thresholds are measured, not guessed, and forwards do score it.**
  Sprint 38's player-profile reconciliation (every stored xP component summed against the stored
  total) gave a free audit over 677 player-gameweeks with ≥60 minutes and no
  goals/assists/cards/penalties/own-goals/bonus, where the score reduces to
  appearance + clean sheet + goals conceded + saves + DC. The residual was exactly +2 or exactly 0
  in every cell, zero variance: **DEF 10, MID 12, FWD 12**
  (`MODEL_PARAMS.dcThreshold` at `xp-model.ts:137`, gated on `threshold > 0` in `predict()` — GKP is
  the only position excluded). A first read of this filed it as "the model excludes forwards from DC
  points" (DSI-179) — **wrong**: the model already scores them, just at a low expectation, since
  forwards rarely clear 12 defensive actions (1 of 79 non-zero in `player_xp_horizons`, max 0.01).
  What was actually wrong was two UI-side copies of the fact disagreeing with it —
  `XDC_MODEL_NOTE`'s "forwards and goalkeepers never score it" prose, and an independently declared
  `XDC_POSITIONS = new Set([2, 3])` in both `app/players/page.tsx` and `components/compare-panel.tsx`
  that hid the column for forwards who *had* cleared the threshold. Fixed by giving the fact one
  home, `DC_THRESHOLD_BY_ELEMENT_TYPE`/`scoresDefensiveContribution()` in `lib/scoring.ts`,
  documented as mirroring `MODEL_PARAMS.dcThreshold` — duplicated rather than imported because this
  file is Deno and excluded from tsconfig, so if the two ever disagree the model's copy is the
  truth. — [sprints/sprint-38.md](../sprints/sprint-38.md) §4
- **No current-season form reaches the model — a fix was built and measured (2026-08-27), and did
  not clear the shipping gate.** `generate-predictions/index.ts` still reads `player_season_history`
  as its only per-player evidence; between any two gameweeks a player's xP still moves only on
  availability, price band, fixtures/FDR, and squad reconciliation, never on what they actually did.
  This was checked, not just asserted: `xp-model.ts` gained an additive, currently-unused
  `SeasonRow.games` field and a `deriveRatesWithPrior` `currentSeasonRow`/`currentSeasonWeight`
  parameter (appends the current season as a fourth term rather than displacing a prior one — see
  [phase-4-model.md §4](../phase-4-model.md#4-honest-limitations) for why displacing and a naive
  `games`-denominator both silently broke a nailed starter's `mpg`), then swept against a real
  within-season walk-forward extension of `scripts/backtest-walkforward.ts`. MAE and Pearson r
  improved in **every** backtest season at every weight tested — but 2024-25's bias magnitude
  worsened at every weight, and the gate needs all three seasons. **Not wired into
  `generate-predictions`**; `MODEL_VERSION` stays `v1.5.0`. No caller passes either new field today,
  so this is dormant, reviewed infrastructure for a future attempt, not a live code path.
  **Attempt 2 (Sprint 30, 2026-08-30) also failed the gate, and failed informatively.** Since the
  blend only ever failed on *bias* — MAE and Pearson r improved everywhere — a per-position additive
  intercept was swept alongside `currentSeasonWeight`, fitted **leave-one-season-out** so no season
  ever sees its own correction. Pearson r is invariant to an additive shift, so the sweep could only
  move the term the gate was failing on.

  It didn't. The correction learned from 2024-25 and 2025-26 — both arms under-predicting, strongly
  negative bias — is itself strongly negative, and applying it to 2023-24, whose blend arm was
  already near zero or slightly *over*-predicting, overshoots into a large positive bias instead of
  correcting anything (at `wCur` 0.3: 2023-24 goes +0.042 → **+0.514** while the other two clear).
  Every weight tested does this.

  That's a finding about the data, not a tuning failure: bias direction isn't stable enough across
  seasons for one global per-position constant to fix, and whatever makes 2023-24 read differently
  would have to be understood first. Per [methodology.md](methodology.md), the null result stands —
  the three-season gate was **not** narrowed to two-of-three to let it through. `MODEL_VERSION`
  stays `v1.5.0`. The sweep is kept permanently in `scripts/backtest-walkforward.ts`, so
  `npx tsx scripts/backtest-walkforward.ts` reproduces it.

  Note the *ingredient* is no longer missing — `players.form` is populated for 358 of 651 players as
  of 2026-09-02, and Sprint 30 restored it to `/compare`'s own weighting — see
  [risk-scoring.md](risk-scoring.md#consumers). What blocks the
  xP blend now is the backtest gate, not the data.
  — [sprints/sprint-30.md](../sprints/sprint-30.md#1-current-season-blend-attempt-2-per-position-bias-correction)
- **Out-of-sample accuracy is currently worse than a naive baseline** — see the walk-forward
  validation section above. (The current-season-form gap just above is the leading suspect why.)
- **Fixture difficulty is the official FDR**, not a custom model — and two custom ones have now been
  built without either reaching `fdrRun`. A *strength*-derived rating (Sprint 31) is display-only
  **permanently**, because `teams` holds one season with no history and so it can never be walked
  over by the backtest at all. A *results*-derived rating (Sprint 35) is backtestable, beats a
  neutral baseline in all four seasons with a scrambling control to prove it, and still does not
  ship — because the baseline it beat is *no fixture adjustment*, not the official FDR production
  actually uses. Full story, including the GW10 gate that would settle it:
  [fixture-difficulty.md](fixture-difficulty.md). The calibrated attack/defence fixture model
  (Phase 5, unbuilt) remains separately blocked on `strength_attack_*`/`strength_defence_*` still
  being zero for every club in-season — see [fpl-api-constraints.md](fpl-api-constraints.md).

## The accuracy scoreboard (shipped 2026-09-06)

`lib/prediction-accuracy.ts` shipped in Sprint 27 with **zero callers**, deliberately — a panel
built on one gameweek's residuals invites being read as a verdict. GW3 finishing took the usable
intersection of *archived* and *scored* gameweeks from n=1 to n=2, which is exactly the bar
`roadmap.md`'s Blocked table had named, so it unblocked on its own stated condition with no
judgement call. `components/accuracy-scoreboard.tsx` renders under "Warehouse contents" on
`/settings` → Pipeline — the deliberate exception to that page's sign-in wall.

What it reported on first render, cross-checked against an independent SQL computation of the same
join, every per-position row matching. **These are superseded — see "The check-in at n=4" below;
roughly half of the −0.248 was GW3's provisional bonus, and the same 1,272 rows now read −0.119:**

| Cohort | n | bias | MAE | RMSE | r |
|---|---|---|---|---|---|
| All players | 1,272 | −0.248 | 1.392 | 2.190 | 0.460 |
| GKP | 139 | −0.541 | 1.210 | 1.798 | 0.515 |
| DEF | 420 | −0.185 | 1.631 | 2.426 | 0.368 |
| MID | 562 | −0.213 | 1.309 | 2.143 | 0.500 |
| FWD | 151 | −0.282 | 1.208 | 1.987 | 0.532 |

The panel states the scored gameweeks, the residual count, and the bias **direction in words** next
to every signed figure; carries `ACCURACY_MODEL_NOTE` through `InfoTooltip`; names GW3's bonus as
*provisional* (all ten fixtures were `finished_provisional` but not `finished` at build time); and
says GW1 is permanently absent because the archive did not exist before its deadline. It is framed
as a running count, not a verdict. The 1000-row cap bug fixed on the way in is recorded in
[data-pipeline.md](data-pipeline.md#player_predictions-and-the-row-cap).

**The bias sign convention, stated once.** `accuracyStats` (`lib/stats.ts`) is
`mean(actual − predicted)`, so **negative bias means the model over-predicts**. `phase-4-model.md`
had it both ways — §2 predates the shared helper and uses `predicted − actual`, while the
walk-forward section called −0.375 "over-generous" and then three paragraphs later said the same
negative biases meant the arms "under-predict". The code was never ambiguous; the docs were, and
were corrected with the convention now stated once where the walk-forward tables begin.

### Attempt 3 at the current-season blend (Sprint 34, 2026-09-06) — also does not ship

2026-27 was added as a **fourth walk-forward target**, and reported as the weak season it is rather
than averaged in silently: the last-5 baseline cannot fire below six played gameweeks, so it prints
`n=0 — not enough played gameweeks yet` instead of a line of `NaN`, and the blend arm has events 2
and 3 only (n=468 vs 703 prior-only).

`ShrinkInput.currentSeasonScope` (`"all" | "minutes"`, defaulting to `"all"` so every existing
caller and earlier sweep is untouched) lets the current season move `mpg`/`start_share` while
holding per-90 scoring rates at prior-only — on the reasoning that the blend fails on *bias*, bias
is a level error, and level is set far more by expected minutes than by a per-90 rate, while
playing time is also the one thing a prior season genuinely cannot know.

**Verdict: `scope=all` clears 2 of 4 seasons; `scope=minutes` clears 2 of 4 at w=0.3 and 1 of 4
above. Neither ships.** Re-run once 2026-27 has 8-10 scored gameweeks, which is also when the
last-5 baseline starts producing rows for it.

**And the narrow-scope hypothesis is untested, not supported.** The first version of this sweep had
it clearing 3 of 4 against the full blend's 2, which read as real support. That result came from the
corrupted harness inputs described in
[methodology.md](methodology.md#a-harness-that-records-its-outputs-and-not-its-inputs-cannot-be-debugged)
and does not survive the fix — corrected, the full blend clears 2023-24 and the narrow scope fails
it. Nothing here confirms or refutes the idea; the run that appeared to test it was measuring noise.

**The `positionCalibration` refit stays not-done, deliberately.** Three gameweeks is far too thin —
the shipped factors were fitted on a 209-player full-season cohort, and refitting on ~1,200
player-fixtures would bake this season's noise into a permanent constant. The −0.248 production
over-prediction measured above is partly those factors being wrong for 2026-27; worth recording, not
worth acting on before ~GW10-12. (Sprint 34 wrote this figure as "+0.248"; the sign convention
stated two paragraphs above makes it negative — over-prediction. Corrected here.)
— [sprints/sprint-34.md](../sprints/sprint-34.md)

### The check-in at n=4 (2026-09-20) — and why the refit should not run

[sprints/gw5-check-in.md](../sprints/gw5-check-in.md). Two independent routes agree:
`player_live_stats` for all of GW5 gives −0.080 / n=2,587, the shipped completeness gate (GW5's 6
landed fixtures only) −0.084 / n=2,330.

| Cohort | n | bias | MAE | r |
|---|---|---|---|---|
| All | 2,330 | **−0.084** | 1.370 | 0.483 |
| GKP | 251 | −0.352 | 1.236 | 0.573 |
| DEF | 766 | −0.033 | 1.623 | 0.412 |
| MID | 1,031 | −0.047 | 1.266 | 0.504 |
| FWD | 282 | −0.113 | 1.182 | 0.540 |

Per gameweek: −0.150, −0.089, −0.079, −0.006. The sign has **not** flipped — four negatives — but
the magnitude is collapsing toward zero, and the pooled figure sits ~1.8 standard errors from it.
Two things ate Sprint 34's −0.248: roughly half was GW3's provisional bonus (the identical 1,272
rows now read −0.119 with bonus confirmed), and GW4/GW5 came in near zero.

**The finding that matters is not the headline.** Split by whether the player actually featured:

| | n | bias |
|---|---|---|
| Did not play (`minutes = 0`) | 1,364 | **−0.714** |
| Played (`minutes > 0`) | 1,223 | **+0.627** |

The model over-predicts non-appearances and under-predicts appearances, and the two nearly cancel —
which is why the aggregate reads ≈0 while neither half does. `positionCalibration` is a
multiplicative points scale and cannot separate them: fitting it to the ≈0 aggregate bakes in
noise, fitting it to the over-prediction half makes the played cohort worse.

**So the open question moved from points calibration to expected-minutes calibration** — `mpg` and
`start_share`, the terms that actually set the non-appearance half. `roadmap.md`'s GW10 batch item
3 was rewritten accordingly: do not refit `positionCalibration` at GW10. GKP is the one cohort
still carrying a non-trivial bias of its own (−0.352, ≈3 SE) and is worth a separate look. Spun out
as its own issue, [DSI-178](https://linear.app/dsinha-org/issue/DSI-178) — with a further check
already in hand (see below): the pooled bias is scored per-cohort as well as pooled, plus a Brier
score on the model's own `startProbability` against whether a player actually appeared, since a
bias/MAE pair is demonstrably blind to a discrimination failure of exactly this shape. Once
[DSI-53](https://linear.app/dsinha-org/issue/DSI-53) (the original "refit `positionCalibration`"
issue) was answered this way, it was canceled rather than left open — the decision is "don't", not
"not yet".

This is the same shape as the blend attempts recorded under **Known, disclosed gaps** above: the
aggregate that a correction would be fitted to is not the quantity that is actually wrong.

**The caveat resolved, and nothing moved.** GW5's bonus was still provisional when the numbers
above were first run; the re-read at locked data (10/10 fixtures `finished`, bonus confirmed,
2026-09-21) came back **identical** — pooled −0.080/n=2,587, the same four per-gameweek figures,
the same −0.714/+0.627 cohort split. [DSI-50](https://linear.app/dsinha-org/issue/DSI-50) stays
open, now for a fifth read once GW6 is played (2026-10-10, after a three-week international
break) — see [sprints/sprint-38.md](../sprints/sprint-38.md) §1. *(Update 2026-10-13: that read was
taken and DSI-50 closed — see [the GW6 read](#gw6-the-fifth-read-2026-10-13).)*

**DSI-178 shipped the measurement, not a fix (2026-09-21).** `scripts/backtest-walkforward.ts` now
scores `byAppearance` (appeared vs no-show), `gkpByAppearance`, and a `startBrier` on the model's
own `startProbability`, using the same `accuracyStats` as the live scoreboard. Run live across the
four backtest seasons, the new fields show the same cancelling appeared/no-show pattern DSI-50
found. No calibration change shipped; that was the issue's own scope.
— [sprints/sprint-39.md](../sprints/sprint-39.md)

**What the fix and the accuracy claim are now gated on (2026-09-24).** The follow-up DSI-178 left
open had no issue, and [DSI-73](https://linear.app/dsinha-org/issue/DSI-73) (Sprint 17 part 2) was
still "blocked by DSI-53", which pointed at nothing once DSI-53 was canceled. It was split along
its two different gates:

- **[DSI-185](https://linear.app/dsinha-org/issue/DSI-185): an expected-minutes model** (the
  gradient-boosted minutes/injury model Sprint 17 always named) that targets the appeared/no-show
  failure directly. It's buildable now against the standing gate: walk-forward vs the last-5
  baseline, judged **per cohort plus `startBrier`**, not pooled.
- **[DSI-186](https://linear.app/dsinha-org/issue/DSI-186): claiming the model is accurate.**
  Blocked by DSI-185, then it must beat the last-5 baseline on 2026-27 on MAE **and** r, pooled
  **and** per cohort, no earlier than the GW10 batch.

**DSI-50's bias-sign read is explicitly not a gate for either.** It reads the pooled bias, which is
≈0 *because* the cohorts cancel, so a clean reading there certifies nothing. Its GW6 date matters
only as the first day the last-5 baseline exists for this season.
— [linear.md](../linear.md), [roadmap.md](../roadmap.md) "Next up"

### GW6: the fifth read (2026-10-13)

[sprints/gw6-check-in.md](../sprints/gw6-check-in.md). GW5 and GW6 were both fully landed (checked per
fixture, not by the `finished` flag). Per gameweek, GW2–6: bias −0.150, −0.089, −0.079, −0.006, **−0.091**
(GW6 n=667, MAE 1.300, r 0.463); pooled −0.082 over n=3,254. GW5 locked at −0.006, so confirmed bonus moved
nothing. The aggregate neither converged to zero nor flipped.

The no-show/played split held every week: no-shows −0.846, −0.693, −0.670, −0.662, −0.637; played +0.554,
+0.590, +0.593, +0.774, +0.520. Neither ever crosses zero. DSI-50 is closed, its two gate branches answered.

First last-5 baseline on 2026-27 (the baseline needs six played gameweeks): on 234 matched rows it beat
the harness model on MAE (2.18 vs 2.56) and r (0.28 vs 0.14). One gameweek, harness model (neutral FDR, no
prior-shrinkage layer): indicative, consistent with Sprint 17a, not a new verdict.

### The minutes model (DSI-185): gate, port, deploy

[sprints/dsi-185-minutes-model.md](../sprints/dsi-185-minutes-model.md). Two corrections to the framing
above. **The appeared/no-show bias split is mechanical:** minutes are bimodal, so even a perfect expectation
over-predicts those who didn't play and under-predicts those who did; it shows the model has a spread, not
that it has a defect, and cannot be the gate on its own. **`startBrier` scored the wrong thing:** it compared
`startProbability` (P(start)) with `minutes > 0` (appeared, cameos included) against a 0.25 reference.

The failure is nonetheless real and shows in the right metrics. On 2026-27 rows matched to the archive
(n=703) the shipped start probability scored a Brier of **0.1760**, worse than the player's own last-5 starts
rate (**0.1475**); a 6-feature logistic scores **0.1227**, goalkeepers 0.1004 → 0.0433, minutes RMSE 32.5 →
27.5. It beats last-5 on start Brier in all four seasons (pooled 0.1345 vs 0.1575). The shipped model keeps
one edge: appearance Brier (0.1149 vs 0.1389), because it carries availability flags that are not stored
historically — which is why availability is kept on top of the new estimate.

**The gate was amended** from per-cohort bias/MAE to proper scoring rules, each required in every season
(`scripts/minutes-model-gate.ts`): G1 start Brier, G2 GKP start Brier and G3 minutes RMSE beat last-5, G4
calibration-in-the-large within 2 SE, G5 beats the shipped model on 2026-27. **Four pass; G4 fails in 2023-24
by 0.0010** (−0.0163 vs 0.0153). It was written before the result and not loosened; its SE assumes
independent rows (anti-conservative) and a clustered SE was not computed. The owner reviewed that and
instructed the deploy, so it shipped with the miss on the record. An earlier draft that called the
logistic "well calibrated" overstated it: several mid-deciles are 2–3 points off.

**What shipped (v1.6.0, `generate-predictions` v22, 2026-10-13):** the estimator applies to 235 of 667
players; it reads this season's games from gameweeks *before* the one being predicted, restricted to fixtures
whose results have landed (an unwritten fixture reads as 22 no-shows). Availability and the squad
reconciliation still apply afterwards. The first post-deploy run succeeded: every club's outfield start
probabilities sum to 10.00 and goalkeepers to 1.00, reconciliation `ok` 60/60, consistency violations 13 → 9.
**Open:** the GW7 to GW10 re-reads are done ([sprints/gw7-check-in.md](../sprints/gw7-check-in.md),
[sprints/gw8-check-in.md](../sprints/gw8-check-in.md); GW8 is the first v1.7.0 row, see
[below](#the-first-live-v170-read-gw8-2026-10-26)), and the GW10 batch has run
([below](#the-gw10-batch-2026-11-09)); DSI-186 (accuracy claims) stays blocked, its gate not met. The population is
the validated one only — cold-start and promoted-club players are not covered.

### The coverage gate the check-in had to build first

The panel was reporting GW5's bias as **−0.589**; the real figure was **−0.006**. `scoreEvent`
joined the archive to `player_gameweek_stats` and treated every matched row as a result — but four
of GW5's ten fixtures had a complete set of rows reading `minutes = 0, total_points = 0`, because
`sync-player-history` does a full pass only every 20 hours. 257 player-fixtures became phantom
blank returns.

A fixture now counts as *landed* only once some player in it has real minutes, and a gameweek
scored on a subset says so ("GW5 (6 of 10 fixtures)") rather than being presented whole — or
dropped, which would be the same bug with a smaller `n`. The trap it rests on, that no fixture
status flag distinguishes "played" from "results are in", is in
[data-pipeline.md](data-pipeline.md#a-played-gameweek-is-not-a-written-one).

## v1.7.0: the components `positionCalibration` was hiding (Sprint 43)

An external audit ([sources/ml-model-audit.md](../sources/ml-model-audit.md)) blamed bench "minutes
leakage" for the −0.714/+0.627 appeared/no-show split. That split is mechanical, as the DSI-185 section
above already said, so its proposed cohort gates were not adopted. Scoring **each component** against
realised points (`lib/component-reconciliation.ts`, `scripts/component-residuals.ts`) showed what the
×1.22–1.27 scalar was doing: inflating goals, bonus and saves, which were already right, to cover three
that were wrong. On live 2026-27 GW2–6:
- **defensive contribution ~3.5× low** (DEF 0.058 vs 0.210): a Poisson tail taken at *mean* minutes;
- **assists low**: FPL credits more than xA, at DEF 1.27 / MID 1.34 / FWD 2.40, stable across seasons;
- **keeper appearance high** (0.705 vs 0.559): keepers shared the 990-minute water-fill with the
  outfield, so their expected minutes summed to 116.7 per club fixture against 88.2 played.

Deployed 2026-10-19 as `generate-predictions` v23. On the first run, keeper minutes are 90 per
club fixture (were 116.7) and squad consistency violations are 0 (were 9).

Fixed at source:
- start/cameo minute states (`minuteStates`; cameo 18.7 minutes);
- a negative-binomial DC tail (r 20 DEF, 31 MID+FWD);
- `assistsPerXa`;
- a 90-minute keeper budget;
- `positionCalibration` → 1.0.

On the walk-forward harness, v1.7.0 beats v1.6.0 on MAE, r and |bias| in all four target seasons
(2025-26: 2.547/0.153/−0.657 → 2.352/0.155/−0.229). A leave-one-season-out refit of the factors lost r
in two seasons. A replay of archived production inputs agrees (GW2–6 MAE 1.348 → 1.281), with two
small misses recorded. The model is still behind the last-5 baseline. Side finding for DSI-51: the
minutes-scope current-season blend now clears 4/4 seasons (later shown redundant, [below](#the-gw10-batch-2026-11-09)). —
[sprints/sprint-43.md](../sprints/sprint-43.md)

P(appear) is stored as `appearance_probability`, so lineup bench odds read the model's figure
rather than re-deriving `expectedMinutes / 72`
([lineup-captain-bench.md](lineup-captain-bench.md)).

### The first live v1.7.0 read (GW8, 2026-10-26)

GW8 is the first archived v1.7.0 snapshot (n=668: bias +0.084, MAE 1.280, r 0.485, against GW7 on v1.6.0 at
−0.132, 1.259, 0.518 on locked data). The sign flipped from over- to under-prediction, and the cause is not a
fault. About 71% of the +0.216 swing is the model's mean level falling (1.458 → 1.305) now that
`positionCalibration` no longer inflates it; the rest is a clean-sheet-heavy, low-scoring week (8 of 20 sides
kept one, 1.90 goals a fixture, both the extremes of GW2–8), which put clean sheets +0.116 above prediction and
goals and assists −0.098 below. Replaying v1.7.0's rules on GW8's own archived inputs gives +0.041, so the
shipped output matches `predict()`. The replay level is +0.04 to +0.10 on every scored gameweek, a small
standing offset that one week cannot tell from noise. On identical rows the archived xP against a last-5 mean is
a dead heat when zeros count and ahead on MAE and r when only played games count; neither is an accuracy claim.
The deploy-time integrity checks (keeper minutes 90 per club fixture, start sums 1 and 10, `v1.7.0` on every
row) also hold on the 2026-10-26 run. — [sprints/gw8-check-in.md](../sprints/gw8-check-in.md)

### GW9 (2026-11-03)

Second archived v1.7.0 row: bias +0.020, MAE 1.151 (best on record), r 0.523. GW8's +0.084 was mostly the week
(realised points fell back while the prediction level held), and the defensive-contribution gap closed. The
last-5 baseline won both MAE and r in arm A (any-minutes) for the first time, and the model lost r in arm B
(played-only), so "ahead every week" no longer held. — [sprints/gw9-check-in.md](../sprints/gw9-check-in.md)

### The GW10 batch (2026-11-09)

- **GW10 scoreboard:** n=670, bias +0.067, MAE 1.196, r 0.543 (the highest r on record). Three weeks of v1.7.0
  (GW8–10, n=2,007) pool to bias +0.057, MAE 1.209, r 0.517, Spearman 0.652.
- **Against older versions, on identical rows** (v1.7.0's rules replayed on each version's own archived
  inputs): MAE is 0.067 lower than v1.5.0 and 0.054 lower than v1.6.0, and r is level (+0.005, −0.008). It is a
  gain in level accuracy, not in ranking. Bias flipped from under- to mild over-prediction without shrinking
  (GW2–6: −0.082 shipped, +0.103 replayed). Defensive contribution and keeper appearance are fixed; goals and
  assists are now over-predicted and clean sheets under-predicted over GW8–10, a low-scoring stretch tracked
  as a watch item (DSI-221, re-read ~GW14).
- **DSI-186 gate not met.** Pooled GW6–10 against last-5 on archived xP is a tie (MAE +0.019 ± 0.021, r 0.506
  vs 0.502). The model wins outfield players who appear (−0.153 ± 0.037) and loses no-shows and goalkeepers
  (GK +0.283 ± 0.056). SEs are optimistic (players recur across weeks). No accuracy claim is supported.
- **DSI-51:** the current-season blend sweep now has `scope=minutes` clearing 4/4 seasons, but layered on top of
  the DSI-185 minutes model it adds 0.001–0.006 MAE: the 4/4 was measuring what DSI-185 already shipped, so it
  is not shipped. **DSI-52:** official FDR beats derived on 2026-27 ([fixture-difficulty.md](fixture-difficulty.md)).
- **Cohort bias, GW10 alone:** the played cohort's +0.752 is 62% appearance points, the no-show cohort a flat
  −0.533. That split is by realised outcome and opposite-signed by construction, so it locates the error rather
  than indicting the model.
- Sprint 43's integrity checks were re-run on the live run (keeper minutes 89.9–90.1, start sums in band, 0
  squad-consistency violations, params match) and hold; DSI-219 was closed on this evidence.
— [sprints/gw10-check-in.md](../sprints/gw10-check-in.md)

### GW11 (2026-11-26)

Fourth archived v1.7.0 row, a routine read with no gate and no change: bias +0.116, MAE 1.331, r 0.445, the weakest
v1.7.0 week on MAE and r but inside every trigger (|bias| 0.25, MAE 1.40). It was also the highest-scoring week
(realised 1.405 against 1.289 predicted), so the level held and the week ran hot. Pooled GW8–11 (n=2,679): bias
+0.072, MAE 1.240, r 0.497. Last-5 won both metrics in arm A (it has won MAE in 5 of 6 weeks); the model won both in
arm B (MAE in all six). Goals and assists were under-predicted in GW10 and GW11, so the DSI-221 over-prediction
has about halved (pooled goals −0.021, assists −0.012) while clean sheet stays under-predicted (+0.073); the
decision is still the GW14 re-read, and nothing was tuned. Integrity checks hold, with a rounding-sized excursion
(outfield minutes 899.7, start sum 10.006) recorded but not traced; stored params were not compared key for key.
The GW10 write-up's "model r in 3 of 5 weeks" is 4 of 5 by its own tables. — [sprints/gw11-check-in.md](../sprints/gw11-check-in.md)

### GW12 (2026-12-01)

Fifth archived v1.7.0 row, a routine read with no gate and no change: bias +0.032, MAE 1.243, r 0.436, the lowest r
of the five weeks but inside every trigger. Realised 1.310 against 1.278 predicted, so the level held in a quiet
week. Pooled GW8–12 (n=3,353): bias +0.064, MAE 1.240, r 0.485. Last-5 won both metrics in arm A (MAE in 6 of 7
weeks since GW6); the model won both in arm B (MAE in all seven). DSI-221: goals and assists were under-predicted for
the third week running and the pooled gaps are now near zero (goals −0.007, assists −0.003), so the original
over-prediction is gone on those terms; clean sheet was over-predicted for the first time (−0.031) and is still
+0.052 pooled. The decision is still the GW14 re-read, and nothing was tuned. Integrity holds, the stored params
match local `MODEL_PARAMS` on all 24 keys, and GW11's minutes excursion did not recur (the outfield start sum reaches
9.996, rounding-sized, not traced). — [sprints/gw12-check-in.md](../sprints/gw12-check-in.md)

### GW13–14 and DSI-221 verdict (2026-12-09)

Sixth and seventh archived v1.7.0 reads, plus the scheduled GW14 re-read of **DSI-221**: GW13 posted bias +0.070,
MAE 1.134 (lowest on record), r 0.517, and the model won both MAE and r in arm A for only the second time since GW6;
GW14 posted bias +0.070, MAE 1.257, r 0.465 (last-5 won arm A, model won arm B). Both weeks sit inside every
trigger. Pooled over GW8–14 (n=4,705): bias +0.066, MAE 1.228, r 0.486, Spearman 0.644. **DSI-221 closed on a null:**
pooled over GW8–14, goals (−0.007) and assists (−0.007) are within 0.01 of zero and alternate sign across weeks, so
the gate is not met and no model change or harness re-run is warranted (clean sheet stays modestly under-predicted at
+0.042, down from +0.071 at GW10). All live integrity checks hold cleanly (16,296 rows, events 15–38, `v1.7.0`, 0
outfield start-sum excursions outside ±0.003). — [sprints/gw14-check-in.md](../sprints/gw14-check-in.md)

See also: [cold-start-priors.md](cold-start-priors.md) (what happens for players with thin or no PL
evidence), [methodology.md](methodology.md) (the "drop, renormalise, disclose" and "verify with a
harness" rules this model was built under).

## Sources

- [phase-4-model.md](../phase-4-model.md)
- [sprints/dsi-185-minutes-model.md](../sprints/dsi-185-minutes-model.md)
- [sprints/sprint-17a.md](../sprints/sprint-17a.md)
- [sprints/squad-reconciliation.md](../sprints/squad-reconciliation.md)
- [sprints/sprint-38.md](../sprints/sprint-38.md)
- [sprints/sprint-30.md](../sprints/sprint-30.md)
- [sprints/sprint-34.md](../sprints/sprint-34.md)
- [sprints/gw5-check-in.md](../sprints/gw5-check-in.md)
- [sprints/sprint-39.md](../sprints/sprint-39.md)
- [linear.md](../linear.md)
- [roadmap.md](../roadmap.md)
- [sprints/gw6-check-in.md](../sprints/gw6-check-in.md)
- [sprints/gw7-check-in.md](../sprints/gw7-check-in.md)
- [sprints/gw8-check-in.md](../sprints/gw8-check-in.md)
- [sprints/gw9-check-in.md](../sprints/gw9-check-in.md)
- [sprints/gw10-check-in.md](../sprints/gw10-check-in.md)
- [sprints/gw11-check-in.md](../sprints/gw11-check-in.md)
- [sprints/gw12-check-in.md](../sprints/gw12-check-in.md)
- [sprints/gw14-check-in.md](../sprints/gw14-check-in.md)
- [sources/ml-model-audit.md](../sources/ml-model-audit.md)
- [sprints/sprint-43.md](../sprints/sprint-43.md)
