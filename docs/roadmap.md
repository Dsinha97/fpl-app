# Roadmap

**Authoritative sprint plan.** Sourced from [update-aug3.md](sources/update-aug3.md) (the owner's revised
feature set, kept unedited) and reconciled against what is actually in the repo.
[updated-plan.md](sources/updated-plan.md) remains the reference for formulas and method; its roadmap table
is superseded by this file. Full per-sprint history moved to [sprints/](sprints/) — see
[docs/README.md](README.md) for the complete documentation index.

**Planning happens in Linear.** This file stays the authoritative record of what happened and
why; the [FPL-App](https://linear.app/dsinha-org/project/fpl-app-83aaf6f4e868) project owns what
is *planned* and what its status is. [linear.md](linear.md) maps every issue to its section here —
read it before proposing work, since an item re-prioritised in the dashboard outranks a stale
"Next up" line below.

`update-aug3.md` lists Sprint 4 as "Squad Optimizer"; in this repo that shipped as Sprint 2, and
Sprint 4 delivered the comparison engine and replacement finder, numbered 6 and 7 below. Full
reconciliation narrative: [sprints/additional-info.md](sprints/additional-info.md).

## Sprint index

| Sprint | Theme | Status | Detail |
|---|---|---|---|
| 5 | Scenario Lab & Draft Management | **Built** — `/scenarios`, `lib/squad-score.ts` | [sprints/sprint-05.md](sprints/sprint-05.md) |
| 6 | Player Comparison Engine | **Built** — `/compare`, `lib/scoring.ts` | — |
| 7 | Replacement Finder | **Built** — builder panel, `findReplacements` | — |
| 8 | Transfer Simulator | **Built** — `/transfers`, `lib/transfers.ts` | [sprints/sprint-08.md](sprints/sprint-08.md) |
| 9 | Transfer Optimizer (up to 5 banked FTs) | **Built** — `/transfers` plan panel, `lib/transfer-optimizer.ts` | [sprints/sprint-09.md](sprints/sprint-09.md) |
| 10 | Ownership Intelligence | **Exact-slice built** 2026-08-21 — mini-league EO (`sync-league-picks`, `lib/ownership.ts`), rendered on `/leagues` (2026-08-30). Top-1k sample: **not blocked as an engineering matter** — a 2026-08-30 load test synced league 314 end to end (2000 rank-ordered entries, 30,000 picks, 0 failures in 47s; test data deleted after verification) — and **sampled for real 2026-09-10** (Sprint 36) — 2,000 entries and 30,795 picks, kept this time | [sprints/sprint-10.md](sprints/sprint-10.md), [sprints/sprint-29.md](sprints/sprint-29.md), [sprints/sprint-36.md](sprints/sprint-36.md) |
| 11 | Captain & Bench Optimizer | **Built** — `lib/lineup.ts` | — |
| 12A | Manager Percentile Profile | **Built** — `/team`, `lib/manager-profile.ts` | [sprints/sprint-12.md](sprints/sprint-12.md#sprint-12a--manager-percentile-profile-built) |
| 12 | Chip Strategy Engine | **Built** — `/chips`, `lib/chips.ts` | [sprints/sprint-12.md](sprints/sprint-12.md) |
| 12.5 | PL Team (Club) Manager Intelligence | **Built** — buildable slice only (phases 1/2/7–9); phases 3–6 blocked on validation | [sprints/sprint-12.md](sprints/sprint-12.md#sprint-125--pl-team-club-manager-intelligence-buildable-slice-built-2026-08-07) |
| 12.6 | Defensive Contribution engine fix, plus five surface fixes | **Built** — xP engine v1.4.0 | [sprints/sprint-12.md](sprints/sprint-12.md#sprint-126--defensive-contribution-engine-fix-plus-five-surface-fixes-built-2026-08-08) |
| 13 | Live Matchday Hub | **Built and verified live** 2026-08-21 — GW1 kickoff dry run passed; live card group on `/deadline` (`lib/gameweek-state.ts`) | [sprints/sprint-13.md](sprints/sprint-13.md) |
| 14 | Authentication & Team Sync | **Built**, plus 14.1–14.4 | [sprints/sprint-14.md](sprints/sprint-14.md) |
| 15.5 | Hidden Gems (value-discovery filter) | **Built** — `player_rate_profile`, `lib/hidden-gems.ts`, `/players` + builder filters | [sprints/hidden-gems.md](sprints/hidden-gems.md) |
| 15.6 | Championship cold-start priors (FootyStats PDF drop) | **Built** — xP engine v1.5.0, `external_player_seasons`, 33 players re-primed | [sprints/championship-priors.md](sprints/championship-priors.md) |
| 15.8 | Gameweek planning view, unified player filters, comparison-table fixes | **Built** — `/builder` gameweek dropdown (`squadEventAgg`, `projectionAtEvent`), `components/player-filters.tsx` shared by `/players` + builder picker, `/compare` tie handling | — |
| — | Deadline Hub | **Built** — `/deadline`, read-only over existing engines (`validateSquad`, `optimiseLineup`, `optimizeTransfers`, `benchBoostAt`/`tripleCaptainAt`, `change_feed`); no new sprint number, since Sprints 13/15/17 were all unavailable this week (see below). Extended 2026-08-15: both `/deadline` and `/team` gained a read-only pitch view defaulting to the manager's imported FPL squad, plus a Current squad / Gameweek result switch on `/team` (`lib/manager-picks.ts`) | [sprints/additional-info.md](sprints/additional-info.md) |
| — | Chip strategy planning | **Built** 2026-08-16 — pin a chip to a gameweek (`TeamState.chipPlan`, `lib/chip-plan.ts`), chip-aware `optimizeTransfers`/`simulateTransfers` branches, a bounded forward transfer path (`lib/transfer-path.ts`) sequencing transfers around planned chips, `/chips` → plan pinning. No new sprint number, extending Sprint 12's Chip Strategy Engine and Sprint 9's Transfer Optimizer rather than either alone | [docs/wiki/chip-plan.md](wiki/chip-plan.md) |
| 15 | Action Layer | Not started | below |
| 16 | Notifications & Automation | Not started | below |
| 17 | Historical Analytics & ML | Not started | below |
| 17a | Model Validation (walk-forward backtest) | **Built and run** 2026-08-18 — `ingest-fpl-archive` Edge Function, `scripts/backtest-walkforward.ts`; found the model underperforms a naive last-5-gameweeks baseline out-of-sample in every season tested | [sprints/sprint-17a.md](sprints/sprint-17a.md) |
| 18 | Squad Structure & Chip Sequencing | **Built** 2026-08-19 — Effective Starting XI budget (`lib/squad-budget.ts`), a real chip-sequencing bug fix in `planTransferPath`, calendar-derived chip-sequence presets on `/chips`, and transfer reversibility (`Replacement.exitRoutes`) on `/builder` + `/transfers` | [sprints/sprint-18.md](sprints/sprint-18.md) |
| 19 | Design System & Interaction Feedback | **Built** 2026-08-19/20 — fixed Geist Sans never actually applying, adopted `focus-visible` states app-wide on `/transfers`/`/chips`/`/builder`, stopped `optimizeTransfers`/`runChipEngine` freezing the tab, ranked the cards on `/deadline`/`/transfers`/`/chips`, promoted xP to the dominant number in the player detail panel | [sprints/sprint-19.md](sprints/sprint-19.md), [docs/wiki/design-system.md](wiki/design-system.md) |
| 20 | RSS News Ingestion | **Built** 2026-08-21 — `sync-news` Edge Function, table-driven `news_sources`, tiered player/club entity resolution, `/changes` renamed to `/news` with a Feeds tab, "In the news" on the player detail panel, `/deadline` team-news strip | [sprints/sprint-20.md](sprints/sprint-20.md) |
| 21 | Squad-view fix, Leagues, FDR sorting, League table | **Built** 2026-08-21 — fixed the root cause of `/team`'s stale-XI player-dropping bug (`hasConsistentLineup`, `lib/team-state.ts`), removed the broken "Current squad" mode, added a leagues list to `/team` (`manager_leagues`), FDR search/sort on `/fixtures`, and a new Premier League Table tab | [sprints/sprint-21.md](sprints/sprint-21.md) |
| — | Rivals fixes & card density | **Built** 2026-08-20 — `/team` rivals now sync before writing (a candidate no longer has to be loaded via the main Manager ID form first), a manager with no completed seasons is shown instead of silently dropped, and rivals gained a This season / Career tab; new `CollapsibleCard` primitive repacks `/deadline`, `/transfers`, `/chips` (Sprint 19 ranked these cards but left the packing — dead space next to short cards — unfixed). No new sprint number, a bug-fix/polish pass prompted by the owner using the app | [sprints/rivals-and-card-density.md](sprints/rivals-and-card-density.md), [docs/wiki/manager-profile.md](wiki/manager-profile.md), [docs/wiki/design-system.md](wiki/design-system.md) |
| — | AI-website design audit response | **Built** 2026-08-22 — sticky header + `ContextBar` (deadline countdown, bank, FT) on every page, current-season xG/xA and an xMins/Start% column on `/players`, nine hover-only tooltips converted to touch-accessible `TapToReveal`, focus rings closed on the six pages Sprint 19 didn't reach, `/transfers`' mobile summary ordering and `/compare`'s mobile table scroll fixed. Also verified most of an external audit's P0–P3 findings were false (no gradients, no scroll hijacking, no hover-dimming, FDR palette already correct) and rejected its neutral-palette recommendation. No new sprint number | [sprints/design-audit-response.md](sprints/design-audit-response.md), [docs/wiki/design-system.md](wiki/design-system.md) |
| — | Mobile one-handed reachability | **Built** 2026-08-22 — split `NavLinks` into independently-placeable `DesktopNav`/`MobileNav` and moved the mobile trigger to the header's left edge (was floating mid-header from two competing `ml-auto`s); the drawer became a bottom sheet so all 11 nav links land in the thumb zone regardless of grip; fixed a real "FT 15" bug (`freeTransfersDisplay` in `lib/transfers.ts` — FPL's pre-deadline "unlimited" sentinel was rendering raw) and made free transfers persist from `/deadline`/`/transfers`, plus a new FT control on `/team`; extended `TapToReveal`'s hit area (16px→36px effective) and gave `InfoTooltip` a flip-up when short on room below. No new sprint number, prompted by the owner's own phone screenshot | [sprints/mobile-reachability.md](sprints/mobile-reachability.md), [docs/wiki/design-system.md](wiki/design-system.md) |
| 22 | Navigation & shell | **Built** 2026-08-22 — grouped the 11-link nav into Live/Strategy/Statistics (`@base-ui/react/menu` dropdowns desktop, an expanding-groups left-side drawer mobile, replacing the bottom sheet); moved `/status` into `AccountMenu`; fixed the FT tooltip overflowing off-screen on mobile with a new shared `useAnchoredPanel` hook; removed an internal filename from user-facing tooltip copy | [sprints/sprint-22.md](sprints/sprint-22.md) |
| 23 | Page density | **Built** 2026-08-22 — repacked `/deadline`, `/team`, `/transfers`, `/chips` into the `grid-cols-[minmax(0,1fr)_360px]` two-column template `/builder`/`/transfers` already used; deleted `/team`'s redundant squad list; anchored `/transfers`' replace picker to its row instead of the bottom of the table | [sprints/sprint-23.md](sprints/sprint-23.md) |
| 24 | Expand/collapse polish | **Built** 2026-08-22 — new `ExpandToggle` primitive (36px circular chevron, theme-token colours), grid-rows `0fr`→`1fr` accordion replacing mount/unmount on `CollapsibleCard`, `LiveFixtureCard`, `ClubTacticsGrid`, and the mobile nav drawer | [sprints/sprint-24.md](sprints/sprint-24.md) |
| 25 | Domain cutover + UI defect sweep | **Built** 2026-08-23 — `fpldecision.com` is the canonical host (Cloudflare Registrar, apex canonical, `www` redirected, `wrangler.jsonc` routes); eleven UI fixes across `/deadline`, `/team`, `/fixtures`, `/chips`, `/players` and the nav shell — short team codes replacing truncated names, `/team` squad cards no longer overlapping the pitch, `/fixtures`' schedule brought onto the Sprint 24 expand pattern, `/chips`' dead space and duplicated fixture-flatness note fixed, `/players`' xG/xA moved to per-90, desktop nav hover-open + click-to-solidify, mobile drawer wordmark | [sprints/sprint-25.md](sprints/sprint-25.md), [docs/wiki/deployment.md](wiki/deployment.md) |
| 26 | Casual-user on-ramps + load staging | **Built** 2026-08-23/24 — builder "+" affordance, import-CTA discovery, shared parallelized `lib/player-pool.ts` loader (5s serial → ~1.7s), `/scenarios` freeze fix, staged `/deadline` load, squad Value in the context bar, not-played `–`-instead-of-`0` fix. Two commits with no sprint file at the time, backfilled during the Sprint 27 docs reconciliation | [sprints/sprint-26.md](sprints/sprint-26.md) |
| 27 | Post-GW1 reckoning | **Built** 2026-08-27 — pre-deadline prediction archive (`player_prediction_archive`, urgent: GW2's snapshot was ~26 hours from being lost the same way GW1's was), the GW1 predicted-lineup layer deleted per its own stated expiry, `/review` (what a gameweek's decision actually cost), and the current-season xP blend built and measured against a real walk-forward sweep — does not clear the gate (2024-25's bias worsens), not shipped. Docs reconciliation: two stale `Blocked` rows corrected, Sprint 26 backfilled | [sprints/sprint-27.md](sprints/sprint-27.md) |
| 28 | Live/upcoming split, one transfer answer, scenario actuals | **Built** 2026-08-29 — `/deadline` split into collapsible Live GW and Upcoming GW sections ordered by a new `livePhase` (`CollapsibleCard` gained a controlled mode, a `section` tier, `inert` collapsed bodies, and stopped clipping the pitch's player-detail popover); `TransferPlan` removed from `/transfers` and `/deadline` so the transfer path is the single answer, after fixing three real defects in it (hardcoded horizon 5, missing `decisionMargin`, and a roll branch that carried next gameweek's squad forward at zero cost); `/scenarios` gained an xP / Points-scored toggle over a new `lib/scenario-actuals.ts`. Prompted by the owner using the app during a live gameweek | [sprints/sprint-28.md](sprints/sprint-28.md) |
| 29 | Price sampling, mini-league EO, transfer tracking, layout/feed fixes | **Built** 2026-08-30 — price-change prediction steps 1–2 (bounded ~2h ownership watchlist, `lib/price-watch.ts`'s progress-to-threshold tool on `/players`/`/transfers`); new `/leagues` wires up Sprint 10's already-shipped `lib/ownership.ts` engine and `sync-league-picks` pipeline (never previously called from the app) into a real EO table; re-importing an FPL squad now overwrites the existing draft instead of minting a new one (`resolveImportTarget`), and `manager_transfers` (already written, previously empty) is rendered as a season transfer ledger on `/team` with a snapshot-diff reconciliation check; `/deadline`'s countdown inlined and its watch cards moved below the Live section via a generalised `sectionOrder`; `/review` moved from Live to Strategy nav; `change_feed` no longer double-reports one FPL update as both a status and a news row, and both `/news`/`/deadline` dedupe the FFS RSS triplication. Also fixed, found mid-sprint: `/fixtures`' league table was reading FPL's own `teams[].played/win/...` fields, which the live API never populates in-season — now derived from finished `fixtures` instead (`deriveStandingsFromFixtures`). | [sprints/sprint-29.md](sprints/sprint-29.md) |
| 30 | xP comparison form-blend (attempt 2) + a real-money accounting bug chain | **Built** 2026-08-30/09-02 — `/compare`'s `COMPARISON_WEIGHTS` restored to the plan's full five-term weighting once `form` data is present (see "Next up" below); a per-position bias-correction sweep added to `scripts/backtest-walkforward.ts` found no weight clears the gate, not shipped; `findReplacements`/`replacementLegality` and `/builder`'s picker sort column fixed. What looked like a settled "squad value already correct" turned out to be one level too shallow: chased into a real bug chain (Bank/affordability mixing sell-value and purchase-price bases, FPL's own `transfers.value` disagreeing with real per-player selling prices, `validateSquad`'s over-budget false positive, `freeTransfers` reading `limit` instead of `limit − made`) ending in `TeamState.bank` becoming the stored primitive instead of a residual derived from a frozen total | [sprints/sprint-30.md](sprints/sprint-30.md) |
| 31 | Chip awareness end to end, display-only custom FDR, public-repo pre-flight | **Built** 2026-09-03 — the owner played Triple Captain, pasted the JSON, and nothing acknowledged it. The parse was fine; three things downstream were not: nothing rendered `activeChip` anywhere, `chipAt` (the fact-beats-plan reconciler) had **zero callers** so the projection scored the squad as if the captain were merely doubled, and the chip had no gameweek of its own so a stale draft would claim it live in the *next* gameweek. Fixed with `TeamState.activeChipEvent` (from `played_by_entry`), a `multiplier`-based cross-check that proves 3xc/bboost from the payload's own arithmetic rather than an unverified `status_for_entry` enum, `fplActiveChipAt`/`chipEntriesInForce`, a status pill on `/deadline`, a Chip field in the ContextBar, and `chipLabel` replacing the raw `3xc` slug on `/transfers`/`/review`. Also: a strength-derived FDR on `/fixtures`, **display-only** because `teams` carries no strength history and so it cannot be backtested at all; and the three public-repo blockers settled | [sprints/sprint-31.md](sprints/sprint-31.md) |
| 32 | Edge Function lockdown | **Built 2026-09-05, fully deployed and verified 2026-09-06** (Sprint 34; see sprint-32.md §5c) — every `/functions/v1/` endpoint was callable by anyone holding the publishable key, which is public by design. Split by caller: eight cron-only functions now require an `x-cron-secret` header minted by `invoke_sync` from Vault (`_shared/cron-auth.ts` — the inverse of Sprint 31's verdict on the publishable key, for the inverse reason: this secret has no public copy, so hiding it *is* the mechanism), and the two browser-invoked ones get `verifyUser` plus a per-user rate limit off a new `sync_runs.invoked_by`, with the limit a `game_settings` input derived from the busiest 10-minute window ever observed (27 calls) rather than a tuned constant. The scope doc named one `?force=1` self-gate bypass; grepping found **five**. `sync_runs`' public-read policy meant `invoked_by` would have published user ids, fixed with a column-level grant. CORS tightened off `*` for the browser-facing pair only and correctly labelled defence-in-depth; `verify_jwt` made explicit per function in `config.toml`. Deployment was an owner action in a fixed order (Vault secret, migration, then functions — the reverse silently 401s every cron job): steps 1-2 and 2 of 10 functions landed 2026-09-05, the remaining eight on 2026-09-06, when the verification gate was also run for the first time and caught `sync-manager` failing to boot on a bad import | [sprints/sprint-32.md](sprints/sprint-32.md) |
| 33 | Four page merges | **Built** 2026-09-05 — /compare became a slide-over panel on /players (`components/compare-panel.tsx` + a new `components/ui/slide-over.tsx`, lifted out of `MobileNav` where the app's only real drawer was inlined); /chips became the "Chip timing" tab on /transfers, taking the draft as a prop so one Squad selector governs both; /review moved under /team's gameweek selector, which was already a past-gameweek view; /status became the "Pipeline" tab on /settings. Each removed a duplicated loader or a second source of truth: /players and /compare fetched the same five tables and drew two horizon controls that couldn't agree, and /review's event picker could disagree with /team's. Two defects fell out — `toScoredPlayer` passed `pointsPerGame: null` only because the column wasn't selected, and folding /status behind /settings' sign-in wall would have taken a public page private (the auth gate is now scoped to the two tabs that need it). Four redirect stubs preserve `?ids=`/`?draft=`/`?event=` | [sprints/sprint-33.md](sprints/sprint-33.md) |
| 35 | Results-derived FDR | **Built and measured 2026-09-06 — the method works, and it still does not ship.** `lib/fdr-derived.ts` reconstructs both sides of every fixture from `player_gameweek_stats` (`fixtures` holds only 2026-27, so `deriveStandingsFromFixtures` cannot be walked over past seasons), rates opponents rolling and within-season shrunk toward the league mean, and bands to 1-5 by quintile. Improves MAE and r against the harness's neutral `fdr=3` in all four seasons, and a **shuffled control** — same rating values, team mapping destroyed — is worse than neutral everywhere, so the signal is real. **Not shipped:** the baseline is neutral, but production `fdrRun` uses FPL's *official* FDR, so derived-beats-official is untested. Also fixed a venue double-count that had roughly halved the effect | [sprints/sprint-35.md](sprints/sprint-35.md) |
| 34 | Post-GW3: accuracy scoreboard, 2026-27 in the model, Sprint 32 finished | **Built 2026-09-06** — GW3 finishing cleared the accuracy scoreboard's own stated blocker (≥2 gameweeks both archived *and* scored), so `lib/prediction-accuracy.ts` finally has a caller; a 1000-row cap bug in `loadArchivedEvents` would have silently halved its sample. 2026-27 added as a fourth walk-forward target plus a narrow `currentSeasonScope: "minutes"` blend — `scope=all` clears 2 of 4 seasons and `scope=minutes` 2 of 4 at w=0.3, **neither ships**. (The narrow scope's apparent 3-of-4 advantage came from the corrupted harness inputs this sprint also found, and does not survive the fix — it is untested, not supported.) Sprint 32's last eight functions deployed and its never-run verification gate executed, which caught `sync-manager` failing to boot | [sprints/sprint-34.md](sprints/sprint-34.md) |
| 36 | Historical decision analytics, a two-way Telegram bot, and the Todo sweep | **Shipped 2026-09-10.** All four phases built, merged and deployed the same day; every owner action closed except the CLI deploy, parked with DSI-55 — scoped from the Linear Todo column (six issues promoted out of Backlog that day), tracked as [DSI-74](https://linear.app/dsinha-org/issue/DSI-74). Four phases, each a stopping point. **Phase 1 built:** `lib/decision-analytics.ts` + a `/team` panel — captain success, transfer success over a user-set horizon, chip ROI, rank progression, no migration (`manager_chips` gets its first reader). The captain comparison moved out of `lib/gameweek-review.ts` rather than being duplicated, gained an *effective* (×multiplier−1) gap in place of a raw difference, and kept the starting XI as its benchmark — the scoped widening to all 15 was dropped, since an armband on a benched player earns nothing unless FPL subs them on. Verified against entry 274486 before the UI existed: GW3 reconstructs FPL's own 52 and its bench 18 exactly. **Phase 2 built:** `/team` rivals can be taken from a league's own table — one `addRivalById` path shared by the manual add and a capped, sequential batch, with a 429 handled as its own outcome that names which rivals landed. 8 of the owner's 13 leagues hold no synced standings, so the never-synced case gets a message naming the fix rather than an empty list; league 314 being among them independently corroborates DSI-60. **Phase 3 built and deployed:** Telegram in **both** directions — a cron-only `notify` over an outbox whose composed dedupe key is the feature, plus a `telegram-webhook` answering `/team`, `/points`, `/fixtures`, `/leagues` from already-computed rows only. Tables and Vault accessors applied and RLS verified across two authenticated users and anon (12 checks, including the unique index that makes two accounts claiming one chat unrepresentable); `@fpl_decision_bot` is live: both secrets held in Vault and never handled outside Postgres (the webhook secret was generated there and setWebhook is itself a database function), both functions deployed, the webhook registered with `allowed_updates` narrowed, and `notify` on a 15-minute schedule with its first `invoke_sync` run returning success. Verified negatively too: the webhook 401s a missing or wrong secret token, an unlinked chat reads nothing, and `notify` 401s the publishable key. **Phase 4 measured, and two of three notes turned out differently from what they implied:** the `verify_jwt` posture buys *no* access control (the publishable key is public, so both settings end at the same cron-secret check) — the real difference is an invocation spent before rejection, so the flip is cost and consistency, not hardening, and belongs in a CLI deploy rather than a 40KB inline re-upload of two cron functions; `scratch-path-test` is confirmed live, unauthenticated, and returns `hi` — open but leaking nothing, still an owner-only delete; and the 429's *counting* half is now proved in SQL (flips at exactly 30, window and per-function scoping correct), leaving only the HTTP render for a browser. League 314 confirmed at 0 rows. The three console/decision items (league 314 sampled and kept, custom SMTP, Sprint 32's deliberate gaps including a now-cheap proof of the 429). The two-way requirement came from DSI-65's Linear **comment**, not its description — the reason `/start-sprint` now reads comments | [sprints/sprint-36.md](sprints/sprint-36.md) |
| M9 | Design audit — every screen | **Built** 2026-09-13 — primitives adopted app-wide (`Button` 1 → 20 files, `DataTable` 0 → 14, raw `<td>` count 0), per-screen visual passes, and the feature-shaped items the audit raised. Two things the sprint had to build first: a seeded signed-in test account and scripted `Screens/` captures | [sprints/m9.md](sprints/m9.md) |
| 37 | M9 design-audit Todo sweep — interface, writing, animation | **Built and verified 2026-09-18** — 13 independent follow-ups from M9's scope reviews (`better-interface`, `better-writing`, `animate`, `emil-design-eng`), scoped from the whole Linear Todo column. Three phases: interface/a11y (contrast, aria-label, focus ring), writing (four tooltip/copy fixes), animation (six motion gaps, incl. the shared `TapToReveal`/`FilterDisclosure` hook). One item's fix (`components/transfer-plan.tsx`'s half of DSI-149) landed on a component Sprint 28 already removed from every route — correct but currently unreachable | [sprints/sprint-37.md](sprints/sprint-37.md) |
| 39 | Player-profile bug sweep, prediction-pipeline reliability, expected-minutes cohort split | **Built and shipped 2026-09-21** — DSI-181 (7 Sprint-38 UI bugs, verified live in the preview browser), DSI-142 (`generate-predictions` 401s: bounded retry on a transient RPC error, `sync_runs` row written even on denial), DSI-178 (appeared/no-show + GKP cohort split and a start-probability Brier score added to `scripts/backtest-walkforward.ts`, run live against real data). DSI-55 reviewed alongside and rescoped, not built — see below | [sprints/sprint-39.md](sprints/sprint-39.md) |
| — | Swipe-to-dismiss gestures | **Built and shipped 2026-09-21** — `components/ui/slide-over.tsx` (the shared panel behind `MobileNav`, the mobile player card, and the compare panel) gained real `AnimatePresence` exit animations plus direction-aware swipe-to-dismiss: nav drags left, compare drags right, the player-card sheet drags down, each closing the way it opened. Added the `motion` dependency for this — the repo had no gesture library. A degenerate point `dragConstraints` (the textbook pattern) measurably misbehaved in this environment; shipped with a real-range constraint and an explicit spring-back instead. No new sprint number, prompted by the owner asking for the interface to feel more like a native mobile app | [sprints/swipe-to-dismiss.md](sprints/swipe-to-dismiss.md) |
| 40 | Latency — the shared bundle and the read waterfalls | **Built and shipped 2026-09-24** (DSI-184, PR #36). DSI-56: `next experimental-analyze` showed the engines were already per-route, so latency.md's hypothesis was wrong. The shared cost was `motion` in the nav's `SlideOver` (now lazy, prefetched on idle) and engines reached through the root layout's imports (moved to `lib/transfer-rules.ts`). Every route's first-load JS is down 135–153 KB. DSI-57: false read dependencies collapsed on `/players` (~3.2 → ~1.3 s), `/transfers` (~3.2 → ~2.2 s) and `/team` (~2.7 → ~2.2 s, rendered output byte-identical). DSI-77: dead lint suppressions removed, and the lint verdict made unambiguous. Found and not fixed: the price-watch scan downloads the whole 73k-row ownership table on every `/players`/`/transfers` visit | [sprints/sprint-40.md](sprints/sprint-40.md) |
| — | Search indexing (SEO) | **Built and shipped 2026-09-26** (PR #39) — `app/sitemap.ts` and `app/robots.ts` (both build-time static), and a title, description, canonical, Open Graph and Twitter tags on every indexable route, all driven by `SITE_ROUTES` in `lib/seo.ts`. Personal, auth and redirect-stub routes are `noindex`. A 1200×630 preview card in `public/og-image.png`. Sitemap submitted to Google Search Console (10 pages discovered) and imported into Bing. No new sprint number, prompted by the owner's Search Console submission | [sprints/seo.md](sprints/seo.md) |
| 41 | Mobile redesign — foundation + 3 key screens | **Built and shipped** 2026-10-08 (DSI-214, PR #43) — bottom tab bar (Deadline · My Team · Players · More) + full-page `/more` hub replacing the hamburger drawer below `lg`; `viewport-fit=cover`, class-following `theme-color`, tap/zoom/touch-action baseline; `HeroStat`/`StatStrip`/`FixtureRun` (`components/ui/stat-strip.tsx`) put the key number in a fixed corner; pitch sheet rebuilt after the official app's (action rows, five-stat strip, fixture run), pitch cards to an 11px floor (and a latent pitch-clipping bug fixed); `/players` card rows below `sm` with the sort metric as the hero, a sort sheet and a real zero-results state; the player profile's actions moved to a bottom bar on phones | [sprints/sprint-41.md](sprints/sprint-41.md) |
| 42 | Mobile redesign — Deadline, Transfers, Fixtures, Builder | **Built and shipped** 2026-10-08 (DSI-215, PR #44) — Sprint 41's primitives on the four routes it left: a HeroStat per page (deadline countdown, transfer Net xP, next GW, squad projection), the builder's stat grids as `StatStrip`s, card frames dropped below `sm`, squad/settings/FDR pickers and the transfer replacement picker as bottom sheets; `FilterDisclosure` is a bottom sheet on phones (so `/players` and the builder get it); profile `StatCell`s are hairline-divided rather than nested tiles, 11px floor. Fixed a ~4,800px-wide `/transfers` once a move was queued (result aside missing `min-w-0`) | [sprints/sprint-42.md](sprints/sprint-42.md) |
| 43 | xP component fixes (v1.7.0) — what `positionCalibration` was hiding | **Built and deployed** 2026-10-19 (DSI-219, PR #59, `generate-predictions` v23), from an external model audit whose headline (bench minutes leakage) did not hold but whose instinct (the scalar hides errors) did. Scored per component: defensive contribution was ~3.5× low (a Poisson tail taken at *mean* minutes), assists low (FPL credits more than xA), keeper appearance high (keepers shared outfield minutes in the 990 water-fill), while goals/bonus/saves were already right and the ×1.22–1.27 scalar inflated them. Fixed at source — start/cameo minute states, NB DC tail, assists/xA, a 90-minute keeper budget — and `positionCalibration` dropped to 1.0. Walk-forward: MAE, r and |bias| all better than v1.6.0 in 4/4 seasons; an archive replay agrees on the production population, with two small misses recorded. Still well behind last-5; DSI-186 stays blocked. Side finding for DSI-51: the minutes-scope blend now clears 4/4 | [sprints/sprint-43.md](sprints/sprint-43.md) |

Non-sprint work items, also in `sprints/`: [gw14-check-in.md](sprints/gw14-check-in.md)
(the sixth and seventh live v1.7.0 reads plus the DSI-221 GW14 verdict, 2026-12-09: GW13 MAE 1.134 best on record, model won arm A; GW14 MAE 1.257; DSI-221 goals/assists gap vanished pooled, closed on a null), [gw12-check-in.md](sprints/gw12-check-in.md)
(the fifth live v1.7.0 read, 2026-12-01: lowest r of the five weeks, inside triggers; DSI-221 goals/assists gap near zero pooled),
[gw11-check-in.md](sprints/gw11-check-in.md) (the fourth live read, 2026-11-26), [gw10-check-in.md](sprints/gw10-check-in.md)
(the GW10 model batch, 2026-11-09: DSI-186 gate not met, `scope=minutes` blend clears 4/4 but unshipped, official FDR beats derived), [gw9-check-in.md](sprints/gw9-check-in.md)
(the second live v1.7.0 read, 2026-11-03: bias back to +0.020, MAE 1.151, and the first week a last-5 mean beats the model on MAE and r in arm A), [gw8-check-in.md](sprints/gw8-check-in.md)
(the first live v1.7.0 read, 2026-10-26, with the last-5 comparison on archived xP and a derived-vs-official
FDR preview), [gw7-check-in.md](sprints/gw7-check-in.md) (the GW7 read, 2026-10-20, the first on v1.6.0),
[gw6-check-in.md](sprints/gw6-check-in.md)
(the GW6 read, 2026-10-13: DSI-50 closed, first last-5 baseline on 2026-27) and
[dsi-185-minutes-model.md](sprints/dsi-185-minutes-model.md) (the expected-minutes model, shipped as
v1.6.0 the same day, with its amended gate and one recorded miss), [gw5-check-in.md](sprints/gw5-check-in.md)
(the M6 check-in, the accuracy-scoreboard coverage bug it found, the DSI-54 baseline measurement,
and a batch of `/deadline`/`/team` interface work — 2026-09-20),
[cold-start-patch.md](sprints/cold-start-patch.md)
(empirical-Bayes rate priors — phase 1 built, phase 2 deferred/gated) and
[squad-reconciliation.md](sprints/squad-reconciliation.md) (start/minutes water-fill — phase 1
v1.2.0, phase 2 v1.3.0, both built). Ops log and small finished items:
[sprints/additional-info.md](sprints/additional-info.md).

## Next up

**GW14 check-in run 2026-12-09**, see [sprints/gw14-check-in.md](sprints/gw14-check-in.md). Covers GW13–14 and the
scheduled DSI-221 re-read; no model change, no deploy. GW13: bias +0.070, MAE 1.134 (best on record), r 0.517, and the
model won both MAE and r in arm A for only the second time since GW6. GW14: bias +0.070, MAE 1.257, r 0.465; last-5
won arm A, model won arm B. **DSI-221 closed on a null:** pooled over GW8–14 (n=4,705), goals (−0.007) and assists
(−0.007) are within 0.01 of zero and alternate sign across weeks; clean sheet is +0.042 (down from +0.071 at GW10).
All live integrity checks hold cleanly with 0 outfield start-sum excursions.

**GW12 check-in run 2026-12-01**, see [sprints/gw12-check-in.md](sprints/gw12-check-in.md). Routine read, no model
change. GW12: bias +0.032, MAE 1.243, r 0.436, the lowest r of the five v1.7.0 weeks but inside every trigger;
last-5 won both metrics in arm A, the model won both in arm B. DSI-221: goals and assists were under-predicted for the
third week, so the pooled gaps are near zero (goals −0.007, assists −0.003); clean sheet flipped to over-predicted for
one week but is still +0.052 pooled. Integrity holds and stored params match local key for key; GW11's minutes
excursion did not recur. Next: the GW14 re-read of DSI-221 (~2026-12-08).

**GW11 check-in run 2026-11-26**, see [sprints/gw11-check-in.md](sprints/gw11-check-in.md). Routine read, no model
change. GW11: bias +0.116, MAE 1.331, r 0.445, the weakest v1.7.0 week on MAE and r but inside every trigger; last-5
won both metrics in arm A, the model won both in arm B. DSI-221: goals/assists were under-predicted in GW10–11, so
the pooled gap has halved (goals −0.021, assists −0.012); clean sheet still +0.073. Integrity holds apart from a
rounding-sized excursion (outfield minutes 899.7, start sum 10.006) recorded but not traced. Next: the GW14 re-read of
DSI-221 (~2026-12-08).

**GW10 batch run 2026-11-09**, see [sprints/gw10-check-in.md](sprints/gw10-check-in.md). GW10: bias +0.067, MAE 1.196,
r 0.543 (highest on record). DSI-186 gate **not met** (pooled tie with last-5; the model loses on no-shows and
goalkeepers). DSI-51: `scope=minutes` clears 4/4 seasons but is not shipped: on top of DSI-185's minutes model it adds
0.001–0.006 MAE, so the 4/4 was measuring what DSI-185 already shipped.
DSI-52: official FDR beats derived on 2026-27; derived stays display-only.

**DSI-187 shipped and closed 2026-11-04**, see [sprints/dsi-187-price-watch.md](sprints/dsi-187-price-watch.md): the price-watch reading is
precomputed into `price_watch` on every sample, so `/players` and `/transfers` read ~670 rows instead of 154k.
Readings are identical to the old scan. `notify` deployed as v9; the live trigger and notify's first v9 run were both seen.

**GW9 read 2026-11-03** (the second archived v1.7.0 snapshot), see [sprints/gw9-check-in.md](sprints/gw9-check-in.md).
Bias +0.020, MAE 1.151 (best on record), r 0.523; GW8's +0.084 was mostly the week, and the defensive-contribution
gap closed. The last-5 baseline won both MAE and r in arm A for the first time, and the model lost r in arm B,
so the GW8 note's "model ahead every week" no longer holds. Not the DSI-186 gate. DSI-219 stays In Progress;
the GW10 batch is next, ~2026-11-09.

**GW8 read 2026-10-26** (the first archived v1.7.0 snapshot), see [sprints/gw8-check-in.md](sprints/gw8-check-in.md).
Bias flipped to +0.084 (GW7 on v1.6.0: −0.132; MAE 1.280, r 0.485), and the cause is not a fault: about 71% of
the swing is the mean level falling now that `positionCalibration` is gone, the rest a clean-sheet-heavy,
low-scoring week; a replay of GW8's own inputs gives +0.041. On identical rows the archived xP is level with a
last-5 mean when zeros count and ahead when only played games do. A preview (not the DSI-52 gate, which is
unchanged) found official FDR ahead of the results-derived rating on 2026-27 and derived no longer beating
neutral. DSI-219 stays In Progress; the GW10 batch is next, ~2026-11-09.

**Sprint 43 built and deployed 2026-10-19** (DSI-219, `generate-predictions` v23), see [sprints/sprint-43.md](sprints/sprint-43.md): xP model **v1.7.0** fixes defensive contribution, assists and keeper minutes at source and drops `positionCalibration` to 1.0, gated on the walk-forward harness (4/4 seasons) and an archive replay. Next: run the GW10 batch (DSI-51, DSI-52) on v1.7.0. Bench odds now read the model's stored P(appear), `appearance_probability`, the same PR.

**GW6 read and DSI-185 shipped 2026-10-13.** See [sprints/gw6-check-in.md](sprints/gw6-check-in.md) and
[sprints/dsi-185-minutes-model.md](sprints/dsi-185-minutes-model.md). The fifth scoreboard read closed
DSI-50. The shipped start probability was measured worse than a player's own last-5 starts rate (Brier
0.1760 vs 0.1475 on 2026-27, n=703), so xP model **v1.6.0** (deployed as `generate-predictions` v22)
replaces start share and minutes with an in-season estimate for players with ≥1,200 prior weighted minutes
and ≥3 games this season (235 of 667). The issue's gate was amended to proper scoring rules; four of five
criteria pass and **G4 (calibration-in-the-large) fails in 2023-24 by 0.0010**, shipped with that miss on the
record at the owner's instruction. Still open: re-read the live scoreboard after GW7 and at the GW10 batch;
DSI-186 stays blocked on that.

**Sprint 41 shipped 2026-10-08** (DSI-214, PR #43): the mobile foundation and three key
screens, see [sprints/sprint-41.md](sprints/sprint-41.md). It still owes a check on a real phone
(safe areas, status-bar colour, keyboard).

**Sprint 42 shipped 2026-10-08** (DSI-215, PR #44): its follow-on, moving Deadline, Transfers, Fixtures and Builder
onto the same primitives. See [sprints/sprint-42.md](sprints/sprint-42.md). It needs the same
real-phone check.

**Sprint 40 shipped 2026-09-24** (PR #36). See [sprints/sprint-40.md](sprints/sprint-40.md).
Latency: the shared bundle (DSI-56), the read waterfalls (DSI-57), and lint (DSI-77). It left
three things for the next pick:

- **The price-watch ownership scan** (sprint-40 §3) is now the largest measured latency cost.
  `loadPriceProgress` fetches all ~73k `player_ownership_history` rows on every `/players` or
  `/transfers` visit, and the table grows ~15k rows a day. It needs server-side windowing, and
  the price-watch arithmetic must keep one implementation. Tracked as **DSI-187**. (`notify`'s
  price-proximity alert had the same bug in its own unpaged copy of the read; that one is fixed
  and deployed, see sprint-40 §3a.)
- **DSI-75 is unblocked**: DSI-55 closed 2026-09-24, with the fork-PR approval setting confirmed
  via `gh api`. (DSI-59's `verify_jwt` flip was deployed 2026-09-14 and DSI-59 closed 2026-10-13.)
- **DSI-73 split 2026-09-24.** Its gate pointed at the canceled DSI-53. The gradient-boosted
  minutes model is now **DSI-185**, buildable now against the standing walk-forward gate (per
  cohort plus start Brier). It is the missing fix for the appeared/no-show failure DSI-178
  measured. Accuracy claims are **DSI-186**, blocked by DSI-185 and by beating the last-5
  baseline out-of-sample at the GW10 batch. DSI-50's bias-sign read is not a gate for either.
  *(Update 2026-10-13: DSI-185 was built and shipped as v1.6.0 — see the entry above. DSI-186 remains
  blocked on the post-GW7 and GW10 re-reads.)*

**Sprint 39 shipped 2026-09-21** — see [sprints/sprint-39.md](sprints/sprint-39.md). Three
ready-now items with no data or owner-decision gate, scoped from that day's `/linear-sync`
review: DSI-181 (7 Sprint-38 UI bugs — panel height, tooltip z-index, price-watch loading gap
on `/team`/`/deadline`/`/builder`, club-crest fallback, transfers-tab ownership, sortable
Price Watch column, and a price-proximity Telegram notification built on the flat watchlist
threshold rather than the fitted on-site reading, to keep the Deno boundary's "no modelled
quantity" rule intact), DSI-142 (`generate-predictions` 401s: a bounded retry on a transient
`verify_cron_secret` RPC error, and a `sync_runs` row written even when the cron secret is
rejected, so a refused run is no longer invisible to `/settings` → Pipeline), and DSI-178 (the
expected-minutes cohort-split backtest that replaced DSI-53, canceled the same day once its
precondition was answered "don't refit" — `scripts/backtest-walkforward.ts` now scores
appeared/no-show and GKP×appeared/no-show cohorts plus a start-probability Brier score, run
live against real data and showing the same cancelling pattern DSI-50 found). DSI-55 was
reviewed alongside it and found stale — the repo is already public and secret scanning/push
protection are already enabled — so it was rescoped to a single owner-check (fork-PR workflow
approval) rather than built.

**GW5 check-in run 2026-09-20 — the bias has not flipped sign, but it has collapsed, and the
GW10 `positionCalibration` refit should not run as specified.** See
[sprints/gw5-check-in.md](sprints/gw5-check-in.md). At n=4 the overall bias is **−0.084**
(n=2,330), down from Sprint 34's −0.248 at n=2 — roughly half of which turns out to have been
GW3's *provisional* bonus, since GW2+GW3 on the identical 1,272 rows now reads −0.119. Per
gameweek: −0.150, −0.089, −0.079, −0.006. The decisive finding is structural rather than in the
headline: the model over-predicts non-appearances (**−0.714**, n=1,364) and under-predicts
appearances (**+0.627**, n=1,223), and the two nearly cancel. A multiplicative points scale cannot
separate those, so the open question moved from points calibration to **expected-minutes
calibration**. [DSI-50](https://linear.app/dsinha-org/issue/DSI-50) was **In Progress**, not Done *(closed 2026-10-13 after the GW6 read)* —
GW5's bonus was still provisional at the time of the run and the scoreboard wants a re-read once
`fixtures.finished` flips. The run also found and fixed a real defect: the scoreboard was counting
a partially-synced gameweek's unwritten fixtures as genuine blank returns (PR
[#30](https://github.com/Dsinha97/fpl-app/pull/30)).

**Sprint 38 shipped 2026-09-21** — see [sprints/sprint-38.md](sprints/sprint-38.md). The full
player profile (a three-tab modal reachable from every page, replacing `PlayerDetail`'s "Show full
details" disclosure), the price-watch reading made honest and then shown properly, and an
owner-scoped shortlist. Three findings worth carrying forward: `loadPriceProgress` had been
reading ~2% of its data since Sprint 29 and looked quiet rather than broken (the 1000-row cap,
unpaged); the **UI** (not the model) hid forwards' defensive-contribution column, while the
thresholds themselves — DEF 10, MID 12, FWD 12, measured with zero variance over 677
player-gameweeks — lived in three separate copies and now live in one; and
[DSI-54](https://linear.app/dsinha-org/issue/DSI-54)'s falls classifier **failed its gate** at
every budget, so the shipped reading stays the descriptive heuristic. An earlier run of that gate
appeared to pass, on a feature that differenced across gameweek counter resets — the same defect
that had Palmer reading "expected to fall, −321%" for three days without falling, with the sign
inverted for 89% of players. Fixing it helped the naive baseline more than the model. Still open:
the price threshold scales with ownership (~22k per 1% owned, measured), and the shipped default
is flat.

**Sprint 37 shipped 2026-09-18** — see the index row above and [sprints/sprint-37.md](sprints/sprint-37.md).
All 13 issues (the entire Linear Todo column) plus parent [DSI-176](https://linear.app/dsinha-org/issue/DSI-176)
closed the same day.

**M9 (design audit) shipped 2026-09-13** — see the index row above and
[sprints/m9.md](sprints/m9.md). Both items it left open are now closed by **DSI-141**
(2026-09-13), the mobile pass: the draft-sync failure has a user-visible surface, and the
`/transfers` 5 GW accent keeps `purple-800` in light while dark moves to `--chart-1`. DSI-141
also fixed six phone-only layout defects that M9's own responsive matrix had passed, because its
bar was "nothing overflows" and every one of these fits by scrolling silently instead.

**Sprint 36 shipped 2026-09-10** — see the index row above and [sprints/sprint-36.md](sprints/sprint-36.md). It took the whole Linear Todo column, so the items below are what remains *after* it, not alternatives to it.

### Data-blocked, not work-blocked — a GW5 check-in and a GW10 batch

Three separate model questions are all waiting on the same thing: more scored 2026-27 gameweeks.
None of them needs code written first; each has its harness built and its gate already agreed. They
are grouped here so nobody re-derives them one at a time.

**GW5 check-in — RUN 2026-09-20.** Result and full working:
[sprints/gw5-check-in.md](sprints/gw5-check-in.md); summary under "Next up" above. The original
framing is kept below because the *second* bullet still stands unchanged. Cheap, ~20 minutes, and
it is a *look*, not a decision:

- ~~**The accuracy scoreboard reaches n=4** (GW2-5 archived and scored). Read the sign, not the
  magnitude: the shipped model over-predicted by 0.248 pts/player-fixture across GW2+GW3
  ([sprints/sprint-34.md](sprints/sprint-34.md) §1). If that has held across four gameweeks it is
  probably a real calibration offset rather than noise, and `positionCalibration` becomes worth
  refitting on schedule. If it has flipped sign, GW2+GW3 was noise and the GW10 refit needs
  rethinking rather than running.~~ **Done 2026-09-20.** Neither branch of that gate is quite what
  happened: the sign held but the magnitude collapsed to −0.084, and the residuals split into a
  −0.714 non-appearance cohort and a +0.627 appearance cohort that cancel. **The GW10 refit needs
  rethinking rather than running** — see item 3 below, rewritten accordingly.
- **Nothing else is worth touching yet.** The last-5 baseline needs six *played* gameweeks and
  cannot fire before GW6, which is **2026-10-10** — a three-week international break sits between
  GW5 and GW6, so the gap here is longer than the numbering suggests. Do not read a GW5 blend or FDR
  re-run as informative.

**GW10 batch — after GW10 is scored, ~2026-11-09** (deadline 2026-11-07). This is where the three
open questions actually become answerable, and they share one harness run:

1. **Re-run the current-season blend sweep.** `scope=all` clears 2 of 4 seasons and `scope=minutes`
   2 of 4; both fail on 2026-27, which had two gameweeks of blend evidence. At GW10 it has ~9, and
   the last-5 baseline finally produces rows for it too. The narrow minutes-only hypothesis is
   currently **untested, not refuted** — see [phase-4-model.md](phase-4-model.md#honest-limitations)
   "Attempt 3".
2. **Run the results-derived FDR's real gate: derived vs *official*.** Sprint 35 measured derived vs
   *neutral* and it cleared, with a shuffled control proving the signal is real — but production
   `fdrRun` uses FPL's official FDR, and official-vs-derived is what would justify replacing it.
   Official FDR *is* available for the current season in `fixtures`
   (`team_h_difficulty`/`team_a_difficulty`), so this only ever needed enough scored gameweeks.
   n=471 at GW3 was far too thin. See [sprints/sprint-35.md](sprints/sprint-35.md) §5.
3. ~~**Refit `positionCalibration`**, if the GW5 check-in showed the bias direction holding.~~
   **Rewritten 2026-09-20 by the GW5 check-in, which answered the precondition in a way the item
   did not anticipate.** The direction held, but the aggregate it would be fitted against is now
   −0.084 and ~1.8 SE from zero, and the residuals decompose into two large opposite halves that a
   multiplicative points scale cannot address: non-appearances at −0.714 (n=1,364) and appearances
   at +0.627 (n=1,223). Fitting to the ≈0 aggregate bakes in noise; fitting to the over-prediction
   half makes the played cohort worse. **Do not refit `positionCalibration` at GW10.** What is
   worth measuring instead is **expected-minutes calibration** — `mpg`/`start_share`, the term that
   actually sets the non-appearance half — and, separately, GKP, the one cohort still carrying a
   non-trivial bias of its own (−0.352, ≈3 SE). Both need shaping before they are a gate; neither
   is one yet. See [sprints/gw5-check-in.md](sprints/gw5-check-in.md) §2.

**Do not narrow any gate to let these through.** All three already have a standing gate, and the
project's record on this is that null results were the finding three times over (the blend twice,
the bias correction once). The GW10 run should be reported the same way whether or not it passes.

- **Sprint 32 — DONE. Built 2026-09-05, fully deployed and verified 2026-09-06.** All ten
  `/functions/v1/` endpoints are gated and the verification gate has been run for the first
  time: the eight cron-only functions all return `401 {"error":"unauthorized"}` to the
  publishable key, including all five `?force=1` hatches (closed, not merely guarded —
  `verifyCron` runs before the URL is parsed); the browser-facing pair return their own 401s;
  cron kept succeeding across the deploy; and `anon` can read the Pipeline tab's columns but not
  `sync_runs.invoked_by`. The gate caught one real regression — `sync-manager` failed to boot on
  an import of `int` from `_shared/fpl.ts` (it lives in `_shared/coerce.ts`), a bug `tsc`
  structurally cannot catch since `supabase/functions/**` is excluded from tsconfig; fixed and
  redeployed. **Rate limiting closed 2026-09-06** — two real accounts each pressed `/team`'s
  Refresh, both returned 200 and populated `invoked_by` for the first time (every earlier row
  predates the migration), proving per-user attribution over the live HTTP path; a rolled-back SQL
  simulation with two real `auth.users` ids confirmed the count blocks at exactly 30, stays
  independent per user, ignores runs outside the 600s window, and does not pool across functions.
  The **429 itself is a deliberate gap** — 31 Refresh presses and 31 real FPL round trips to prove
  a string renders, on a path that already fails closed. Note `checkRateLimit` allows the call if
  its count query errors, by design, so the limit is best-effort rather than a hard guarantee.
  **Still open, deliberately:** the `verify_jwt = false` posture on
  `sync-news`/`generate-predictions`, left exactly as found so an ordered deploy would not also
  change the gateway; and `scratch-path-test`, a leftover debug function not in this repo. Full
  results: [sprints/sprint-32.md](sprints/sprint-32.md) §5c.
  **The repo flip is no longer blocked by anything technical — it is purely an owner decision.**

- **Page merges — four done 2026-09-05, three deliberately rejected.** The survey behind them
  is in [sprints/sprint-33.md](sprints/sprint-33.md) §5: `/scenarios` into `/builder`, `/news` into
  `/deadline` and `/leagues` into `/team` were all considered and turned down, so a future pass
  should read that section before re-proposing any of them. Shared state is not shared purpose.
- **A results-derived FDR — built and measured 2026-09-06 (Sprint 35); does not ship.** The signal
  is real: it improves MAE and Pearson r against the harness's neutral `fdr=3` in all four seasons,
  and a shuffled control (same rating values, team-to-rating mapping destroyed) is *worse* than
  neutral everywhere — so the gain comes from the ratings knowing which opponent is which, not from
  feeding `predict` a spread of numbers. Two real defects were caught by validating against live
  data first: a **venue double-count** in the banding (home and away ranked in one pool, so the 1-5
  mostly encoded venue, which `predict` already handles — fixing it roughly doubled the effect), and
  one-sided fixtures in the live season while `sync-player-history` catches up.
  **Why it does not ship:** the baseline is *neutral*, but production `ScoredPlayer.fdrRun` uses
  FPL's **official** FDR. Derived-beats-neutral is measured; derived-beats-official is not, because
  past-season official FDR is not obtainable. **The gate that would justify shipping** is
  derived-vs-official on 2026-27, where official FDR *is* available in `fixtures` — n=471 at GW3 is
  far too thin, so re-run from ~GW10. `priorGames` is deliberately not tuned from these numbers (2
  and 8 clear 4/4, 4 clears 3/4, all within 0.012 on the thinnest season — noise, not structure).
  See [sprints/sprint-35.md](sprints/sprint-35.md).
- **Price-change prediction — steps 1–2 built 2026-08-30, step 3 not started.** The owner wants to
  know whether to transfer now or wait for a price move. Sprint 29.0 built the first two steps of the
  sequence below; step 3 (fitting a classifier) stays out until enough watchlist history has
  accumulated.
  1. **Fix the sampling first — built.** `player_ownership_history` was time-gated to ~20h for every
     player; a bounded watchlist (`cost_change_event <> 0`, or `selected_by_percent` / net-transfer
     thresholds in `game_settings`) now samples at ~2h instead
     (`supabase/migrations/20260830191442_sprint29_price_watchlist.sql`). Verified live: watchlist
     size came back 111 players, not the ~700-player full population.
  2. **Ship the descriptive tool — built.** `lib/price-watch.ts`'s `priceProgress()` reads net
     transfers since a player's last price change and reports a direction and 0–1 progress toward a
     documented, user-adjustable threshold (never a fitted coefficient) — `"unknown"`, not a guess,
     below two post-change samples. Surfaced on `/players` and `/transfers`.
  3. **Fit a model — not started, and may never be.** Gated the way the xP blend was: walk-forward
     over accumulated price history, scored on precision/recall of "rises tonight" against a naive
     top-N-by-net-transfers baseline. If it does not beat the baseline, ship the heuristic and say so.
  See [sprints/sprint-29.md](sprints/sprint-29.md) for the change.
- **Mini-league ownership UI — built 2026-08-30.** Sprint 10's engine and pipeline had shipped with
  nothing rendering them; `/leagues` (`app/leagues/page.tsx`, `lib/leagues.ts`) is that wiring — a
  league picker off `manager_leagues`, standings and EO paged past the 1000-row cap, a sync button as
  the first real caller of `sync-league-picks`, and an EO table with differential/rank-gain per
  player. Verified against real production data: synced a 5-entry league end to end and checked the
  EO math by hand. See [sprints/sprint-29.md](sprints/sprint-29.md). Not built: rivals
  auto-populated from a league's standings, and the Sprint 6 EO-column gap on `/players` — both still
  open if wanted later.
- **Repo going public — all three pre-flight items settled 2026-09-03 (Sprint 31); the switch
  itself is still the owner's to flip.** (1) **PII redacted** — the email is gone from
  `sprints/latency.md` and a repo-wide sweep now returns none; noted-not-changed is
  `fpl-app.deepayansinha.workers.dev` in `sprint-25.md` and `wiki/deployment.md`, a public URL
  that happens to carry the owner's name. (2) **The hardcoded publishable key is consciously
  accepted, no migration** — moving it to Vault would be theatre, since the identical key already
  ships in the deployed browser bundle and is readable off fpldecision.com today regardless of
  who can read the repo; the reasoning is written into the migration header itself. The *real*
  mitigation is `verify_jwt` or rate limiting on the Edge Functions, which is now its own open
  item (below). (3) **The two genuinely FootyStats-derived files are untracked** —
  `extracted/footystats_championship_2025_26.csv` and `extracted/insert.sql`; the roster CSV and
  this repo's own `match_report.json` stay, and nothing about the shipped cold-start priors
  becomes unauditable. Full reasoning: [sprints/sprint-31.md](sprints/sprint-31.md). The branch
  hardening below still needs applying, and publishing remains a deliberate owner action.
  The original scoping, kept for the reasoning behind each item:
  1. **PII.** `sprints/latency.md` contains the owner's email address beside a `user_profiles`
     description. Redact it. It is the only genuine PII in the repo — the FPL manager ID `274486` in
     14 files is public by construction (post-deadline picks are readable for any entry, which is
     Sprint 10's whole premise), and the Supabase project ref is already in the deployed CSP header.
  2. **The publishable key hardcoded in migration `20260803010912_phase1_scheduling.sql`.** Its
     header argues the key is public by design and the functions are idempotent read-only, which
     holds for *disclosure* but not for *abuse* — publishing makes the cron endpoint trivially
     callable by anyone reading the repo. Move it to a Vault secret referenced by name, or accept it
     consciously with rate limiting.
  3. **FootyStats-derived CSVs are tracked** (`docs/Promoted Team Data/`). `.gitignore`'s own note
     records that the source PDFs were excluded partly on redistribution grounds and that "the repo
     is private now, which weakens that half of the argument" — going public re-activates it. Check
     the licence or untrack them.
  Write access after publishing is GitHub's default (public read, write to no one; outside
  contributors can only open fork PRs), hardened with: a `main` ruleset requiring a PR and the
  existing `ci.yml` check, blocking force-push and deletion, **with no administrator bypass**;
  `.github/CODEOWNERS` plus required Code-Owner review; Actions set to require approval for all
  outside-collaborator fork PRs (they would otherwise reach `secrets.NEXT_PUBLIC_*`); secret scanning
  with push protection; and restricted branch creation. A sweep for JWTs, `sk-` keys, PEM blocks and
  `password =` across all tracked files found nothing but `package-lock.json` integrity hashes;
  `.env.local` is confirmed untracked.

  **Turned into a step-by-step runbook 2026-09-03** —
  [sprints/sprint-31.md](sprints/sprint-31.md)'s "Branch-protection runbook", with the exact
  ruleset settings, an equivalent `gh api` call, and the ordering (ruleset *before* the flip, so
  `main` is never public and unprotected). Two corrections to the sketch above came out of writing
  it: the required status check is named **`build`** (the job id), not `ci.yml`/"CI"; and
  **required Code-Owner review and any non-zero approval count are unsatisfiable on a one-person
  repo** — GitHub does not let a PR author approve their own PR, so pairing them with a no-bypass
  ruleset would block every merge. The runbook sets approvals to 0 (the PR requirement itself is
  what forces the diff through CI) and names "a second maintainer exists" as the trigger to raise
  it. "Restricted branch creation" is also dropped: it governs creating branches matching the
  target pattern, which is meaningless on a ruleset targeting only the already-existing default
  branch.

  **Applied 2026-09-03: steps 1–2 only, and the flip is now blocked on something else.** The
  `main` ruleset is live (id `22227209`, no bypass actors, `build` required, force-push and
  deletion blocked) and `.github/CODEOWNERS` is committed. Steps 3–4 turned out to be
  **impossible while private** — GitHub returns 422 for both fork-PR approval and secret scanning
  on a private repo — so the real order is 1 → 2 → flip → 3 → 4, not 1–5. More importantly:
  **items 1 and 3 of the pre-flight above were fixed in the working tree only.** The FootyStats
  CSV blob is still reachable in `9d4fe99` and the owner's email in `cfc5c17`, so publishing
  exposes both regardless of the removals — and the "no JWTs / `sk-` keys / PEM blocks" sweep
  carries the same caveat, since it read tracked files rather than history. **Accepted 2026-09-03**
  rather than rewriting history or republishing from a squash: not worth the cost for one email
  address and 58 rows of derived stats. So **items 1 and 3 above are mitigations, not removals** —
  the working tree is clean and nothing new accumulates, but both remain recoverable via
  `git log -p`. Recorded as such in [sprints/sprint-31.md](sprints/sprint-31.md), which also notes
  that step 4's secret scanning will likely flag the email out of history once enabled: expected,
  close it as accepted. The flip itself is now unblocked and is purely an owner decision.

- **Latency roadmap — `/deadline`, `/builder`, and `/team` fixed 2026-08-27.** Pulled the owner's
  NotebookLM research on web performance into
  [sources/website-optimization.md](sources/website-optimization.md), measured the live site
  instead of applying its advice generically (most of it targets a server-backed OLAP dashboard
  this app isn't), then signed in as the real owner account to close the signed-out blind spot.
  Built: `/deadline` and `/builder` both serially paged `player_predictions` instead of using
  `lib/player-pool.ts`'s already-concurrent `loadPredictionSeries` — routed both through it
  (6.8 s → 3.8 s settle on `/deadline`; ~5.3 s → ~1.9 s on `/builder`'s replace panel), and fixed
  a real latent bug found along the way: the shared loader's concurrent `.range()` pages had no
  `.order()`, so two offset queries had no guarantee of seeing the same row order — verified
  correct with a live-data harness before and after. Separately, `/team` called the `sync-manager`
  Edge Function (a live FPL API re-fetch) on *every* page load while signed in, blocking 3.7 s —
  the owner set the staleness policy directly (sync once a day off-matchday, every 2-minute cron
  tick on one, mirroring `sync-live-gameweek`'s own gating), so a new `sync-claimed-managers` cron
  now keeps claimed managers fresh in the background; `/team` reads pre-synced data instead
  (8.3 s → 5.5 s settle, the `sync-manager` call gone from ordinary loads; the manual Refresh
  button still forces one). Still open: zero `next/dynamic` usage anywhere (every route ships
  ~1.1 MB of raw JS regardless of what it uses), and a serial-waterfall pattern — now confirmed on
  `/team` too, not just `/players`/`/transfers` — among pages' own non-prediction reads. Full
  ranked plan, measured before/after, rejected alternatives: [sprints/latency.md](sprints/latency.md).
- **Custom SMTP for Supabase Auth — unblocked 2026-08-23, not started.** Sprint 14.1 recorded
  the built-in email sender's project-wide hourly cap as unfixable without custom SMTP, which
  needed "a domain we own" for sender verification — `fpldecision.com` (Sprint 25) removes that
  blocker. Not built yet; Google OAuth stays the primary sign-in path either way, so this is a
  quality-of-life item for the magic-link fallback, not urgent. See
  [sprints/sprint-14.md](sprints/sprint-14.md)'s reconciliation note.
- **Blend current-season form into the xP model — built and measured 2026-08-27; does not clear
  the gate, not shipped.** The scope-and-write-up entry that used to sit here is superseded: the
  blend was actually built (`SeasonRow.games`, `deriveRatesWithPrior`'s `currentSeasonRow`/
  `currentSeasonWeight` in `xp-model.ts`, both additive and inert for every existing caller) and
  swept against the real walk-forward backtest (`scripts/backtest-walkforward.ts`, now with a
  genuine within-season accumulation, not just the season-boundary walk-forward it had before).
  MAE and Pearson r both improve in every one of the three backtest seasons at every weight
  tested, but 2024-25's bias magnitude worsens (0.329 → 0.375-0.390) at every weight, and the
  gate needs all three seasons to clear. Full measured table, both real bugs the naive version of
  this would have shipped (a `games`-denominator bug that would have cut a nailed starter's `mpg`
  by ~58% off two gameweeks of data, and a displacement bug that halves the *prior* evidence
  weight the moment any current-season data exists), and the reasoning for not chasing a
  passing weight on 2024-25 alone: [phase-4-model.md](phase-4-model.md#honest-limitations).

  **Attempt 2, scoped 2026-08-29, swept 2026-08-30 (Sprint 30) — neither step ships a model
  change.** Two steps, in order:
  1. **Fix the expired premise — built.** `lib/scoring.ts`'s `COMPARISON_WEIGHTS` dropped FPL's
     `form` term and renormalised over 0.90 on the premise that FPL zeroes `form` between seasons —
     expired at GW1. `ScoredPlayer` gained an optional `form` field, populated only by `/compare`
     (which already fetched `players.form` for its own column); `comparePlayers` uses the plan's
     full five-term weighting when it's present, and the renormalised weights unchanged everywhere
     else. Comparison/ranking layer only, not the xP engine.
  2. **Re-run the sweep with a per-position bias correction — swept, does not clear the gate, not
     shipped.** The blend beats prior-only on MAE/r in every season and fails on bias alone, which
     reads like a fixable calibration offset — so a per-position additive intercept was swept
     alongside `currentSeasonWeight`, fit leave-one-season-out (never from the season it corrects).
     **No weight clears the gate in all three seasons.** The correction learned from 2024-25 and
     2025-26 (both under-predicting, strongly negative bias) overshoots when applied to 2023-24
     (which was already near-zero/slightly over-predicting), flipping its bias to +0.46–0.51 instead
     of correcting it — bias direction and magnitude aren't stable enough across seasons for one
     global per-position constant to fix. The dormant infrastructure (`SeasonRow.games`,
     `currentSeasonRow`/`currentSeasonWeight`) stays in `xp-model.ts`, inert. Full measured table:
     [phase-4-model.md](phase-4-model.md#honest-limitations). Reproduce with
     `npx tsx scripts/backtest-walkforward.ts`, which now sweeps and reports this permanently.

  **Attempt 3, four seasons and a narrow scope — swept 2026-09-06 (Sprint 34), does not clear the
  gate, not shipped.** GW3 finishing made 2026-27 a usable fourth walk-forward target, added to
  `targets` and reported as the weak season it is (three gameweeks: the last-5 baseline cannot fire
  below six, the blend arm has events 2-3 only, n=468). Alongside it, a narrower hypothesis:
  `ShrinkInput.currentSeasonScope` (`"all" | "minutes"`, default `"all"` so every earlier sweep and
  caller is untouched) lets the current season move `mpg`/`start_share` while holding the per-90
  scoring rates at prior-only — on the reasoning that the blend fails on *bias*, bias is a level
  error, level is driven far more by expected minutes than by a per-90 rate, and playing time is the
  one thing a prior season genuinely cannot know. **`scope=all` clears 2 of 4 seasons;
  `scope=minutes` clears 2 of 4 at w=0.3 and 1 of 4 above it; neither ships.** The narrow-scope
  hypothesis is **untested rather than supported** — its apparent 3-of-4 advantage came from the
  corrupted input below and does not survive the fix. Re-run at 8-10 scored gameweeks.
  **Separately, and more important than the sweep: the harness was corrupting its own inputs, and
  fixing it restored the published numbers.** `fetchAll` paged with `limit`/`offset` and no
  `ORDER BY`, so offset pages over `player_gameweek_stats` (10-17 a season) repeated rows —
  2023-24's prior-only arm read n=5710 unordered against n=4515 ordered, ~26% duplicates corrupting
  every statistic. Same defect CLAUDE.md records for `lib/player-pool.ts`; the harness predated the
  rule. `order` is now required at all six call sites and two consecutive full runs are
  byte-identical. The corrected figures land on the originally published ones (2025-26 prior-only
  2.491 / 0.153 / −0.539 vs 2.491 / 0.152 / −0.536 published) — **the published tables were right;
  the harness was drifting against itself.** A second, independent defect: position was resolved
  from today's roster, so historical seasons were scored with each player's *present* position,
  affecting 10-13 players a season — now read from that season's archived `raw.position` with a
  roster fallback that is load-bearing for 2026-27. Runs print an input fingerprint so a future
  divergence is attributable. Note an earlier version of this entry blamed departed players being
  dropped by the roster join: measured, that is **zero** players in all four seasons and was not the
  cause.
- **Archive pre-deadline predictions — built 2026-08-27.** `generate-predictions` deletes and
  replaces `player_predictions` wholesale every run, so there was never a record of what the
  model said *before* a gameweek was played — GW1's predictions were gone within the first cron
  tick after GW1 finished, and GW2's were about 26 hours from the same fate when this was found.
  `player_prediction_archive` (public-read/service-write, keyed without `model_version` since
  it's a historical fact) now holds a deadline-gated snapshot per gameweek, written by a hook
  inside `generate-predictions` itself. `lib/prediction-accuracy.ts` joins it to
  `player_gameweek_stats` once a gameweek scores. The scoreboard panel built on it was
  deliberately deferred until ≥2 *scored* gameweeks existed, and **shipped 2026-09-06** on
  `/settings` → Pipeline once GW3 finished — see the Sprint 34 row above. RLS verified both roles; `accuracyStats` lifted out of the backtest script into
  `lib/stats.ts` so the walk-forward harness and this scoreboard score residuals identically.
- **`/review` — built 2026-08-27.** New route: what a gameweek's decision actually cost, in terms
  named separately rather than netted — points/rank movement, the captain call vs. the
  best-in-hindsight starter, bench points recovered by a projected auto-sub vs. still stranded
  (shown alongside FPL's own `points_on_bench`, not reconciled away), and transfers (an explicit
  empty state today — `manager_transfers` has 0 rows). Built entirely on existing primitives
  (`lib/manager-picks.ts`, `lib/gameweek-state.ts` — `loadGameweekState` is event-agnostic, so a
  finished gameweek runs the identical captaincy/auto-sub logic a live one does) — no new table,
  no model risk. `lib/gameweek-review.ts`.
- **GW1 predicted-lineup layer — deleted 2026-08-27, now GW1 is scored.** Built 2026-08-20 as a
  one-off, single-source read (`lib/gw1-lineups.ts`) to fill the one gap the cold-start xP model
  couldn't: which of several similarly-rated squad players actually starts GW1. Fed `riskScore`
  at horizon 1 only — never `xp`. Deleted in one commit per its own stated expiry:
  `lib/gw1-lineups.ts`, `components/gw1-badge.tsx`, `ScoredPlayer.gw1` and its read in
  `riskScore`, the toggle and `gw1_*` fields on `/deadline` and `/transfers`, and
  `PlayerData.gw1_*`/the detail-panel block. `PlayerData.is_rotation_risk` and `RotationIcon`
  predate this and stay — they're for the real Risk Engine once it exists.
- **Deadline Hub — built 2026-08-14.** With Sprint 13 unverifiable, Sprint 15 blocked, and Sprint 17
  unfittable (all three below), a real gap remained: nothing gathered pre-deadline decisions into one
  place. `/deadline` does — live countdown, `validateSquad` legality, per-player availability alerts,
  `optimiseLineup`-driven captain/XI recommendation diffed against the draft's current picks, an
  `optimizeTransfers` call gated behind an explicit "Run optimiser" button (~1,875 simulations),
  `benchBoostAt`/`tripleCaptainAt` for this gameweek only, and a squad-scoped slice of `change_feed`.
  Pure read/render over trusted engines — no new migration, function, or table. Once GW1's first
  fixture goes live this page becomes the natural shell for Sprint 13's `GameweekState`, so
  pre-deadline planning and in-play tracking end up as the same route in two phases. Also extracted
  two duplicated helpers while touching every page that had them: `availabilityFromStatus`
  (`lib/scoring.ts`, was copy-pasted six times) and `loadSeasonContext` (`lib/season-context.ts`, the
  `gameweeks`/`element_types`/`game_settings` fetch that was copy-pasted three times, four counting
  `/chips`' variant) — both now single implementations per CLAUDE.md's "one quantity, one
  implementation" rule.
- **Squad view on Deadline Hub and My Team — built 2026-08-15.** Both pages now default to the
  squad actually imported from FPL (`entryId` recorded on `TeamState`, matched by
  `resolveRequestedDraft`'s new preference — see [sprints/additional-info.md](sprints/additional-info.md)
  for the full naming-consolidation and verification detail) and render it on a read-only pitch
  (`PitchView`'s `LineupResult` prop generalised to a `SquadLayout` so the same component can draw
  either a projection or a known XI). `/team` adds a Current squad / Gameweek result switch, backed
  by new `lib/manager-picks.ts` — summed per-fixture for double gameweeks, XI taken from `position`
  rather than `multiplier` so Bench Boost can't be mistaken for the starting XI, and the displayed
  total is never reconciled with FPL's own gameweek score, since `automatic_subs` isn't synced.
  Verified against a seeded-and-reverted GW1 in Supabase, since `manager_picks` is genuinely empty
  before the real GW1 deadline (2026-08-21).
- **Sprint 13 (Live Matchday Hub) — built and verified live, 2026-08-21.** The GW1 dry-run checklist
  passed against the real opening fixture: `sync-live-gameweek` left its `skipped` branch, a spot-check
  matched FPL's own live feed exactly, and `/deadline`'s new live card group (`lib/gameweek-state.ts`)
  rendered correctly against the owner's real GW1 squad in both themes. The dry run also found a real
  gap — `sync-fixtures` only ran hourly, so `fixtures.started` lagged kickoff by up to ~55 minutes —
  fixed same day with a self-gated 2-minute cadence; see [sprints/sprint-13.md](sprints/sprint-13.md).
- **Sprint 10 (Ownership Intelligence), exact slice — built 2026-08-21.** The same deadline made any
  entry's picks public, not just the top-1k template's, so mini-league effective ownership is now exact
  for the leagues in `manager_leagues` (`sync-league-picks`, `lib/ownership.ts`), rendered on
  `/leagues` (Sprint 29, 2026-08-30). The top-1k sample's blocker has moved: a 2026-08-30 load test
  proved `sync-league-picks` handles league 314 ("Overall", 9.9M entries) at full scale —
  2000 rank-ordered entries, 30,000 picks, 0 failures — so it was never a data/engineering gap,
  just something nobody had run and kept for real (that test's rows were deleted afterward).
  **Run and kept 2026-09-10** (Sprint 36): 2,000 entries, 30,795 picks. See
  [sprints/sprint-10.md](sprints/sprint-10.md), [sprints/sprint-29.md](sprints/sprint-29.md),
  [sprints/sprint-36.md](sprints/sprint-36.md).
- **GW1 live-hub follow-ups — built 2026-08-21, same evening.** Using the app during the real
  opener surfaced four gaps, all fixed against data already in the database (only one new
  column, `player_live_stats.explain`):
  - **Live fixture event detail** — `fixtures.stats` already carried FPL's full goals/assists/
    cards/bonus breakdown; a new shared `LiveFixtures` component renders it on `/deadline`'s
    live hub (squad-aware) and as an expandable row on `/fixtures`' Schedule tab.
  - **`/fixtures` no longer collapses the gameweek being played** — `gameweeks.is_next` flips to
    the *next* gameweek at the current one's deadline, hours before it's played;
    `FixtureSchedule` now keeps a gameweek open while any fixture is genuinely live.
  - **Player detail panel** gained FPL's own live points breakdown (`explain`, stored verbatim —
    never a second implementation of `scoring_rules`), season totals, and DC action counts
    (explicitly labelled actions, not points) on `/team`, `/deadline`, `/builder`, and `/compare`.
  - **News feed duplicates fixed** — BBC's `<guid>` carries a changing `#fragment`, so 46% of
    `news_items` were re-fetched copies of the same article. Fixed at ingestion and cleaned up
    the existing 150 duplicate rows. See [sprints/additional-info.md](sprints/additional-info.md).
- **Sprints 15–17**, not started:
  - **15 Action Layer** — submit lineup, captain, transfers, chips. Always with explicit
    confirmation; credentials server-side only.
  - **16 Notifications** — deadline, injury, suspension, price change, fixture change, new
    recommendation. Email / push / Telegram / Discord.
  - **17 Historical Analytics & ML** — captain success, transfer success, chip ROI, xP accuracy,
    rank progression, recommendation accuracy; then gradient-boosted minutes and injury models.
    Prerequisite: `positionCalibration` is fitted in-sample — refit against real 2026/27 results
    before trusting any accuracy claim. **Sprint 17a (below) now has the walk-forward evidence
    this refit needs** — it does not do the refit itself, on purpose (see sprint-17a.md's
    "explicitly not done" section for why rushing it in the same pass would be a mistake).
- **Finishing passes**, small — do opportunistically rather than as sprints:
  - Sprint 6 gap — EO column (needs Sprint 10); Form term dropped, see `COMPARISON_MODEL_NOTE`.
  - Sprint 11 gap — TeamAttack term dropped until team strength populates (`CAPTAIN_MODEL_NOTE`).

## Blocked, with reasons

| Blocked | Reason | Detail |
|---|---|---|
| `TeamAttackStrength` (attack/defence strength 0 for all 20 clubs) | Still blocked — `strength_attack_*`/`strength_defence_*` are `0` for every club **in-season too**, not just pre-season, and `strength` is `NULL`; checked live against `teams` 2026-09-02, GW3. This is the half the model term needs | [wiki/fpl-api-constraints.md](wiki/fpl-api-constraints.md) |
| ~~Custom FDR~~ **strength-derived one display-only (Sprint 31); results-derived one built and measured (Sprint 35), still not shipped** | The strength-derived rating can never be backtested — `teams` holds one season and strength is a snapshot with no history. The results-derived one **is** backtestable and was: it beats a neutral `fdr=3` on MAE and r in all four seasons, with a shuffled control confirming the signal is real. It is not shipped because the measured comparison is against *neutral*, while production `fdrRun` uses FPL's **official** FDR — derived-vs-official needs the current season and ~GW10 of data. Note `fixtures` holds only 2026-27, so historical scorelines come from `player_gameweek_stats`, not `deriveStandingsFromFixtures` | [sprints/sprint-35.md](sprints/sprint-35.md) |
| ~~Accuracy scoreboard panel~~ **Unblocked and built 2026-09-06 (Sprint 34)** | GW3 being scored took the archive/results intersection from GW2 alone (n=1) to GW2 + GW3 (n=2), which is the condition this row named. Now rendered on `/settings` → Pipeline (`components/accuracy-scoreboard.tsx`) over the already-built `lib/prediction-accuracy.ts`, whose `loadArchivedEvents` had a real 1000-row-cap bug that would have reported GW2 only | [sprints/sprint-34.md](sprints/sprint-34.md) |
| League 314 rank-ordering (top-1k sample) | **No longer a data/engineering blocker — proven working 2026-08-30.** A Sprint 29 follow-up load test synced league 314 ("Overall", 9.9M entries, `game_settings.league_ownership_entry_cap` = 2000) end to end: 2000 rank-ordered entries, 30,000 picks, 0 failures, 47s. Two real bugs were found and fixed at this scale — an oversized `.in()` existence-check query and a live-rank-shift duplicate-key upsert crash, both in `sync-league-picks`. That test's rows were deleted afterward (verification only), leaving `league_entries` for `league_id=314` at 0. **Closed 2026-09-10 (Sprint 36, DSI-60):** the sync was run signed-in and the sample **kept** — 2,000 entries and 30,795 picks. Nothing here is blocked any more; consuming the sample for the risk formula's field-wide EO term is unbuilt work. The exact mini-league slice has its own page, `/leagues` (built 2026-08-30) | [sprints/sprint-10.md](sprints/sprint-10.md), [sprints/sprint-29.md](sprints/sprint-29.md) |
| ~~`sync-live-gameweek` write path~~ **Resolved 2026-08-21.** | Executed for real during GW1: 2,434 successful runs, up to 610 rows/run, first success 2026-08-03 (pre-season dry runs against no live fixtures), real writes from GW1 kickoff. Self-gates back to `skipped` between gameweeks, as designed — the 15,154 `skipped` rows are that gate working, not a stuck function | [sprints/sprint-13.md](sprints/sprint-13.md) |
| Automated FPL credential login | PingOne offers no password grant; the one reachable flow opens with bot detection | [sprints/sprint-14.md](sprints/sprint-14.md#fpl-login-is-blocked--automated-credential-login-not-the-session-handoff) |
| `positionCalibration` — **no longer "needs a refit"; needs replacing with a different question** (2026-09-20) | **Resolved 2026-10-19 (Sprint 43): set to 1.0 in v1.7.0** after the component errors it covered were fixed at source; better than v1.6.0 on MAE, r and \|bias\| in all four walk-forward seasons, see [sprints/sprint-43.md](sprints/sprint-43.md). Original text follows.  Fitted in-sample, and the GW5 check-in now says refitting it is the wrong move rather than a pending one: at n=4 the aggregate bias is −0.084 (≈1.8 SE from zero), and it is the near-cancellation of a −0.714 non-appearance cohort against a +0.627 appearance cohort. A multiplicative points scale cannot separate those. The live question is expected-minutes calibration. Walk-forward evidence remains that out-of-sample the model underperforms a naive last-5-gameweeks baseline in every season tested. **Shaped 2026-09-24:** the minutes fix is DSI-185 (**shipped 2026-10-13 as v1.6.0**, with one recorded gate miss), and accuracy claims are DSI-186 (blocked on DSI-185 and on beating the last-5 baseline at the GW10 batch); see "Next up" | [sprints/gw5-check-in.md](sprints/gw5-check-in.md), [sprints/sprint-17a.md](sprints/sprint-17a.md) |
| ~~Cold-Start phase 2, remaining 66 players + `dc90`~~ **Canceled in Linear (DSI-68), 2026-09-14** | Sprint 15.6 covered 33 of 99 (COV/HUL/IPS, xg90/xa90/yellow90 only) via a one-shot PDF drop; the other 66 (overseas/academy) and `dc90` for all 33 have no fittable source — closed rather than left pending, since no source is expected to appear | [sprints/championship-priors.md](sprints/championship-priors.md) |
| New-manager uncertainty discount (GW1-3 xP penalty) | `pl_managers` has no start date/tenure field — nothing says which club has a first-season manager. Now measurable in principle: Sprint 17a's 4 seasons of per-gameweek data could test "do first-season-manager players underperform their prior rate early on," but needs a tenure source first, and any xP effect is still gated behind the same backtest `μ_fit` needs | [sprints/sprint-17a.md](sprints/sprint-17a.md) |
| Sprint 12.5 phases 3–6 (System Fit multiplier) | **Half-unblocked by Sprint 15.6**: player-side rates (crosses/90, tackles/90, etc.) are now measured for the 58 FootyStats-covered players, but manager-side tactical thresholds are still transcribed opinion, not measured data — the block stands for that reason specifically now, not by default | [sprints/sprint-12.md](sprints/sprint-12.md#sprint-125--pl-team-club-manager-intelligence-buildable-slice-built-2026-08-07) |
| Manager behavioural history (transfers, captains, chips) | FPL API exposes none for past seasons; `manager_picks` FKs to the current season only | [sprints/sprint-12.md](sprints/sprint-12.md#sprint-12a--manager-percentile-profile-built) |

## Decisions that still bind

Live cross-cutting rules, each defined once in the sprint file that built it — this is an index,
not a copy.

- **SquadScore** (points-equivalent term sum) — [sprints/sprint-05.md](sprints/sprint-05.md)
- **TransferGain**, sell-price rule, shared risk exchange rate — [sprints/sprint-08.md](sprints/sprint-08.md)
- **`decisionMargin`** as a disclosed input rather than a modelled `FutureFlexibility` —
  [sprints/sprint-09.md](sprints/sprint-09.md)
- **ChipValue**, one-primitive reuse of `optimiseLineup`/`optimizeSquad` —
  [sprints/sprint-12.md](sprints/sprint-12.md)
- **Empirical-Bayes shrinkage** (`n_eff` / `w_prior` / `mu_post`) for cold-start rates —
  [sprints/cold-start-patch.md](sprints/cold-start-patch.md)
- **Evidence-weighted water-fill invariant** (`solveWeightedWaterFill`) for squad reconciliation —
  [sprints/squad-reconciliation.md](sprints/squad-reconciliation.md)
- **xP engine v1.4.0 calibration factors** (`GKP 1.265 / DEF 1.2241 / MID 1.2238 / FWD 1.2576`) —
  [sprints/sprint-12.md](sprints/sprint-12.md#sprint-126--defensive-contribution-engine-fix-plus-five-surface-fixes-built-2026-08-08)
- **Three-check gate for any new external data drop** (per-player values, genuine origin, no
  overlap with players who already carry PL minutes) —
  [sprints/cold-start-patch.md](sprints/cold-start-patch.md#phase-2--external-league-enrichment-partially-delivered-2026-08-11)
- **A league-translation λ is fitted per metric off a real cross-league cohort, never invented or
  shared across metrics** (xg90 0.200 / xa90 0.280 / yellow90 0.844; a metric with no fittable
  cohort — `dc90` — is left untranslated rather than guessed) —
  [sprints/championship-priors.md](sprints/championship-priors.md)
- **`mergeDrafts`** (unseen draft wins, else newer `updatedAt` wins) — the one merge rule shared by
  file import and cloud sync — [sprints/sprint-14.md](sprints/sprint-14.md)

## Cross-cutting

**Risk formula** (revised spec):

```
RiskScore = 0.30 Rotation + 0.25 Injury + 0.20 Minutes + 0.15 FixtureVariance − 0.10 EO
```

EO is unavailable until Sprint 10, so the term is dropped and the four remaining weights are
renormalised over 0.90 → `0.333 / 0.278 / 0.222 / 0.167`. See `RISK_WEIGHTS` and `RISK_MODEL_NOTE` in
`lib/scoring.ts`. This changed every risk score in the app relative to the previous
`0.35 / 0.30 / 0.20 / 0.15`.

**Horizons** are `1 | 3 | 5 | 8 | 19 | "season"` (`lib/team-state.ts`). Season reads `xp_total` from
`player_xp_horizons`, which now spans the full season (GW1–38 today) rather than stopping at a chip
window — `seasonHorizonNote(windowGws)` discloses the real span and, since the window now genuinely is
the season, warns instead that the far end of a frozen projection is its least trustworthy part.

**Every recommendation returns** recommendation, expected gain, confidence, risk, explanation, and
alternatives. The existing rationale strings in `findReplacements` and the strengths/weaknesses in
`comparePlayers` are the pattern to follow.
