---
title: "Deadline Hub, Live Matchday Hub & Review"
type: feature
tags: [features-and-surfaces]
aliases: [deadline]
sources:
  - sprints/sprint-33.md
  - roadmap.md
  - sprints/sprint-21.md
  - sprints/additional-info.md
  - sprints/sprint-23.md
  - sprints/sprint-13.md
  - sprints/sprint-28.md
  - sprints/mobile-reachability.md
  - sprints/design-audit-response.md
  - sprints/m9.md
  - sprints/gw5-check-in.md
related:
  - moc/features-and-surfaces.md
  - decision-analytics.md
  - lineup-captain-bench.md
  - transfer-engine.md
  - chip-strategy.md
  - data-pipeline.md
  - performance.md
  - frontend-conventions.md
  - fpl-authentication.md
  - design-system.md
  - blocked-and-data-gaps.md
  - manager-profile.md
  - ownership-and-leagues.md
  - methodology.md
updated: 2026-10-18
---
# Deadline Hub, Live Matchday Hub & Review

Up: [Wiki home](index.md) · [Features and surfaces](moc/features-and-surfaces.md)

Related surfaces spanning a gameweek's whole lifecycle, all built — Deadline Hub and Live Matchday
Hub share `/deadline` as one route in two phases (pre-deadline, then in-play); `/review` is the
third phase, after the gameweek is over.

## Review (`/review`, built 2026-08-27)

What a finished gameweek's decisions actually cost, in terms named separately rather than netted
into one number: points and rank movement (from `manager_gameweek_history`), the captain call vs.
the best-in-hindsight starter (the gap labelled as not an achievable in-the-moment choice), bench
points recovered by a projected auto-sub vs. still stranded — shown alongside FPL's own
`points_on_bench` rather than reconciled against it, since the two can legitimately disagree — and
transfers, from `manager_transfers` (already written by `sync-manager`; genuinely empty until the
owner's first real transfer, not a broken read — the first one landed 2026-08-25, see
"Transfer ledger" below).

**Bench Boost weeks (DSI-228, 2026-12-17):** bench points that FPL's own pick multiplier already
scores are counted (`benchScored` in `lib/manager-picks.ts`: points × multiplier, so 0 on a normal
week), in the live total, the Squad view's "As picked" and the stranded figure; auto-sub projection
skips bench players who already score. GW15 for the owner went 80 to 96 (matches FPL); GW14, no
chip, stays 46. No chip rule is hardcoded. The Review's captain line shows raw points × multiplier,
a labelling difference from the Squad view's multiplied total, left as is.

### `/review` moved under `/team`'s gameweek selector (Sprint 33, 2026-09-05)

`/review` was the post-mortem on a finished gameweek. `/team`'s gameweek selector **already was** a
past-gameweek view — so this was the same question asked on a second page, with a second event
picker that could disagree with the first (`loadFinishedEvents` there, `picksByEvent` here).

Now there is one picker. `GameweekReviewPanel` renders beneath the pitch, gated on
`data.finishedEvents.has(selectedEvent)` — this page's single source for "finished", so no second
list exists to disagree. **A live gameweek shows nothing rather than a provisional review**, because
a post-mortem on a match still being played is a different and wrong claim. `players` is passed in
rather than re-read: `/review` had been fetching its own 1000-row copy of a map `/team` already
held. `?event=` is honoured on `/team`, so the redirect stub keeps deep links pointing at the
gameweek they named.

**This merge depended on the `/team` past-gameweek fix landing first** (a separate commit, merged
before the branch): without it the tiles above the review showed the *current* gameweek's points
while the review below showed the selected one's — two numbers for one gameweek, on one screen,
disagreeing.

The season-wide counterpart to this panel — captain success, transfer success, chip ROI and rank
progression across the whole season rather than one gameweek — is
[decision-analytics.md](decision-analytics.md), mounted on the same page above the "This Season"
table. It now **owns** the captain computation this panel used to do inline.
— [sprints/sprint-33.md](../sprints/sprint-33.md)

