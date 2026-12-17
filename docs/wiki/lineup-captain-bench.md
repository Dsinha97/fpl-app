---
title: "Lineup, captain & bench"
type: concept
tags: [engines-and-model]
aliases: [lineup, captaincy, bench order]
sources:
  - sprints/sprint-43.md
  - sprints/sprint-18.md
  - sprints/sprint-captain-ev-backtest.md
related:
  - moc/engines-and-model.md
  - blocked-and-data-gaps.md
  - fpl-api-constraints.md
  - squad-score-and-scenarios.md
  - xp-model.md
  - methodology.md
  - chip-strategy.md
updated: 2026-12-17
---
# Lineup, captain & bench

Up: [Wiki home](index.md) · [Engines and model](moc/engines-and-model.md)

Picks the starting XI, captain/vice, and bench order from a squad — `lib/lineup.ts`,
`optimiseLineup`.

## XI selection

Maximises plain **Σ xP**, deliberately with no extra minutes multiplier — xP is already scaled by
expected minutes, and double-counting would punish rotation risk twice.

## Captain / vice

`computeProjection` weights the armband bonus by availability, so a doubtful captain's projection
falls back toward the vice rather than assuming the doubtful player plays. `setViceCaptain` **swaps**
rather than vacating the other armband (`lib/team-state.ts`).

`CAPTAIN_MODEL_NOTE` discloses a dropped term: the spec's TeamAttack component can't be computed
because team strength is zero for all 20 clubs — see
[blocked-and-data-gaps.md](blocked-and-data-gaps.md).

**Correction (2026-09-02):** the term is still correctly dropped, but the *reason* as worded is now
partly wrong, in this wiki and in the shipped note text. `strength_attack_*`/`strength_defence_*` —
what this term actually needs — are still `0` for all 20 clubs. But `strength_overall_home`/`_away`
are populated, so "team strength is zero" is no longer true as a blanket statement, and the note's
"until matches are played" framing has been overtaken: matches have been played. The shipped
`CAPTAIN_MODEL_NOTE` string in `lib/lineup.ts` was corrected the same day — it now says the field
is zero "in-season as much as pre-season" rather than promising data that never arrives. See
[fpl-api-constraints.md](fpl-api-constraints.md).

**Backtest of the captain score (DSI-218, 2026-12-17).** The candidate rule EV(c, v) = xP_c +
P(c no-show)·xP_v was run against the current `captainScore` on identical XIs. Result: **no edge
on the archive seasons** (−58 pts over 3,354 squad-gameweeks, 2026-27 in that suite −21); +56 pts
on 140 real 2026-27 squads (10 managers, 14 correlated gameweeks) is small and unvalidated, with
no interval computed; the penalty-taker term is unproven (weight picked in-sample, today's
`penalties_order` applied to past weeks, negative on the larger suite). The managers' own
armbands scored more than any rule on those 140 squads (952 vs 894). `captainScore` is unchanged.
— [sprint-captain-ev-backtest.md](../sprints/sprint-captain-ev-backtest.md)

## Bench order

Uses a **Poisson substitution probability**: `λ = Σ(1 − playProbability)` over the ten outfield
starters, with the reserve keeper pinned to slot 0. `benchExpectedContribution` (the bench's
expected value *without* a chip) feeds both [squad-score-and-scenarios.md](squad-score-and-scenarios.md)
and the Bench Boost chip valuation — see below.

`playProbability` reads the xP model's own P(appear), `player_predictions.appearance_probability`,
which since v1.7.0 is the start state plus the cameo state. It falls back to `expectedMinutes / 72`,
the pre-v1.7.0 rule, only for a row written before v1.7.0. The old rule under-read rotation players:
a cameo is ~19 minutes, not 72. —
[sprints/sprint-43.md](../sprints/sprint-43.md) §6, [xp-model.md](xp-model.md#v170-the-components-positioncalibration-was-hiding-sprint-43)

## Bench cost (Sprint 18)

Only the starting 11 score points, so a squad's money splits between an XI that earns and a bench
that (mostly) doesn't — nothing computed that split before `lib/squad-budget.ts`'s `squadBudget`,
despite every ingredient already existing (`SquadPick.purchasePrice`, `TeamState.startingXI`/
`benchOrder`, this page's own XI/bench split). Returns `{spent, bank, xiSpend, benchSpend,
benchFloor, benchSurplus}` — `benchFloor` is the cheapest *legal* bench for the XI's actual
formation, computed from the live price list at call time (today: GK/DEF £4.0m, MID/FWD £4.5m), not
a flat cap borrowed from a source with a different season's prices. `benchSurplus = benchSpend −
benchFloor` is the actionable number: money parked on players who don't score.

**A real bug caught during verification, not review**: a validated-split check (`isValidSplit`) was
added after a real imported draft's `benchOrder` referenced a `playerId` no longer in `players` at
all — stale from before a transfer. Silently pricing the missing player at 0 would have understated
`benchSpend` without ever surfacing that anything was wrong; an inconsistent split now reports
`splitKnown: false` instead, the same honesty `benchExpectedContribution` already applies when no
lineup is set. Surfaced on `/builder`'s budget panel and `/team`'s current-squad view as
`XI £Xm · bench £Ym (£Zm above the cheapest legal bench)`. — [sprint-18.md](../sprints/sprint-18.md)

Bundled with this: the `spent = Σ purchasePrice` reduce, previously duplicated across 11 call sites
in 9 files, is now `squad-budget.ts`'s exported `totalSpend` — one implementation, per
[methodology.md](methodology.md).

## Reused by, not duplicated in

- **[chip-strategy.md](chip-strategy.md)** — Bench Boost and Triple Captain call `optimiseLineup`
  unchanged rather than reimplementing lineup logic; Bench Boost's value is reported **net** of what
  auto-subs already deliver, since `benchExpectedContribution` already prices the no-chip case.
- **[squad-score-and-scenarios.md](squad-score-and-scenarios.md)** — `BenchStrength` in `SquadScore`
  is computed against each draft's own best XI via this engine, not whatever lineup happens to be
  stored, so a draft that's been through the optimiser isn't compared unfairly against one that
  hasn't.
- **/builder and /scenarios inline chip values** — `benchBoostAt`/`tripleCaptainAt` (`lib/chips.ts`)
  are exported and called directly on both pages, cheap enough (one `optimiseLineup` call) to run on
  every edit, unlike Free Hit/Wildcard which stay `/chips`-only because a full-squad rebuild search
  is too slow for live editing.

## Sources

- [sprints/sprint-43.md](../sprints/sprint-43.md)
- [sprints/sprint-18.md](../sprints/sprint-18.md)
- [sprints/sprint-captain-ev-backtest.md](../sprints/sprint-captain-ev-backtest.md)