### Transfer ledger (Sprint 29.2, 2026-08-30)

`lib/gameweek-review.ts`'s own single-event `loadTransfers` was folded into a new shared
`lib/manager-transfers.ts` (`loadTransfers`/`groupByEvent`/`hitCost`, the last routed through
`lib/transfers.ts`'s one `HIT_COST` rather than a second hardcoded 4) — `/review` reads one event's
worth, `/team` reads the whole season and renders it as a list grouped by gameweek, next to a
reconciliation note against the local draft-snapshot diff (`lib/squad-diff.ts`) when the ledger and
the saved squad's own change disagree. Verified against a real synced transfer (GW2, one player in
for one out) end to end.

Deliberately built on the existing live-hub primitives rather than a parallel implementation:
`loadGameweekState` (below) is event-agnostic, so pointing it at a *finished* gameweek runs the
identical captaincy-handover/auto-sub/points-split logic a live one does — every fixture in that
gameweek just happens to already be `finished`. New: `lib/gameweek-review.ts` (the counterfactual
assembly — best-in-hindsight captain, bench recovered/stranded split) and the `/review` route
itself. No new table, no model risk. Verified against entry 274486's real GW1 data: 49 pts /
overall rank 4,673,927 matches `manager_gameweek_history` exactly; bench-stranded (11) matches
FPL's own `points_on_bench` (11).

## Deadline Hub (`/deadline`, built 2026-08-14)

Gathers every pre-deadline decision into one page — pure read/render over engines that already
exist, no new migration, function, or table: live countdown, `validateSquad` legality, per-player
availability alerts, an `optimiseLineup`-driven captain/XI recommendation diffed against the draft's
current picks (see [lineup-captain-bench.md](lineup-captain-bench.md)), an `optimizeTransfers` call
gated behind an explicit "Run optimiser" button (~1,875 simulations — too expensive to run
unprompted; see [transfer-engine.md](transfer-engine.md)), `benchBoostAt`/`tripleCaptainAt` for the
current gameweek only (see [chip-strategy.md](chip-strategy.md)), and a squad-scoped slice of
`change_feed` (see [data-pipeline.md](data-pipeline.md)).

This page's own prediction-loading loop was the clearest finding in a 2026-08-27 latency pass — it
paged past `player_predictions`' 1000-row cap serially, ~20 sequential round trips dominating a
measured 6.2s settle time. Fixed by routing through the shared `loadPredictionSeries` helper
`/transfers`/`/chips`/`/builder` already used — full detail, including a real ordering bug the fix
caught, in [performance.md](performance.md).

It exists because none of Sprint 13, 15, or 17 were buildable this week (Sprint 13 needs a live
fixture, 15 needs Sprint 13's foundation, 17 needs completed gameweeks) — but a real gap remained:
nothing gathered pre-deadline decisions in one place. Built two shared helpers while touching every
page that had a copy: `availabilityFromStatus` (was pasted six times) and `loadSeasonContext` (was
pasted three or four times) — see [frontend-conventions.md](frontend-conventions.md).

**Once GW1's first fixture goes live, this page becomes the shell for `GameweekState`** — pre-
deadline planning and in-play tracking end up as the same route in two phases, not two separate
pages. — [roadmap.md](../roadmap.md#next-up)

### Extended 2026-08-15: defaults to the imported squad, gains a pitch

At launch neither `/deadline` nor `/team` treated the squad pasted from FPL
(`teamStateFromMyTeamJson`, real purchase prices — see [fpl-authentication.md](fpl-authentication.md))
as the squad that matters most, and `/deadline` had no squad *visual* at all. Two changes:

- **Both pages default to the manager's own import**, not whichever draft is newest —
  `resolveRequestedDraft`'s new preference, matched by `entryId` first (see
  [fpl-authentication.md](fpl-authentication.md) for the naming consolidation this needed). A
  `?draft=` link still overrides it, so a deep link from `/builder` keeps working.
- **A new, read-only Squad section** renders on `/deadline` directly under the countdown, via
  `PitchView` generalised to draw either a projection or a known XI (see
  [frontend-conventions.md](frontend-conventions.md#one-pitch-component-for-a-projection-or-a-known-xi)).
  It shows the XI the owner actually set, not the optimiser's recommendation — the existing Captain
  & Starting XI section below already states that diff, so blending the two would make it
  impossible to tell which is which. Falls back to the model's own XI, clearly labelled, only when
  none has been set.

## My Team's Squad view (`/team`, added 2026-08-15)

**Correction (2026-08-22):** this section originally described a **Current squad / Gameweek
result** radio switch. Sprint 21 removed the "Current squad" mode entirely — `TeamState.players`
derived straight from the import/latest-picks could go stale after a transfer
(`hasConsistentLineup`, see [frontend-conventions.md](frontend-conventions.md#teamstate-is-the-one-squad-shape)),
and `PitchView` silently dropped whichever players it couldn't place rather than erroring, so a
stale mode rendered a short squad with no signal anything was wrong. **Gameweek result — the real
picks a gameweek was actually played with — is the only mode left**, since FPL publishes those
already consistent. This wiki page was never updated when the mode was cut; the original two-mode
description below is corrected in place rather than deleted, per this wiki's own rule. See
[sprint-21.md](../sprints/sprint-21.md#1-teams-current-squad-pitch-was-silently-dropping-players).

`/team` previously rendered `manager_picks` as four plain position lists, with no default to the
FPL import either. Gained a section (originally a **Current squad / Gameweek result** switch, now
just "Squad view" — see the correction above):

- **Gameweek result** adds a `<select>` over every gameweek the manager has entered, showing that
  gameweek's real per-player points via a new `lib/manager-picks.ts`:
  - The starting XI is read from `position` (1–11 vs. 12–15), **never** `multiplier > 0` — under
    Bench Boost every pick's multiplier is non-zero, so the multiplier test would silently promote
    the bench onto the pitch in exactly the gameweek where the distinction matters.
  - `player_gameweek_stats` is keyed per **fixture**; points are summed per `(player, event)` so a
    double gameweek doesn't lose one.
  - **The two totals are shown side by side, never reconciled into one number** —
    `manager_picks` is as-picked and FPL's own `automatic_subs` isn't synced by `sync-manager`, and
    `manager_gameweek_history.points` is net of any transfer hit, so the two can legitimately
    disagree: `60 XI + 9 armband (×2) = 69 · FPL recorded 66 · includes a −4 transfer hit`.
  - An unfinished gameweek's points fall back to `player_live_stats` and are labelled provisional.

**Verified two ways**, since `manager_picks`/`player_gameweek_stats` are genuinely empty for
2026-27 pre-GW1 (deadline 2026-08-21): a throwaway `npx tsx` harness checked the shaping rules
directly (captain ×2/×3, DGW summing, the Bench Boost multiplier trap, missing-stats handling) with
no UI involved, then the live read path was exercised by seeding one gameweek's picks and stats for
the owner's own entry directly in Supabase and deleting every row afterward — confirming the
selector, the per-player points, the two-total summary, and the provisional label toggling on
`gameweeks.finished`. No real double gameweek or Bench Boost payload exists yet to check the live
path against; the harness covers that math, the live path doesn't yet. —
[sprints/additional-info.md](../sprints/additional-info.md#squad-view-on-deadline-hub-and-my-team--built-2026-08-15)

### `/team`'s redundant squad list removed, page repacked into two columns (Sprint 23, 2026-08-22)

Below the Squad view's `PitchView`, `/team` also rendered the same 15 players a second time as a
position-grouped list (`Goalkeepers`/`Defenders`/`Midfielders`/`Forwards`) — a leftover from before
the 2026-08-15 pitch view existed, kept only because it was the sole host of the free-transfers
`<select>` and the "Import as draft" button. Deleted outright rather than deduped, since
`PitchView` was always the read of record; the free-transfers control and import button moved into
a small "Free transfers" card instead. Part of a wider density pass (see [design-system.md's
"Packing, continued"](design-system.md#packing-continued-sprint-23-2026-08-22)) that repacked
`/team` into the same `grid-cols-[minmax(0,1fr)_360px]` two-column template `/builder`/`/transfers`
already used: `PitchView` + the gameweek selector on the left, the points tiles (now 2-up instead
of a 6-across full-width strip), the free-transfers card, and **Your Leagues** (moved up from
further down the page) in the right rail. This page also had its own set of hardcoded
`border-zinc-200 bg-white … dark:bg-[#1E0234]` card classes, never migrated onto the `bg-card`/
`bg-card-supporting` tokens [design-system.md's token layer](design-system.md#the-token-layer-appglobalscss)
introduced back in Sprint 19 — normalised as part of this pass. See
[sprint-23.md](../sprints/sprint-23.md).

## Live Matchday Hub (Sprint 13, built and verified live 2026-08-21)

Held back deliberately until GW1's real deadline (2026-08-21 17:30 UTC) and first kickoff, so the
GW1 dry-run checklist below could run against a genuinely live fixture rather than an unverifiable
`?force=1` dry run. It passed, and the render layer shipped the same evening.

**`lib/gameweek-state.ts`** assembles a live gameweek from `manager_picks` +
`player_live_stats`/`player_gameweek_stats` + `fixtures` + `element_types`, reusing
`startersOf`/`benchOf`/`squadPointsFor` from `lib/manager-picks.ts` rather than re-deriving the
starter/bench/captain split:

- **Live total** — starters + captain, corrected for two things this app projects rather than takes
  from FPL directly (FPL's own `automatic_subs` isn't synced, see the note below):
  - `projectAutoSubs` — a starter who finishes on 0 minutes is projected to be replaced by the first
    eligible bench player, checked against real `element_types.squad_min_play`/`squad_max_play` for
    formation legality (never a hardcoded 1-3-2-1-style rule).
  - `resolveCaptaincy` — the armband moves to the vice-captain only once the captain's own fixture has
    *finished* with 0 minutes recorded — before that, nothing is decided, so a captain who's merely
    not started yet keeps the armband rather than projecting a handover a 60th-minute introduction
    would undo.
- **Player status** (playing / yet to play / finished) and a **provisional BPS race**, both labelled
  provisional — bonus isn't final until FPL confirms it post-match.
- **Live overall rank** is shown only once FPL has actually published
  `manager_gameweek_history.overall_rank` — "not published yet" rather than a computed guess.

Renders as a card group on `/deadline`, switched on whether any fixture in the live gameweek has
started — before kickoff the page is byte-for-byte the pre-deadline planning page; after, the live
group takes the top slot. One route, two phases, no duplicated squad loading.

**GW1 dry-run checklist — run and passed:** `sync-live-gameweek`'s `sync_runs` row moved from 90
consecutive `skipped` rows to `success` (600 elements) the moment `fixtures.started` flipped true; a
spot-checked player row matched FPL's own `event/1/live/` payload exactly; the render layer was then
checked against the owner's real GW1 squad (seeded from `manager_picks`, not synthetic) in both
themes before trusting it. — [sprint-13.md](../sprints/sprint-13.md)

**A real gap the dry run found, fixed same day:** `sync-fixtures` ran hourly, so `fixtures.started`
— the flag `sync-live-gameweek`'s own gate trusts — lagged a genuine kickoff by up to ~55 minutes.
Not a code-review catch; the first real live fixture found it. See
[data-pipeline.md](data-pipeline.md#sync-fixtures-self-gated-cadence-fixed-2026-08-21) for the fix.

### Live hub repacked into a two-column rail (Sprint 23, 2026-08-22)

The live card's BPS-race list was `sm:col-span-2` inside its own `sm:grid-cols-2` grid — a
five-row list stretching across the card's full width and leaving a gap next to the fixture-card
grid beside it. The live card is now the left column of a two-column row
(`grid-cols-[minmax(0,1fr)_360px]`, the same template as the density pass below), with **Price &
news watch** and **Team news** — previously full-width `CollapsibleCard`s at the very bottom of
the page — moved up into a right rail beside it. The rail renders unconditionally (before
kickoff, live card absent), so neither `CollapsibleCard` is orphaned before GW1's first fixture
starts. Squad/readiness/availability/captain/chip-call below the live card got the same
two-column treatment — see [design-system.md's "Packing, continued"
section](design-system.md#packing-continued-sprint-23-2026-08-22) for the shared template and
[sprint-23.md](../sprints/sprint-23.md) for the full change.

### Split into Live GW and Upcoming GW sections (Sprint 28, 2026-08-29)

The Sprint 23 rail described above is superseded. `/deadline` holds two gameweeks at once — the
one being played (`is_current`) and the one being planned (`is_next`) — and which one matters
flips at kickoff and again at the final whistle. The page now separates them.

**A top strip that never collapses**: the countdown, plus **Price & news watch** and **Team news**
in the 360px rail. Sprint 23's reason for lifting those cards out of the live card still holds (no
orphaning before the first kickoff) and gains a second — they must not disappear behind a collapsed
upcoming section during a live gameweek either. The countdown stays here for the same reason: "how
long have I got" is exactly the question a live gameweek raises.

**Two collapsible sections below it**, ordered and expanded by `livePhase`:

| Phase | Order and expansion |
|---|---|
| `none` (pre-kickoff, or the deadline passed with nothing started) | Upcoming only, expanded. No live section. |
| `live` | Live first and expanded; Upcoming second and collapsed. |
| `over` | Reversed. |

Collapsed, the live section shows only its points total (plus a provisional marker); the upcoming
section shows only squad legality and the flag count.

**`liveStarted` could not detect "over".** It counts fixtures with `started = true`, and those rows
stay true forever. The probe now also reads `gameweeks.finished` and counts fixtures with
`finished_provisional = false` — the latter flips at the final whistle, a sync cycle or two ahead
of FPL's own gameweek flag. **`data_checked` is deliberately not the trigger**: it lags the whistle
by hours to a day, and gating on it would bury the upcoming section through most of the planning
window. `liveStarted` itself is unchanged and still gates the fixture/`gwState` fetches, so final
points keep loading after the whistle.

Open state is *derived* from the phase with a sticky per-gameweek user override, not held in a
`defaultOpen` — the probe resolves after first paint and the phase flips again mid-session, so a
mount-time default would always be wrong. See
[design-system.md](design-system.md#collapsiblecard-gains-a-controlled-mode-and-a-section-tier-sprint-28-2026-08-29)
for the primitive changes this needed, and [sprint-28.md](../sprints/sprint-28.md) for the full
change including why the sections are reordered with flex `order` rather than by reordering
elements.

The transfer surface changed in the same pass: `/deadline` no longer renders `TransferPlan`, so
the forward transfer path is the page's single recommendation. See
[transfer-engine.md](transfer-engine.md#one-answer-per-deadline-sprint-28-2026-08-29).

### Two small defects fixed (Sprint 25, 2026-08-23)

`/deadline`'s Team news card was rendering all 15 fetched headlines while its own summary line
counted the unsliced total from `player_news` — could read "37 headlines" above a 15-row list.
Now slices to 5 with an "All N headlines →" link to `/news` when there are more. Separately,
`/team`'s squad cards were overlapping the pitch: not a pitch-layout bug but `player-card.tsx`
rendering a taller, centered value block whenever `next_fixture` is absent, which `/team`'s
`toCard` never set (unlike `/deadline`/`/builder`). `/team` now fetches each picked gameweek's
fixtures and attaches the opponent/H-A/FDR chip keyed by the selected gameweek, not "next" — a
historical gameweek now shows the fixture it actually played, not the upcoming one. See
[design-system.md](design-system.md#ui-defect-sweep-sprint-25-2026-08-23).

### Live fixture event detail, and the `/fixtures` collapse fix — built 2026-08-21, same evening

Watching the live hub through the real opener surfaced two more gaps, fixed the same evening as the
dry run above.

**`fixtures.stats` already carried FPL's full per-fixture event breakdown** — goals, assists, own
goals, penalties, cards, provisional bonus, each split home/away with the scoring player's element
id — refreshed by the same self-gated `sync-fixtures` cron. Nothing rendered it. `lib/fixture-stats.ts`
parses it once (`parseFixtureStats`); a shared `components/live-fixtures.tsx` renders it in two
places from that one parse:

- **`/deadline`'s live hub** — a `LiveFixtureCard` per fixture the squad is actually involved in
  (filtered by the squad's own club ids), tagging owned players `(in your squad)` in the accent
  colour. Also gained a "View in My Team →" link, since the pitch/gameweek-result view already
  lives there.
- **`/fixtures`' Schedule tab** — the same breakdown as an expandable row on any fixture, without
  squad tagging (that page has no squad context). Verified live: expanding the GW1 opener's row
  showed Saka/Havertz goals, Calafiori/Tzolis assists, and bonus marked provisional, matching the
  match's real state.

**`/fixtures` was separately found collapsing the gameweek actually being played.**
`FixtureSchedule`'s "which sections start open" logic only compared against `gameweeks.is_next` —
which flips to the *next* gameweek the moment the current one's deadline passes, hours before it's
actually played (the same `is_next`-vs-`is_current` trap the live hub itself had to route around,
above). A gameweek now also stays open while any of its fixtures has started and not every fixture
has finished, closing again once the gameweek ends or the next deadline passes. Verified live: GW1
stayed expanded showing the real 2-0 scoreline while `is_next` already pointed at GW2.

### The countdown left this page (2026-08-22): a sticky app-wide `ContextBar`

`/deadline` was the only place the deadline countdown, bank, or free-transfer count ever appeared —
everywhere else, a manager checking those numbers before a decision had to navigate here first. A
new `components/context-bar.tsx` renders under the nav in every page's now-`sticky top-0` header,
reusing `loadSeasonContext` for the countdown/gameweek name and whichever draft
`resolveRequestedDraft` (see [frontend-conventions.md](frontend-conventions.md#shared-helpers-extracted-after-being-pasted-enough-times))
already resolves for every other draft-aware page — no new query shape, no extra Supabase round
trip beyond `loadSeasonContext` itself. `fmtCountdown` (this page's own countdown formatter) moved
out to `lib/countdown.ts` so the bar and `/deadline` share one implementation.

**Corrected 2026-08-22** — the bar originally rendered `TeamState.freeTransfers` raw whenever the
resolved draft was FPL-sourced, and this is exactly what surfaced a real bug live: `freeTransfers`
is sometimes a sentinel, not a count. `teamStateFromMyTeamJson` sets it to `rules.squadSize` for
FPL's pre-deadline "unlimited" transfer state (so `simulateTransfers` never invents a hit FPL
wouldn't charge), and the bar showed that sentinel as a literal "FT 15." The fix,
`freeTransfersDisplay` (`lib/transfers.ts` — see
[frontend-conventions.md](frontend-conventions.md#shared-helpers-extracted-after-being-pasted-enough-times)),
is now the one shared reading everywhere: `FT ∞` when the squad's `activeChip` is a wildcard or free
hit, otherwise a count clamped to `[0, 5]` with anything above that cap — the sentinel — read as the
documented default of 1, never as a real 5-transfer cap nobody set. The owner's own rule settled
what "1" should mean here: not a placeholder hidden behind an "unknown" state, but the real default,
shown plainly and changeable on `/deadline` or `/team` — so `/deadline`'s and `/transfers`' FT
`<select>`s now `saveDraft` on change instead of being page-local state that evaporated on
navigation, and `/team` gained its own FT control. See
[mobile-reachability.md](../sprints/mobile-reachability.md). Bank has no equivalent correctness
problem — `budget − totalSpend(players)` is a real computed value for whichever draft is loaded, the
same number `/transfers` and `/team` already show for it.

`app/page.tsx` also now redirects a signed-in visitor from `/` straight to `/deadline`, so the
marketing splash only shows once, before first sign-in. See
[design-audit-response.md](../sprints/design-audit-response.md).

See also: [data-pipeline.md](data-pipeline.md) (`sync-live-gameweek`'s cron and self-gating),
[blocked-and-data-gaps.md](blocked-and-data-gaps.md), [fpl-authentication.md](fpl-authentication.md)
(the import mechanism and its naming rule), [manager-profile.md](manager-profile.md) (`/team`'s
other section, the career percentile profile — a different topic on the same page),
[ownership-and-leagues.md](ownership-and-leagues.md) (the other Sprint-10/13-adjacent build that
landed the same evening — mini-league effective ownership, a different quantity from anything on
this page), [frontend-conventions.md](frontend-conventions.md#player-detail-panel-live-breakdown-season-stats-and-recent-form)
(the player detail panel's own GW1-follow-up additions, built alongside this),
[design-system.md](design-system.md#expandable-card-stretch-2026-08-22) (`LiveFixtureCard`'s and
`ClubTacticsGrid`'s row-stretch fix, found using this page's own real GW1 cards).

## What M9 changed on these two screens (2026-09-12/13)

The audit's `/deadline` items, with the measurements that decided them — [sprints/m9.md](../sprints/m9.md):

- **Two all-clear cards became one strip.** "This squad is legal" and "Nothing flagged" spent ~140px
  of the fold saying nothing was wrong; they now render only when they have something to say.
- **The armband was hard to see on the kit.** Contrast measured and fixed: **7.80:1 → 15.03:1** for
  the captain badge, 12.16 → 16.12 for the vice.
- **The pitch's bare xP number gained its unit**, and the amber captain comparison moved directly
  under the recommendation it qualifies, stating `= +0.5 xP` rather than a bare figure.
- **Chip figures stopped implying a recommendation the page cannot support.** The audit wanted a
  positive-but-not-worth-playing chip styled `(Hold for DGW)` on the grounds that a double-gameweek
  Triple Captain "yields +12 to +18 xP" — a range measured nowhere in this repo, and
  `ChipValuation` carries no signal about whether *this* is the week. The figure now renders as a
  measurement with its unit, captioned that these are this gameweek's values and not a
  recommendation, linking to the ranking that is real evidence. See
  [chip-strategy.md](chip-strategy.md) and
  [methodology.md](methodology.md#an-acceptance-threshold-you-invented-is-not-evidence).
- **Player panel actions** (Sprint C2): Set C / Set VC write to the draft. Remove is deliberately
  not offered — on this page the squad is the real team before a deadline, and a removal with no
  replacement is not a move FPL allows.

## `/deadline` stopped planning transfers (2026-09-20)

Sprint 28 had already reduced this page to **one** transfer answer by dropping `TransferPlan` and
keeping the forward path (above). The page now has **none**: the "Transfer call" settings card and
the `TransferPath` block below it are gone, replaced by a single **"Plan Transfers and Chip
Strategy"** link in the Chip call card's header, pointing at `/transfers/?draft=…`.

The reason is not screen space. The path card ran `optimizeTransfers` a second time — ~1,875
`simulateTransfers` calls — produced a recommendation, and its "load" action then navigated to
`/transfers` **with an empty basket**. The second engine run bought nothing the destination page
does not do itself, and the handoff dropped its own result on the floor. One link is the honest
version of what the card was for.

`flex-wrap` on the header row rather than a same-line pairing: the button is 218px and this rail is
360px, so it wraps below the heading by design rather than crushing it — the
[design-system.md](design-system.md) rail-width constraint that also drove the "Transfers this
season" move below.

Removing it orphaned a good deal of the page, all taken out with it: `planTransferPath` /
`runTransferPath`, the planning-horizon and decision-margin controls, the `freeTransfers` select
(`/transfers` and `/team` both still set the same persisted value), `wildcard` and its chip-window
fetch, `xpOf`, `seriesOf`, `chipPlanUsable`, `predsFullLoading`, and a `chipContext` memo that
already had no reader *before* this change. **Stage 3b of the staged prediction load stays** — it
fetches the full horizon under the exact cache key `/transfers` and `/chips` already use, so the
new button lands on a warm page rather than a cold one. Net −274 lines.

— [sprints/gw5-check-in.md](../sprints/gw5-check-in.md) §4. See
[transfer-engine.md](transfer-engine.md#one-answer-per-deadline-sprint-28-2026-08-29) for the
Sprint 28 half of this story.

## Mobile declutter of `/deadline` and `/team` (2026-10-10)

Sprint 41 left Deadline unmigrated; below `sm` the page repeated the ContextBar's countdown as a 3xl
clock and stacked a badge row, a paragraph, a status sentence and five BPS rows around the live
total. Now: the duplicate countdown and tagline are hidden (the date stays, short); the squad
dropdown shows only with more than one saved squad; the live total is a centred `HeroStat` with
its explainer as a tooltip and `Provisional` as its caption; player status is a `StatStrip`; the BPS
race is a collapsed card summarised by its leader; the frame around the section is dropped below
`lg` so fixture cards are not cards inside a card. On `/team`, the transfer ledger shows the hit
FPL actually recorded (`event_transfers_cost`; a Wildcard/Free Hit week says "no hit" — the old
"transfers − 1 × 4" read −76 for a 20-player Wildcard) and folds gameweeks with more than three
transfers; the six key numbers are one framed 3×2 block that leads the page above the pitch on
phones; the GW card is a title row plus a three-cell strip. Layout review via the `better-layout`
skill. Desktop layout unchanged, except that the live total's `max-w-2xl` column is now `mx-auto`: left-aligned,
the centred number sat off-centre in a card wider than the column.

## At a glance, above the pitch (2026-10-13)

The Upcoming section opens with a summary before the pitch: the starting XI's xP for the deadline
gameweek (`HeroStat`), an "Edit in Builder" link, and a `StatStrip` of **Flags**, **Captain**
(optimal, or the gain from swapping) and **XI changes** (how many players the model would start
instead). It carries **counts only**. The names and reasons stay in the Captain & starting XI card,
because a first version that also spelled out "Start X, Y · bench Z" repeated the card's amber box
word for word. The figure is the XI you entered, so it differs from the card's model-XI xP on
purpose. There is no transfers link in it: the chip-call card already has one. See
[design-system.md](design-system.md#mobile-chrome-glass-tabs-that-hide-a-header-that-contracts-2026-10-13).

## The ContextBar countdown drops seconds above 24h (2026-09-20)

The sticky countdown described above ran a seconds term at every distance, so nineteen days out it
was a digit changing once a second to say nothing — movement without information, and a re-render
per second to produce it.

`fmtCountdown` (`lib/countdown.ts`) now emits the seconds term only inside `SECONDS_WITHIN_MS`
(24h) and returns `showsSeconds` alongside the text. Both callers — `ContextBar` and `/deadline` —
use that to pick their interval, 1s inside the window and 30s outside it, so the tick rate follows
the smallest unit actually on screen. Boundary checked: `24h+1s → "1d 0h 0m"`,
`23h59m → "23h 59m 0s"`.

Inside a day the seconds are real: that is when "have I got time to think about it" becomes "set
the team now". The threshold is a named constant rather than a magic number, per
[methodology.md](methodology.md).

— [sprints/gw5-check-in.md](../sprints/gw5-check-in.md) §4

## Sources

- [sprints/sprint-33.md](../sprints/sprint-33.md)
- [roadmap.md](../roadmap.md)
- [sprints/sprint-21.md](../sprints/sprint-21.md)
- [sprints/additional-info.md](../sprints/additional-info.md)
- [sprints/sprint-23.md](../sprints/sprint-23.md)
- [sprints/sprint-13.md](../sprints/sprint-13.md)
- [sprints/sprint-28.md](../sprints/sprint-28.md)
- [sprints/mobile-reachability.md](../sprints/mobile-reachability.md)
- [sprints/design-audit-response.md](../sprints/design-audit-response.md)
- [sprints/m9.md](../sprints/m9.md)
- [sprints/gw5-check-in.md](../sprints/gw5-check-in.md)
