# Log

One line per entry, most recent first.

- 2026-12-17 — [claude] TKT-002 and TKT-015 ingested. **`lineup-captain-bench.md`**: captain-score backtest paragraph (DSI-218: no archive edge for the EV rule, small unvalidated live gain, penalty term unproven, managers beat every rule; `captainScore` unchanged), new source [sprint-captain-ev-backtest.md](../sprints/sprint-captain-ev-backtest.md). **`deadline-and-matchday.md`**: Bench Boost weeks paragraph under Review (DSI-228: `benchScored`, GW15 80 to 96, GW14 unchanged; the Review's captain line left as a labelling difference). `docs/linear.md` Shipped rows for DSI-218 and DSI-228. No timeline entry.

- 2026-12-10 — [claude] `docs/linear.md`: added the Shipped row for DSI-226 (AI chat, PR 74), linking `ai-chat.md`. No topic page changed.

- 2026-12-10 — [claude] **`ai-chat.md`**: key storage rewritten for the passphrase option (a remembered key is now stored AES-GCM encrypted, with an unlock screen; plain-text storage is no longer written). Prompted by the CodeQL clear-text-storage alert on PR 74.

- 2026-12-10 — [claude] New page **`ai-chat.md`** for the `/chat` harness (tools over the existing engines, Full vs Lite mode, session-only key by default, answer checks and their known limits, diagnostics and eval runner); added to `index.md` and `moc/features-and-surfaces.md`. Also corrected the `XP_MODEL_CAVEAT` comment date in `lib/llm/tools.ts` (2026-12-04 to 2026-12-03, the day the caveat was written). No sprint file exists for DSI-226 yet, so the page cites code and the plan list.

- 2026-12-09 — [claude] `GEMINI.md` gained a shared-checkout and attribution rule for Antigravity (tooling only: no wiki topic page, app code or data changed, and no timeline entry was written). Antigravity works in a `.worktrees/antigravity-<topic>` worktree instead of switching or dirtying the shared checkout, claims files first, and prefixes Linear comments with `[antigravity]`. Prompted by the GW14 check-in, where its work landed uncommitted on `main` with no claim and its Linear comments appeared under the owner's name.

- 2026-12-09 — [antigravity] GW14 check-in ingested ([gw14-check-in.md](../sprints/gw14-check-in.md)). **`xp-model.md`**: GW13–14 and DSI-221 verdict subsection (GW13 MAE 1.134 best on record, model won arm A; GW14 MAE 1.257; pooled GW8–14 goals −0.007, assists −0.007, clean sheet +0.042; gate not met, DSI-221 closed on a null; integrity clean). **`roadmap.md`**, **`linear.md`**: updated for GW14 check-in, DSI-221 closure, and DSI-73 parent reconciliation (children DSI-185 and DSI-186 both Done). Folder map regenerated for `plans/agents`.

- 2026-12-09 — [claude] project-brain 0.9.0 `claims` module adopted with `agent_model: equal` (tooling and rules only: no wiki topic page, app code or data changed). Claude and Antigravity are now co-equal contributors with full write access (frozen `docs/sources/`, secrets and the user-approved push/delete gates excepted); `AGENTS.md` roles, `plans/agents/ROLES.md`, `GEMINI.md` and one `CLAUDE.md` line rewritten, `tools/pbconfig.py` updated, `tools/claims.py` and `plans/agents/ACTIVE.md` added. Decision (Claude): full access for Antigravity chosen by the user; secret and push limits kept. Pending acknowledgement.

- 2026-12-01 — GW12 check-in ingested ([gw12-check-in.md](../sprints/gw12-check-in.md)). **`xp-model.md`**: a "GW12" subsection (lowest r of the five v1.7.0 weeks, inside triggers; last-5 wins arm A, model wins arm B; DSI-221 goals/assists gap now near zero pooled, clean sheet flipped sign for one week; params match key for key) and the sources list. No timeline row: nothing changed.

- 2026-11-30 — project-brain 0.7.0 `map` module adopted on `docs/gw11-check-in` (tooling only: no wiki topic page, app code or data changed, and no timeline entry was written). Added `plans/map/` (config, descriptions, generated `folder-map.md`/`.json`) and `tools/build_folder_map.py`, so retrievers can see the 17 git-ignored folders by name and count. The audit against 0.7.0 found `gates` already complete; `wiki`, `agents`, `decisions` and `selfimprove` were left alone because equivalents already exist here. `CLAUDE.md` is 316 lines against the kit's under-200 target; a plan to shrink it is pending.

- 2026-11-26 — GW11 check-in ingested ([gw11-check-in.md](../sprints/gw11-check-in.md)). **`xp-model.md`**: a "GW11" subsection (weakest v1.7.0 week, inside triggers; last-5 wins arm A, model wins arm B; DSI-221 gap halved; integrity excursion untraced) and the sources list. No timeline row: nothing changed. `.pending-ingest` cleared (`gw11-check-in-plan.md` is covered by the check-in; `AGENTS.md`/`CLAUDE.md` were tooling-only and logged 2026-11-19).

- 2026-11-21 — project-brain `gates` module adopted on `chore/project-brain-gates` (tooling only: no wiki topic page, app code or data changed, and no timeline entry was written). Adds `plans/gates.json` and `tools/gate.py` (approval gate on push and PR actions, with a pre-PR wiki-ingest check), plus a root `log.md` and `GEMINI.md` and a marked `.gitignore` block. The wiki, agents, decisions and selfimprove modules were deliberately skipped: the project already has `docs/wiki/`, `.claude/agents/` and `plans-private/Decisions/`. `tools/pb.py` is deliberately untracked (gitignored): CodeQL flagged its audit printing as clear-text logging, a false positive on filenames only, and nothing depends on it. This file stays the project's log; the root `log.md` is the plugin's own. `.pending-ingest` left as found.

- 2026-11-20 — Design-HQ 0.2.0 audit fixes landed on `fix/design-hq-audit-0.2.0` (no sprint file; measurements are in the page). **`design-system.md`**: new "Second Design-HQ pass" section: skip link, the 320px `/builder` overflow (`min-w-0` a fourth time), search label, coarse-pointer targets, keyboard-scrollable tables, rival-removal errors, empty-draft em dash. **`timeline.md`**: 2026-11-20 row. `.pending-ingest` left as found (`gw11-check-in-plan.md`, `AGENTS.md`, `CLAUDE.md` are not part of this change).

- 2026-11-19 — ML explainer landed (`docs/ml-explainer.md`, with a link in `docs/README.md` and a reworded personal-by-design paragraph in `site-explainer.md`), recovered from an unpushed local branch and brought up to date before publishing: model v1.6.0 to v1.7.0 (minute states, negative-binomial DC tail, assists per xA, keeper minutes split, `positionCalibration` 1.0), the GW10 batch results (live pooled tie with last-5, DSI-186 gate not met, official FDR beats derived, blend sweep not adopted), and the `site-explainer.md` claim that the model trails last-5 everywhere. No wiki topic page changed; the claims were checked against `sprint-43.md`, `gw10-check-in.md` and the constants in `xp-model.ts`.

- 2026-11-19 — Agent setup landed on `chore/agent-setup` (tooling only: no wiki topic page, app code or data changed, and no timeline entry was written). `AGENTS.md` gains the multi-agent rules (Claude orchestrator, `worker` and `reviewer` subagents, Antigravity on coding briefs only, write lanes, review before promotion); `CLAUDE.md` gains an Agents sentence and a "Decisions and learning" section; `.claude/agents/` gains `worker.md` and `reviewer.md`; `scripts/agents/` holds a status helper and a trimmed harness (provision, fetch, verify) with 123 tests, including a decision-register helper and scanner (`decisions.py`, with a newest-first mode for this log); `.gitignore` ignores `plans-private/`, where briefs, handoffs and the decision register stay local because this repo is public. The register itself stays local.

- 2026-11-13 — Design-HQ audit fixes landed on `design/contrast-sweep` (no sprint file; the measurements are in the page). **`design-system.md`**: new "Contrast sweep and touch targets" section: ~280 unpaired `text-zinc-500`/`-400` literals moved to `text-muted-foreground` (dark text had measured 3.91:1 and 4.2:1), light `--muted-foreground` `#71717b` to `#676771`, coarse-pointer touch targets on `SegmentedControl`, the context-bar link and the home Manager ID reveal, 9px text to 10px, `/builder`'s `window.confirm` replaced by a `SlideOver`, the radius vocabulary recorded rather than rewritten, and a reverted `Checkbox` halo that double-toggled inside a label. `updated:` bumped.

- 2026-11-10 — GW9 and GW10 check-ins ingested ([gw9-check-in.md](../sprints/gw9-check-in.md), [gw10-check-in.md](../sprints/gw10-check-in.md)). **`xp-model.md`**: GW9 and "The GW10 batch" subsections (scoreboard, v1.7.0 vs older versions on identical rows, DSI-186 gate not met, `minutes` blend redundant after DSI-185, cohort split, integrity re-run) and the stale "GW10 batch remains" line. **`fixture-difficulty.md`**: the DSI-52 result (official beats derived) and the "unshipped pending GW10" line. **`blocked-and-data-gaps.md`**: the two rows that said "testable from ~GW10" now state the result. **`timeline.md`**: 2026-11-09 row. `dsi-187-price-watch.md` in `.pending-ingest` is not wiki material beyond what its roadmap row says; cleared.

- 2026-10-28 — Frontmatter (title, type, tags, aliases, sources, related, updated) and a generated `## Sources` section added to every topic page; `.manifest.json` created for `docs/sources/` (ml-model-audit and website-optimization marked `generated`, the rest `primary`). Dated-claim markers evaluated: no blanket marker. Retro run: no recurring corrections found, no rule changes. `check_vault.py` lint and hash: no findings.
- 2026-10-28 — Audited against the updated second-brain skill. **`AGENTS.md`**: added the v2 stamp, a pointer to load the skill, the Answer footer rule, a "Deliberate differences" section (inline attribution instead of `## Sources`, no frontmatter/manifest yet, evidence levels, short log lines) and the lint step in TIDY. Cleared `.pending-ingest` (its entries were covered by the 10-26 ingest).

- 2026-10-26 — GW7 and GW8 check-ins ingested ([gw7-check-in.md](../sprints/gw7-check-in.md), [gw8-check-in.md](../sprints/gw8-check-in.md)). **`xp-model.md`**: new "first live v1.7.0 read" subsection (bias flip = removed calibration plus a clean-sheet-heavy week, replay agrees, last-5 comparison), and the stale "re-read after GW7" open line updated. **`fixture-difficulty.md`**: GW8 preview subsection — official FDR ahead of results-derived, derived no longer beats neutral on 2026-27, DSI-52 gate unchanged. **`roadmap.md`**, **`README.md`**, **`linear.md`** (not wiki): the two check-ins linked and "Next up" updated.

- 2026-10-19 — v1.7.0 deployed (`generate-predictions` v23). **`xp-model.md`**: deploy line with the first run's keeper-minutes and consistency figures. **`timeline.md`**: unchanged, the 10-19 row already covers the change.
- 2026-10-19 — Bench odds read the model's stored P(appear) (`appearance_probability`, Sprint 43 follow-on on the same PR). **`lineup-captain-bench.md`** and **`xp-model.md`**: the "known gap" lines replaced with the new behaviour and its pre-v1.7.0 fallback. **`architecture.md`** (not wiki): the column added to the `player_predictions` sentence.
- 2026-10-19 — Ingested Sprint 43 (xP v1.7.0) and the ML-model audit source. **`xp-model.md`**: new v1.7.0 section (per-component findings, the four fixes, walk-forward and replay results, the lineup `/72` gap); the Poisson paragraph and the calibration table now point at it, and the "must be refit" line is struck through as superseded. **`lineup-captain-bench.md`**: notes the bench-odds rule now lags the model. **`timeline.md`**: 2026-10-19 row. `dsi-185-minutes-model.md` in `.pending-ingest` was already covered by the 10-13 ingest; cleared.
- 2026-10-18 — Obsidian vault moved to `docs/` (new `docs/.obsidian/`, gitignored). The repo-root vault was drawing about 1,720 notes from outside `docs/` (`node_modules/` package docs and READMEs, 173 `graft/` cards, the local `References/` and `linear-export/` folders, root `AGENTS.md`), which were the ring of loose dots and the stray clusters; the 103 docs notes were already one cluster. `graph-check.mjs` now mirrors Obsidian for that vault: loose dots (no link either way), notes with no inbound link, and links leaving the vault, which the graph hides. It reports 0 loose dots and 0 wiki pages missing `Up:` or a map. The root `.obsidian/` is left in place.

- 2026-10-18 — Graph tidy, repeating the process used on Deepayan's Docs. New `moc/` with four maps (engines-and-model, features-and-surfaces, platform, cross-cutting) taken from `index.md`'s sections, and a "Maps of Content" section in `index.md`. Every topic page now opens with an `Up:` line (home plus one map); no page content changed. **`methodology.md`**: links the 2026-09-28 Linear archive log, which nothing linked. New read-only `.claude/skills/wiki-ingest/graph-check.mjs` and a "Graph check" section in the `wiki-ingest` skill; it reports 0 pages missing `Up:`, 0 pages in no map, and one orphan left alone on purpose (`site-explainer.md`, the owner's own file). Obsidian graph colour groups set locally.

- 2026-10-13 — Ingested the mobile visual pass (PR `feat/mobile-visual-polish`, no sprint file). **`design-system.md`**: new section — translucent bottom tabs that hide on scroll (focus reveals, not `inert`), the contracting header (48/16 hysteresis, logo transform as the only animated cue), `HeroStat` `align="start"`. **`deadline-and-matchday.md`**: the counts-only "at a glance" block and why it carries no names. **`timeline.md`**: 2026-10-13 row. `.pending-ingest` held only `docs/roadmap.md`, already covered by the earlier 10-13 ingests; cleared.
- 2026-10-13 — DSI-59 closed. **`edge-function-security.md`**: the 429's render is no longer unproven (live proof with `max_calls` set to 2: two 200s then a 429; restored to 30). **`roadmap.md`**: the DSI-75 line no longer says DSI-59's flip is pending. **`linear.md`**: DSI-59 moved from Open to Shipped.
- 2026-10-13 — Chip-state follow-ups from the played-chips audit. **`chip-plan.md`**: a follow-ups section (active-chip guard, `chipEntriesInForce` wired for Bench Boost/Triple Captain, in-half pins, stale played-chip loads, quiet past pins, free transfers replayed on `/team` import). No `timeline.md` row beyond the existing 10-13 chip entry.
- 2026-10-13 — Chip plan's collapsed summary now reads `played GWn` for a chip FPL's history reports spent (it said "not planned") and lists only entries in force. **`chip-plan.md`**: one sentence in the spent-chip section. No `timeline.md` row: a wording fix on the 10-13 change.
- 2026-10-13 — Ingested the played-chips fix (PR `fix/played-chips-respected`, no sprint file). **`chip-plan.md`**: new section — a spent chip is spent everywhere (`playedInWindow`/`playedAt`, the engine's `playedChips`, `/transfers`, `/deadline`, `/scenarios`, `/builder`) and two known gaps. **`chip-strategy.md`**: a pointer. **`timeline.md`**: 2026-10-13 row. `.pending-ingest` held only entries the 10-13 ingest already covered; cleared.
- 2026-10-13 — Ingested the GW6 check-in and DSI-185 (`sprints/gw6-check-in.md`, `sprints/dsi-185-minutes-model.md`). **`xp-model.md`**: a sentence in "What it does" (start share and minutes are no longer purely prior-season from v1.6.0), a pointer on the DSI-50 line, and two new sections — the GW6 read and the minutes model (the appeared/no-show split is mechanical, `startBrier` scored the wrong outcome, the amended gate's 4-of-5 result with G4's miss recorded, what shipped as v1.6.0). **`roadmap.md`**: a "Next up" entry, the stale "buildable now" / "In Progress" / "not started" claims on DSI-185 and DSI-50, and the non-sprint list. **`blocked-and-data-gaps.md`**: three stale DSI-185 claims ("buildable now", "must ship", "not started"). **`linear.md`**: DSI-50 and DSI-185 rows. **`timeline.md`**: 2026-10-13 row. `.pending-ingest` cleared.
- 2026-10-10 — Prompt-audit fact fixes (`CLAUDE.md`'s "Next" line now names no sprint; `linear-sync` reads milestone dates from Linear instead of hardcoding them; `signed-in` says "three" gotchas; `verify-rls` names the dev test account) and a `/deadline` desktop fix (the live total's column is `mx-auto`, so the centred number is centred on the card, not on a left-aligned 42rem column). No new pages; **`deadline-and-matchday.md`** gets one sentence.
- 2026-10-10 — Ingested the chip/mobile/notify fix branch (no sprint file). **`chip-plan.md`**: a chip is active only in its own gameweek everywhere (`freeTransfersDisplay` and the chip guards now use `fplActiveChipAt`); one known gap left. **`notifications-and-bot.md`**: `notify` reads the imported draft first, deployed as v8. **`deadline-and-matchday.md`**: mobile declutter of `/deadline` and `/team`, recorded transfer hit. **`design-system.md`**: `HeroStat` `align`/`labelAddon`. **`timeline.md`**: 2026-10-10 row.
- 2026-10-08 — Ingested Sprint 42 (DSI-215). **`design-system.md`**: a new section on the four routes' heroes, flattening below `sm` (including the `max-sm:dark:bg-transparent` cascade trap), the bottom sheets, and the `/transfers` `min-w-0` overflow. **`player-profile.md`**: a note on the hairline `StatCell`s. **`timeline.md`**: a 2026-10-08 row. `.pending-ingest` (`roadmap.md`, `sprints/sprint-42.md`) cleared.
- 2026-10-08 — Ingested Sprint 41 (mobile redesign, DSI-214). **`design-system.md`**: new section on bottom tabs, the More hub, the mobile-native baseline, `HeroStat`/`StatStrip`/`FixtureRun`, and the pitch-clipping bug; Sprint 22's drawer section marked superseded below `lg`. **`frontend-conventions.md`**: a note that `MobileNav` no longer exists. **`player-profile.md`**: a note on the mobile sheet and the modal changes. **`timeline.md`**: 2026-10-08 row. `.pending-ingest` (`roadmap.md`, `sprints/sprint-41.md`) cleared.
- 2026-09-28 — Linear archive (PR #42): 182 closed DSI issues archived to get under the free plan's 250 cap (229 → 47). **`methodology.md`**: a paragraph under "Read the comments, not just the issue" — `scripts/linear-archive.ts` exports descriptions and comments before archiving, FPL-App's record lives at `docs/linear-archive/`, archived URLs still resolve, `/linear-sync` passes `includeArchived`. No `timeline.md` row: tooling, not a change to the app. The `.pending-ingest` entries (`roadmap.md`, `sprints/seo.md`) were already covered by the 09-26 ingest; cleared.

- 2026-09-26 — New workflow `.github/workflows/rebuild-portfolio.yml`: a push to `main` that changes `timeline.md` (or a manual run) POSTs the portfolio's Workers Builds deploy hook, stored as the `PORTFOLIO_DEPLOY_HOOK` secret. The portfolio's FPL case study syncs its Recent Updates panel from `timeline.md` at build time only, so the 09-26 ingest's rows stayed invisible until the portfolio next deployed. `permissions: {}`; push-to-main never runs for fork PRs, so the secret is not exposed.
- 2026-09-26 — Ingested PR #38 (scoped MIT licence) and PR #39 (search indexing), neither of which had reached the wiki. New sprint record `sprints/seo.md` (added to `docs/README.md` and a `roadmap.md` row). **`deployment.md`**: new "Search indexing" section, plus the licence scope under the privacy note. **`frontend-conventions.md`**: new section, "Route metadata lives in a sibling layout". **`timeline.md`**: rows for 2026-09-25 and 2026-09-26. Linear issues created after the fact: DSI-202 (licence) and DSI-203 (SEO), both Done under M8, with rows in `docs/linear.md`.
- 2026-09-24 — Ingested Sprint 39 (the parts the 09-21 entry left out), swipe-to-dismiss, Sprint 40
  and its `latency.md` annotations, the DSI-73 split, and CLAUDE.md's public-repo correction. No new
  pages. **`performance.md`**: new Sprint 40 section (analyzer attribution; `motion` and root-layout
  imports were the shared cost, not the engines; waterfall table; the price-watch scan), and the
  "Still open" list struck through where built. **`design-system.md`**: swipe-to-dismiss (first
  animation library, `AnimatePresence`, real-range drag) and the lazy `SlideOver` split.
  **`frontend-conventions.md`**: `lib/transfer-rules.ts` as the leaf module for anything the root
  layout reaches; a new section, "a supabase-js query doesn't start until something calls
  `.then`"; the `SlideOver` fill-mode claim marked superseded. **`data-pipeline.md`**: the
  ownership-scan cost, and DSI-142 as a fourth "silently does not happen" instance.
  **`edge-function-security.md`**: a failed cron-secret lookup is no longer a denial.
  **`xp-model.md`** and **`blocked-and-data-gaps.md`**: DSI-178's outcome and the DSI-185/186 split;
  DSI-50 recorded as explicitly not a gate. **`notifications-and-bot.md`**: the price-proximity
  alert (flat threshold, by design), and a **live bug found during this ingest**: `priceWatchAlerts`
  reads ownership unpaged, so for the owner's squad it asks for 4,284 rows and gets the oldest
  1,000. **`player-profile.md`**: the rest of DSI-181. **`deployment.md`**: three "the repo is
  private" claims corrected in place. **`methodology.md`**: one new rule, "a plan written from a
  measurement is still a hypothesis about the fix". `timeline.md`: rows for 2026-09-21 (Sprint 39,
  swipe) and 2026-09-24 (Sprint 40). Not rewritten: sprint-39.md's scope line saying the alert
  would read `lib/price-watch.ts` (a historical record; code and roadmap agree it doesn't).

- 2026-09-21 — Ingested Sprint 38 (the player profile, the price reading, and a shortlist), plus the
  Sprint 39 fixes to the same code already in the working tree (DSI-181's price-outlook-loading gap
  and popover panel-height fix — included because leaving them out would have made the new page
  describe code that no longer matches what's shipped). **New page**: `player-profile.md` — the
  three-tab modal and the owner-scoped shortlist; no existing page covered either topic.
  **`data-pipeline.md`**'s price-watch section rewritten in full: three stacked bugs (the 1000-row
  unpaged fetch, the gameweek-counter-reset sign inversion, the flat threshold's wrong *shape*), the
  window-probe measurement that settled it (R²=0.811 falls, R²=0.022 rises), the verdict-ladder
  rename (position, not a false "tonight" prediction), and DSI-54's falls-classifier gate result
  (failed at every budget, heuristic ships, an earlier apparent pass withdrawn as a broken shared
  feature). **`xp-model.md`**: the GW5 check-in's provisional-bonus caveat resolved (re-read at
  locked data came back identical), DSI-53 canceled and spun into DSI-178 by name, and the DSI-179
  finding recorded correctly this time — forwards do score defensive contribution, a UI-side
  threshold copy hid the column, not a model exclusion. **Three new `methodology.md` rules**: "when
  a fitted model beats a naive baseline that shares its inputs, check the inputs first", "compare
  against a fairly tuned baseline, not the thing being replaced", and "a gate on a consequence can
  stay inconclusive while the mechanism is measurable directly" — the three-arm ablation and the
  window probe are the worked examples for the last two. `blocked-and-data-gaps.md`'s price-change
  row split in two (falls answered, rises still held) and `timeline.md` gained a 2026-09-21 row.
  Tidy check: `lib/scoring.ts`'s `XDC_MODEL_NOTE` spot-checked against the new xp-model.ts claim —
  matches, no code fix needed this pass.

- 2026-09-20 — Ingested the GW5 check-in and the coverage bug it found first. **Two new
  methodology rules**, both earned the same day: `methodology.md`'s "A row that exists is not a
  result" (a populated-but-unwritten `player_gameweek_stats` row joins cleanly and reads zero — the
  absence case was already guarded, the presence case was not) and "A correction is only worth
  fitting if it can represent the error" (the residual decomposes into a −0.714 non-appearance
  cohort cancelling a +0.627 appearance one, which a multiplicative points scale cannot express).
  New sections on `data-pipeline.md` ("A played gameweek is not a written one" — the 20h
  `sync-player-history` pass, and the table of which fixture flags do and don't detect it),
  `xp-model.md` (the n=4 check-in, superseding Sprint 34's n=1,272 table, plus the coverage gate
  and a sign typo corrected), `deadline-and-matchday.md` (`/deadline` stopped planning transfers;
  the countdown drops seconds above 24h), `transfer-engine.md` (the `/deadline` recommendation
  count went 2 → 1 → 0, and the narrower rule that replaces "one answer per deadline"),
  `design-system.md` (Sprint 37's sweep, and "a 360px rail is a layout constraint, not a
  container"), `blocked-and-data-gaps.md` (`positionCalibration` unblocked-but-wrong; price
  prediction now blocked for rises only), and two `timeline.md` rows. Also followed the stale
  claim out of the wiki per **Folder conventions**: `roadmap.md`'s GW10 batch item 3 rewritten from
  "refit `positionCalibration`" to "do not", its Blocked row and the M6 gate updated, and three
  `linear.md` rows (DSI-50, DSI-53, DSI-54) corrected. New page in `sprints/`, not the wiki:
  `gw5-check-in.md`. No new wiki page — every topic had a home.

- 2026-09-18 — Sprint 37 (the M9 design-audit Todo sweep) ingested as part of the same pass.
  `design-system.md` gains the system-level rules from its 13 fixes: `text-zinc-400` is illegal in
  light theme (≈2.35:1), `title` is not an accessible name, `transition-all` is banned on the
  shared `Button`, and the `TapToReveal`/`FilterDisclosure` fade as one hook change covering 5+
  call sites. The one fix that landed on a component Sprint 28 had already removed from every route
  (`transfer-plan.tsx`) is recorded on `transfer-engine.md` rather than quietly dropped.

- 2026-09-13 — Ingested M9 (the design audit, never previously ingested) and DSI-141 on top of it.
  New sections on `design-system.md` (the primitives layer and its real adoption counts,
  `SegmentedControl` as the one pick-one control, the accent question settled in two passes, the
  settings-card pattern, `IconSwap`, the overflow affordance, the `+N` chip's two bugs),
  `frontend-conventions.md` (two hard rules: the ancestor chain a scroll container depends on, and
  motion never being load-bearing for reachability), `fixture-difficulty.md` (the CVD measurement
  that redirected the desaturation ask to the venue channel, and the FDR settings card),
  `database-and-rls.md` (DSI-139 — an immutable table plus an upsert), `news-feed.md` ("My squad
  only"), `deadline-and-matchday.md`, `chip-plan.md`, and `decision-analytics.md` (the horizon →
  **Transfers lookback** rename and why identical figures were correct). Two timeline rows. No new
  page — every topic had a home.

- 2026-09-13 — Signed-in testing got a mechanism. Updated `database-and-rls.md` (new "The test
  account" section: the `test@fpldecision.com` fixture, why it's ad hoc SQL and never a migration,
  the Cloudflare Email Routing alias, and the three traps on the magic-link hop) and `CLAUDE.md`
  (the signed-out-blind-spot gotcha now points at the `/signed-in` skill). Companion tooling:
  `.claude/skills/signed-in/`. No new page.

- 2026-09-10 — Ingested the whole Sprint 32-36 backlog (the pending-ingest marker had accumulated
  five sprints plus `roadmap.md`, `phase-4-model.md` and `CLAUDE.md` since the 2026-09-03 pass).
  **Four new pages**, each a topic with no existing home: `edge-function-security.md` (Sprint 32/36 —
  three caller classes, the in-Postgres cron secret and why Vault got the opposite verdict here from
  Sprint 31, the rate limit as a `game_settings` input, the column-level grant on `invoked_by`, the
  CodeQL alert left deliberately open, `verify_jwt` measured); `fixture-difficulty.md` (Sprint 31's
  display-only strength FDR and Sprint 35's results-derived one, together because the interesting
  part is that they are unshipped for *different* reasons); `notifications-and-bot.md` (Sprint 36's
  Telegram bot both ways — the composed dedupe key, the chat-id allowlist as the real access
  boundary, the line the Deno boundary draws around modelled numbers); `decision-analytics.md`
  (Sprint 36 phase 1). All four added to `index.md`, with `timeline.md` gaining rows for Sprints
  31-36 — it had stopped at 2026-09-02.

  **Updated**: `data-pipeline.md` (the `notify` cadence row; `/status` → `/settings`; the
  rivals-never-re-synced fault chain and the sync-health panel it earned; the unpaged
  `loadArchivedEvents` cap bug); `xp-model.md` (the accuracy scoreboard shipping with its production
  figures, the bias **sign convention** stated once — negative means over-predicts — and Attempt 3 at
  the current-season blend, including that the narrow-scope result which looked supportive was
  measuring corrupted inputs); `methodology.md` (seven new rules, the load-bearing ones being the
  scrambling control, "a backtest proves the comparison it ran", the harness input fingerprint, and
  "work that silently does not happen renders as absence"); `database-and-rls.md` (RLS is row-level
  so a column needs a column grant; a unique index as a security boundary; don't CHECK somebody
  else's enum; a trigger-maintained timestamp cannot mean "last succeeded"); `deployment.md` (the
  functions deploy surface — the non-negotiable ordering, the CLI login wrinkles, and the four
  repo-vs-project drifts one deploy would reconcile); `frontend-conventions.md` (Sprint 33's four
  route merges and the three rejected ones); `design-system.md` (`SlideOver`);
  `deadline-and-matchday.md` (`/review` under `/team`'s selector); `ownership-and-leagues.md`
  (league 314 sampled and kept; rivals from a league's standings).

  **Stale claims followed out of the wiki**, per Folder conventions: three rows in
  `blocked-and-data-gaps.md` were wrong rather than merely dated — the accuracy scoreboard shipped
  2026-09-06, league 314 is no longer empty (2,000 entries and 30,795 picks, kept), and the custom
  FDR row said "not started" when two had been built. `positionCalibration`'s row gained the dated
  ~GW10-12 gate. `glossary.md`'s EO and FDR entries both still described the old state and were
  corrected. **`roadmap.md` carried five of its own**, fixed in the same pass: "Sprint 36 is in
  flight" in Next up against a **Shipped** index row; the Sprint 34 index row still quoting the
  narrow-scope blend's pre-correction "3 of 4 seasons" where the body text 250 lines below already
  had the corrected 2 of 4; "the scoreboard panel on `/status` is deliberately not built yet" in a
  section whose own Blocked table says it shipped; and two league-314 entries still reading "back to
  0 rows". Plus one **shipped string**: `RISK_MODEL_NOTE` (`lib/scoring.ts`) told users the EO term
  was omitted because the top-1k sample "is still blocked", which stopped being true on 2026-09-10.
  The term is still omitted — but because nothing *consumes* the sample yet, which is a different
  statement, and the one a reader can act on. `tsc`, lint (0 errors) and `next build` pass.

- 2026-09-03 — Ingested Sprint 31 (`docs/sprints/sprint-31.md`): updated `chip-plan.md` (new "The
  fact half, and how it reaches the numbers" — `fplActiveChipAt`, `activeChipEvent`,
  `chipEntriesInForce`, `chipLabel`, and the fact that `chipAt` had zero callers until now) and
  `fpl-api-constraints.md` (two additions: team strength has **no history**, which is why a
  strength-derived FDR can never be backtested and is display-only; and `my-team` picks carrying
  their own `multiplier` evidence for 3xc/bboost, which beats the never-confirmed
  `status_for_entry` enum). No new page.

- 2026-09-02 — First RETRO pass. Added one rule to `AGENTS.md`'s (previously empty) **Folder
  conventions**: a stale claim gets fixed everywhere it lives — `roadmap.md`, shipped `*_MODEL_NOTE`
  strings, a source spec's banner — not just on the wiki page, and a punch list is the deliverable
  only when TIDY is what was asked for. Earned by the same correction landing twice: the 2026-08-27
  pass fixed a stale `roadmap.md` claim on its own initiative, and the owner asked for the same
  reach explicitly on 2026-09-02. Three other candidates were considered and rejected as either
  already-stated ground rules (correct in place with a dated note; source-spec bodies stay unedited)
  or as belonging to the TIDY job rather than to folder conventions (watching for expired premises).
  The INGEST section's "this wiki only adds and updates pages under `docs/wiki/`" was reworded in
  the same edit, since the new rule contradicted it as written. Also added the team-strength
  reconciliation note to `docs/sources/cold-start-patch-plan.md`'s banner (§13's stated reason has
  partly expired), body left unedited.

- 2026-09-02 — Tidy pass, then ingest of its two consequential findings plus the pending
  `CLAUDE.md`/`roadmap.md`/`phase-4-model.md` entries. **Team strength**: the wiki's blanket "zero
  for all 20 clubs pre-season" claim was checked against the live `teams` table and is now only half
  true — `strength_overall_home`/`_away` are populated for all 20 (2–4 scale, three distinct home
  tiers), while `strength_attack_*`/`strength_defence_*` are still `0` and `strength` still `NULL`.
  Corrected in place with dated notes rather than rewritten, across `fpl-api-constraints.md`,
  `blocked-and-data-gaps.md` (the single blocked row split into an unblocked custom-FDR row and a
  still-blocked `TeamAttackStrength` row), `glossary.md`, `lineup-captain-bench.md`,
  `risk-scoring.md`, `xp-model.md` and `methodology.md`. **Sprint 30** had no wiki presence at all:
  added its form-blend attempt 2 to `xp-model.md` (second failure on the same gap — the blend is not
  one coefficient away from working) and its `sellPrice` call-site fixes to `transfer-engine.md`,
  plus a `timeline.md` row. **New page section** in `frontend-conventions.md` for `TeamState.bank`
  becoming the stored primitive (commit `461a455`), cross-linked from `transfer-engine.md`, with a
  second `timeline.md` row. Also restated the accuracy-scoreboard blocker in terms of *scored*
  gameweeks rather than archived ones — the archive runs one gameweek ahead of what can be scored,
  so the old wording read as met when only GW2 actually has both an archive and a result.
- 2026-09-02 — Follow-up to the pass above, once `sprints/sprint-30.md` was written. `roadmap.md`'s
  blocked table split the same way this wiki'''s did (custom FDR unblocked; `TeamAttackStrength`
  still blocked, and now correctly attributed to the attack/defence split rather than to
  pre-season). The shipped `*_MODEL_NOTE` strings were the user-facing half of the same stale
  claim and were corrected in code — `CAPTAIN_MODEL_NOTE` (`lib/lineup.ts`) no longer promises the
  data arrives "until matches are played", and `COLD_START_NOTE` (`lib/scoring.ts`) and
  `hidden-gems.ts`'''s note now say "in-season as much as pre-season". Sprint 30'''s own detail was
  ingested from the new sprint file rather than the roadmap row: `xp-model.md` gained why attempt 2
  failed (a leave-one-season-out per-position intercept, which overshoots 2023-24 into +0.514 bias
  while clearing the other two — a finding about cross-season bias instability, not a tuning miss,
  and the three-season gate was deliberately not narrowed), and `risk-scoring.md` gained
  `/compare`'''s restored five-term `COMPARISON_WEIGHTS` — "drop, renormalise, disclose" running in
  reverse, since an expired premise leaves a stale disclosure behind. `timeline.md` and
  `transfer-engine.md` re-pointed from the roadmap row to the sprint file. Also **reordered
  `log.md` itself**: 15 entries dated 2026-08-21 and later had been appended at the bottom,
  contradicting this file'''s own "most recent first" rule. Content unchanged and verified
  block-for-block; only order moved.

- 2026-08-30 — Ingested `docs/sprints/latency.md` + `docs/sources/website-optimization.md`, found
  genuinely un-ingested despite sitting in `.pending-ingest` since 2026-08-27 — the ingest passes
  between then and Sprint 28 (2026-08-29) covered Sprints 26/27/28 but skipped this one, confirmed
  by grepping the wiki for `sync-claimed-managers`/`loadPredictionSeries` and finding zero hits
  before this pass. New page `performance.md` (Platform section): the two-pass latency baseline, the
  notebook-recommendations table checked against this app's actual architecture, and what's still
  open (route splitting, unidentified bundle chunks, remaining serial waterfalls on `/players`/
  `/transfers`). `data-pipeline.md` gained a "`/team` no longer syncs on every load" section (the
  `sync-claimed-managers` cron, `_shared/manager-sync.ts` extraction, `hasLiveFixture` shared with
  `sync-live-gameweek`) and an updated function/cadence table row. `deadline-and-matchday.md` gained
  a pointer to `performance.md` from the Deadline Hub section for the serial-pagination fix.
  `deployment.md` cross-linked from its static-export section. `index.md`/`timeline.md` updated.

- 2026-08-30 — Ingested Sprint 29 (`sprint-29.md`, `roadmap.md`, `architecture.md`, `CLAUDE.md`) and
  its same-day follow-up (six defects filed from screenshots after Sprint 29 shipped, appended to
  the same sprint file). `ownership-and-leagues.md` rewritten: "Not yet built" replaced with `/leagues`
  built 2026-08-30 (Sprint 10's EO engine and `sync-league-picks` pipeline had shipped complete with
  nothing calling them), a new "Standings paging rewritten for scale" section documenting the
  concurrent-wave rewrite and two real bugs a 9.9M-entry load test surfaced (an oversized `.in()`
  query, a live-rank-shift duplicate-key crash), and a new "field-wide top-1k sample" section
  correcting `blocked-and-data-gaps.md`'s stale "never synced" reason — the pipeline is now provably
  capable at that scale, just not currently sampled (test data was deleted after verification).
  `risk-scoring.md`'s EO-term explanation corrected to match. `data-pipeline.md` gained a
  `player_ownership_history` watchlist section (the ~20h→~2h bounded-watchlist sampling fix and
  `lib/price-watch.ts`'s progress-to-threshold tool) and a `change_feed` status+news merge section
  (one FPL update no longer double-reports as two rows). `fpl-api-constraints.md` gained a new
  pre-season-field entry for `teams[].played`/`win`/etc. never populating in-season at all (not just
  pre-season) — verified live against the real API — and the derived-standings fix this drove.
  `frontend-conventions.md` gained a section on re-import now overwriting the same draft (previously
  always minted a new one) and preserving `chipPlan`/`pinned`/`notes`/`strategy`, plus real purchase
  price from `manager_transfers` replacing the current-price fallback. `design-system.md` extended
  the Sprint 28 `order`-pattern section to Sprint 29's three-section generalisation, the countdown/
  heading split, and the `/leagues` chevron affordance. `news-feed.md` gained a gotcha for the FFS
  URL-triplication dedup extracted to a shared `dedupeByUrl` and applied to `/deadline` (previously
  only `/news` had it). `deadline-and-matchday.md`'s Review section corrected a stale claim
  (`manager_transfers` "0 rows" — real rows exist since 2026-08-25) and gained a "Transfer ledger"
  section. `index.md`/`timeline.md` updated. `.pending-ingest` cleared — its remaining entries
  (`sprint-26.md`, `sprint-27.md`, `latency.md`, `website-optimization.md`, `sprint-28.md`) were
  confirmed stale leftovers already covered by the two log entries directly above, not re-processed.

  **Tidy pass, not fixed this round:** none of `/leagues`, `performance.md`'s still-open items, or
  the price-watchlist tool have their own `blocked-and-data-gaps.md` row — none currently need one
  (nothing there is blocked), but worth checking once price-change step 3 (the classifier) is
  scoped, since that item is explicitly gated and will belong on that page.

- 2026-08-29 — Ingested `docs/sprints/sprint-28.md` (Live/upcoming split, one transfer answer,
  scenario actuals). New `deadline-and-matchday.md` subsection superseding Sprint 23's live-hub
  rail description — the two-section split, the `livePhase` table, and why `liveStarted` could not
  detect "over" while `data_checked` is the wrong flag to use for it. New `design-system.md`
  subsection for `CollapsibleCard`'s controlled mode and `section` tier, recording two measured
  findings: the `onTransitionEnd`-then-`overflow-visible` fix for the clipped `PlayerDetail`
  popover was built and **does not work** (Chrome resolves an interpolating `fr` track in an
  indefinite-height grid to 0px and never fires `transitionend` for `grid-template-rows`), and
  collapsed accordion bodies had been sitting in the tab order since Sprint 24. New
  `transfer-engine.md` section "One answer per deadline", documenting the three defects in
  `planTransferPath` that were fixed *before* it became the sole recommendation — including the
  roll-branch squad leak, a genuine correctness bug rather than a presentation one. New
  `squad-score-and-scenarios.md` section for `lib/scenario-actuals.ts`, with the counterfactual
  framing stated as a requirement rather than a caveat. `timeline.md` updated.

- 2026-08-27 — Ingested Sprints 26 and 27 (post-GW1 reckoning). `xp-model.md`'s "known, disclosed
  gaps" current-season-form entry rewritten from "proposed, not built" to the measured result: MAE
  and Pearson r improve in every backtest season, but 2024-25's bias worsens, so it wasn't shipped.
  `blocked-and-data-gaps.md`'s League 314 row corrected (the "ties on 0" reason expired with GW1
  being scored; the real current reason is the league has never been synced at all) and a new row
  added for the accuracy-scoreboard panel (data layer done, UI held for ≥2 archived gameweeks).
  `data-pipeline.md` gained a `player_prediction_archive` subsection. `deadline-and-matchday.md`
  gained a "Review" section for the new `/review` route. `timeline.md` and `index.md` updated.
  Also corrected a stale claim this pass found in `roadmap.md` itself (not this wiki, but flagged
  here since it's the same kind of drift): its Blocked table said `sync-live-gameweek`'s write
  path had "never executed", though this wiki's own `data-pipeline.md` already correctly recorded
  it writing 600 real rows at GW1 kickoff — `roadmap.md` just hadn't been updated to match.

- 2026-08-23 — Ingested `docs/sprints/sprint-25.md`'s UI defect sweep half (the domain-cutover
  half was already ingested into `deployment.md`'s "Custom domain" section in a prior pass — only
  `.pending-ingest`'s clear hadn't caught up). New "UI defect sweep (Sprint 25, 2026-08-23)"
  subsection in `design-system.md`: short team codes on `live-fixtures.tsx`/`fixture-schedule.tsx`,
  `FixtureRow`'s last raw `⌃` glyph converted to `ExpandToggle`, `/chips`' dead-space swap and new
  `chipModelNoteSummary` (cross-linked into `chip-strategy.md`), `/players`' xG/xA relabelled to
  per-90, and the mobile drawer wordmark + desktop hover-open nav. New "Two small defects fixed"
  subsection in `deadline-and-matchday.md` (Team news headline cap, `/team`'s fixture-chip fix).
  Added a `timeline.md` row. **Tidy-pass correction**: `frontend-conventions.md`'s "`/players`' own
  data columns" section still described the pre-Sprint-25 `xG (N GW)`/`xA (N GW)` labelling as
  current — corrected in place with a dated note rather than silently rewritten, per this wiki's
  own rule against dropping history.

- 2026-08-23 — `.pending-ingest` cleared. Its remaining entries (`CLAUDE.md`, `docs/roadmap.md`,
  `docs/sprints/sprint-14.md`, and duplicate `docs/sprints/sprint-22.md`/`sprint-23.md`/
  `sprint-24.md` lines) were stale leftovers already covered by prior ingest passes — confirmed by
  `git log`'s ingest entries below and by `grep` finding no un-ingested claims in the current text
  of any of them.

- 2026-08-22 — Ingested CLAUDE.md's card-layout gotcha (the flex-row stretch fix, `self-start`
  alongside the `w-[calc(...)]` basis on `LiveFixtureCard`/`ClubTacticsGrid`) and `roadmap.md` +
  `phase-4-model.md`'s new write-up of the xP model's current-season-form gap. New subsection
  "Expandable-card stretch" in `design-system.md` under Card hierarchy, cross-linked from
  `deadline-and-matchday.md`'s live-hub section. `xp-model.md`'s "Known, disclosed gaps" rewrote the
  one-line "No current-season form" bullet with the structural finding (no read path exists at
  all, not just "hasn't accrued") and a cross-link to the gated proposal in `roadmap.md`/
  `phase-4-model.md`. `timeline.md` updated; `.pending-ingest` cleared. **Tidy note, not fixed this
  pass:** the pinned-squads feature (`TeamState.pinned`, `setPinnedDraft`), the `/players`/`/builder`
  current-season Pts/G/A/Mins columns, and the live-hub points-freeze/FT-badge bug fixes have no
  `docs/sprints/` or `roadmap.md` entry to ingest from — they shipped in code only. Also found
  `log.md`'s actual practice is append-only (newest at the bottom), which contradicts this file's
  own "most recent first" header at the top; not reordered here per the "don't restructure without
  a plan" rule.

- 2026-08-22 — Ingested `docs/sprints/design-audit-response.md` (an external "AI-coded website"
  design audit and the response to it — most of its findings verified false before acting).
  `design-system.md`: extended the "Disclosure" section with a new `## TapToReveal` subsection (the
  nine hover-only sites migrated off native `title`/`cursor-help`), closed the "Follow-on work"
  bullet under "Button and interaction states" that used to list the six pages missing focus rings,
  and added a "Two more mobile-layout bugs, neither about stretch" subsection for the `/transfers`
  order-first and `/compare` table-scroll fixes. `frontend-conventions.md`: added `fmtCountdown` to
  "Shared helpers" and a new "`/players`' own data columns" section for the current-season xG/xA and
  `xMins`/`Start %` additions. `deadline-and-matchday.md`: new subsection on the sticky app-wide
  `ContextBar` that moves the deadline countdown out of this page alone, and the `/` → `/deadline`
  signed-in redirect. `methodology.md`: new "Verify an external claim before implementing it"
  section — the audit's "critical DNS failure" was the auditor's own sandbox having no network, not
  a real outage. `deployment.md`: corrected `_headers`' stale "Cloudflare Pages" comment (this
  project deploys via Workers static assets) and noted the now-explicit HTML `Cache-Control` rule.
  `timeline.md` updated. Two entries in `.pending-ingest` (`docs/phase-4-model.md`, one of the two
  `docs/roadmap.md` lines) were stale leftovers from the prior ingest pass (562978), already fully
  reflected in `xp-model.md`/`design-system.md`/`timeline.md`/`log.md` per that commit's own message
  — treated as already-ingested, not re-processed. `.pending-ingest` cleared.

  **Tidy pass found, not fixed:** `design-system.md` cites `risk-scoring.md` twice (lines ~42, ~273)
  for "the FDR colour system's CVD validation," but `risk-scoring.md` contains no mention of CVD,
  FDR, or colour at all — a broken cross-link, not something this pass introduced. The CVD/ΔE
  validation this claim refers to lives only in `lib/fdr.ts`'s own header comment, never written up
  as wiki prose anywhere. The previously-flagged `frontend-conventions.md` panel-size stale claim
  (states 320×460, code has been 320×340 with a collapsed-by-default toggle since Sprint 21) is
  **still unfixed** — flagged twice now across two ingest passes.

- 2026-08-22 — Fixed both items from the tidy note just above, per owner request. `design-system.md`
  (two occurrences) and `methodology.md` no longer cite `risk-scoring.md` for the FDR colour system's
  CVD validation — corrected to cite `lib/fdr.ts`'s own header comment directly (12.3 ΔE protan
  adjacent-pair separation, 17.4 normal-vision floor), since `risk-scoring.md` never contained this
  content. `frontend-conventions.md`'s player-detail-panel section no longer states 320×460 as
  current — corrected to 320×340 (the real Sprint 21 value, verified directly against
  `PANEL_WIDTH`/`PANEL_MAX_HEIGHT` in `components/player-detail.tsx`), with the 320×460 figure kept
  as the intermediate step it actually was rather than deleted outright.

- 2026-08-22 — Ingested `docs/sprints/mobile-reachability.md` (a follow-on to the design-audit
  response, prompted by the owner's phone screenshot of the mobile nav trigger floating mid-header).
  `design-system.md`: new "Bottom sheet" subsection under Disclosure — the nav drawer's dropdown
  became a bottom-docked sheet (the app's first backdrop, first bottom-anchored popover), and
  `TapToReveal` gained a tap-target floor (a `before` pseudo-element hit-area halo, 16px→36px
  effective on the "?" trigger) plus a flip-up when short on room below. `frontend-conventions.md`:
  new sections for the `NavLinks` → `DesktopNav`/`MobileNav` split (moving a breakpoint-gated
  trigger independently of its sibling desktop row) and `freeTransfersDisplay` in "Shared helpers."
  `timeline.md` updated. `roadmap.md`/`README.md` gained a row each.

  Also fixed a real bug found live, not in a source file this ingest reads: the sticky `ContextBar`
  built the same session as `design-audit-response.md` rendered `TeamState.freeTransfers` raw,
  showing "FT 15" — 15 being `teamStateFromMyTeamJson`'s sentinel for FPL's pre-deadline "unlimited"
  transfer state, not a real count. `freeTransfersDisplay` (`lib/transfers.ts`) is now the one
  shared interpretation; `/deadline`/`/transfers`' FT selects persist via `saveDraft` instead of
  evaporating on navigation, and `/team` gained its own FT control (that page previously never
  loaded drafts at all, only created them). `deadline-and-matchday.md`'s ContextBar section — the
  page the *previous* ingest wrote up — is corrected in place rather than left stale: its old "FT —"
  honesty-gap description no longer matches what the bar actually does since the owner's own rule
  (default 1, shown plainly, ∞ on a wildcard) replaced it.

- 2026-08-22 — Ingested `docs/sprints/sprint-22.md` (Navigation & shell): new `design-system.md`
  subsection "Grouped nav, a left drawer, and one shared anchored-panel hook" — the new
  `useAnchoredPanel`/`useDismissablePopover` hook consolidating `TapToReveal`'s vertical-only flip
  and `FilterDisclosure`'s horizontal-only clamp into one viewport-clamped-on-both-axes
  implementation, the 11-link nav grouped into three `@base-ui/react/menu` dropdowns
  (Live/Strategy/Statistics), `/status` moved into `AccountMenu`, and the FT tooltip's `CLAUDE.md`
  self-reference removed from user-facing copy. **Corrected two stale claims found while writing
  this up**, both predating this sprint: the "Bottom sheet" subsection (added the same day, one
  sprint earlier) is now superseded by the left drawer this section describes, and
  `frontend-conventions.md`'s `NavLinks` split section referenced a "10-item desktop row" that no
  longer exists. Both corrected in place, not deleted. `timeline.md` updated;
  `.pending-ingest` cleared (its two stale entries, `docs/roadmap.md` and
  `docs/sprints/mobile-reachability.md`, were already fully reflected by the prior ingest pass per
  `log.md`'s own entry above — not re-processed).

- 2026-08-22 — Ingested `docs/sprints/sprint-23.md` (Page density): new `design-system.md`
  subsection "Packing, continued" documenting the `grid-cols-[minmax(0,1fr)_360px]` two-column
  template (already used by `/builder`/`/transfers`) rolling out to `/deadline`, `/team`,
  `/transfers`'s replace-picker anchoring, and `/chips`. **Corrected a genuinely stale claim
  predating this session**: `deadline-and-matchday.md`'s "My Team's Squad view" section still
  described a "Current squad / Gameweek result" mode switch that Sprint 21 (2026-08-21) removed
  entirely — an ingest gap from that pass, since Sprint 21's own log entry only mentioned updating
  `frontend-conventions.md`'s `TeamState` section. Corrected in place with a dated note, plus a new
  subsection for this sprint's actual change (the redundant squad list deleted, not just the mode
  switch). New `deadline-and-matchday.md` subsection for the Live hub's own two-column repack
  (BPS-race card narrowed, Price & news watch / Team news moved into the freed rail). `timeline.md`
  updated.

- 2026-08-22 — Ingested `docs/sprints/sprint-24.md` (Expand/collapse polish): new `design-system.md`
  subsection "A real `ExpandToggle`, and a grid-rows accordion" — the new 36px circular toggle
  primitive (`interactive={false}` mode for when a different element already owns the click, to
  avoid nesting a `<button>` inside a `<button>`), and the `grid-template-rows: 0fr → 1fr` animation
  replacing mount/unmount on every card expander in the app. Documents the real hydration-error bug
  this caught in `/transfers`' replace-candidate picker (a button nested inside a button, pre-dating
  this sprint, relocated verbatim by Sprint 23) and how it was fixed. Also records that the
  animation itself wasn't independently visually verified this session — the browser preview ran
  backgrounded (`document.visibilityState === "hidden"`) throughout, which broke
  `getBoundingClientRect()` measurements after any CSS class toggle; reproduced with multiple
  unrelated techniques, pointing at the tooling rather than the CSS. `timeline.md` updated.

- 2026-08-22 — Ingested `CLAUDE.md`'s "Next" line fix: it named Sprint 13/15 specifically, both
  long stale (Sprint 13 shipped 2026-08-21, Sprint 15 is still blocked per `roadmap.md`) — reworded
  to defer to `roadmap.md`'s own "Next up" section instead of pinning a sprint name that goes stale
  every time the roadmap moves. No wiki page references this line directly, so no cross-link
  update needed.

- 2026-08-21 — Sprint 20 (RSS News Ingestion) ingested: new page `news-feed.md` (schema, the
  feed-reality-check findings, tiered entity resolution, where headlines surface, gotchas),
  linked from `index.md`'s Platform section. Updated `data-pipeline.md` to point at it and note
  `change_feed`/`news_feed` are deliberately separate views.

- 2026-08-21 — Sprint 21 (squad-view fix, leagues, FDR sort, league table) ingested:
  `frontend-conventions.md`'s `TeamState` section gained the `hasConsistentLineup` invariant —
  the root cause of `/team` dropping squad players and why a length check alone isn't enough.
  No new page; the leagues/FDR/table additions are UI-surface work already covered by
  `docs/sprints/sprint-21.md` and didn't change any engine or data-model concept this wiki
  tracks.

- 2026-08-21 — Sprint 13 (Live Matchday Hub, built and verified live) and Sprint 10's mini-league
  EO exact slice ingested, both triggered by the GW1 deadline. `deadline-and-matchday.md`'s Live
  Matchday Hub section rewritten from "staged" to built, with the `lib/gameweek-state.ts` design
  (captaincy handover, projected auto-subs, provisional BPS race) and the dry-run checklist
  results. New page `ownership-and-leagues.md` for the exact-EO pipeline
  (`sync-league-picks`, `lib/ownership.ts`) — a genuinely new topic, distinct from the still-blocked
  field-wide top-1k sample `risk-scoring.md` already covered. Updated `data-pipeline.md` (new
  self-gated `sync-fixtures` cadence — a real gap the dry run found, documented with its own
  subsection), `risk-scoring.md`, `glossary.md`, `methodology.md`, and `blocked-and-data-gaps.md`
  (league 314's blocker reworded from "empty" to "not yet rank-ordered", since the deadline changed
  what's actually blocked) to point at the new page rather than restate the old "blocked pre-season"
  claim. `index.md` and `timeline.md` updated.

- 2026-08-21 (evening) — GW1 live-hub follow-ups from real use ingested. `deadline-and-matchday.md`
  gained a new subsection (live fixture event detail shared between `/deadline` and `/fixtures`, the
  `is_next`-vs-live-gameweek collapse fix, the My Team link). New section in
  `frontend-conventions.md` for the player detail panel's live breakdown/season-stats/recent-form
  additions and its `undefined`-hides-a-section convention extended to three new fields — cross-
  linked to `xp-model.md`'s existing `XDC_MODEL_NOTE` for why `dc_actions` isn't called points.
  `news-feed.md` gained a new "Gotchas" entry for the guid-normalisation fix (46% of rows were
  re-fetched duplicates) — a real production bug, not a Sprint 20 build-time finding, so filed
  alongside the others rather than backdated into the sprint's own section. `timeline.md` updated.

- 2026-08-20 — Ingested `docs/sprints/rivals-and-card-density.md`: updated `manager-profile.md`
  (rivals sync-before-write, a no-career-record rival no longer dropped, the new This season /
  Career tab) and `design-system.md` (new "Packing, not just ranking" section under Card hierarchy,
  the new `CollapsibleCard` disclosure primitive and why it didn't absorb the two existing bespoke
  note-collapses); added a `roadmap.md` row, a `docs/README.md` row, and a `timeline.md` row. No new
  page.

- 2026-08-20 — Ingested `docs/sprints/sprint-19.md`: new page `design-system.md` (tokens, semantic
  colour, button/state vocabulary, the busy-state pattern, card hierarchy, disclosure) under
  Cross-cutting; updated `frontend-conventions.md`'s Theme section to point at it, added it to
  `index.md` and a row to `timeline.md` and `roadmap.md`'s sprint table.

- 2026-08-19 — Tidy fix: backfilled two `timeline.md` rows the prior ingest passes had missed
  (2026-08-15 squad view on Deadline Hub/My Team, 2026-08-16 chip strategy planning). No page
  content changed, just the chronological index.

- 2026-08-19 — Ingested `docs/sprints/sprint-18.md` + `docs/roadmap.md`: updated
  `lineup-captain-bench.md` (new "Bench cost" section — `squad-budget.ts`'s XI/bench split, the
  stale-`benchOrder` bug it caught, the 11-call-site `totalSpend` dedup), `chip-plan.md` (the
  opening-gameweek `chipBonus: 0` bug fix, the three calendar-derived chip-sequence presets, the
  `chip_definitions` two-rows-per-half collapse bug), `transfer-engine.md` (`Replacement.exitRoutes`,
  reported not ranked), `squad-score-and-scenarios.md` (cross-link to the new bench-cost section),
  `club-tactical-profiles.md` (the refused new-manager discount, and the empirical version now
  queued), `blocked-and-data-gaps.md` (fixed a cross-reference that pointed at the wrong page), and
  `timeline.md` (two new rows). No new page.

- 2026-08-19 — Ingested `docs/architecture.md` + `docs/phase-4-model.md` +
  `docs/sprints/sprint-17a.md`: updated `xp-model.md` (new "Out-of-sample validation" section — the
  walk-forward backtest finding that the model underperforms a naive baseline out-of-sample, and why
  recalibration wasn't done in the same pass) and `data-pipeline.md` (new `ingest-fpl-archive`
  function — cursored server-side backfill, the abandoned chat-relay approach, the 1000-row-cap and
  duplicate-row bugs it caught). No new page.

- 2026-08-16 — New feature: chip strategy planning. New page `chip-plan.md`; updated
  `chip-strategy.md` (the "valued against today's squad" gap this closes) and
  `transfer-engine.md` (chip-aware branches, revised "uncovered" list); added the
  `chip-plan.md` row to `index.md` and a row to `roadmap.md`'s sprint table.

- 2026-08-15 — Ingested `docs/roadmap.md` + `docs/sprints/additional-info.md`'s squad-view note:
  updated `deadline-and-matchday.md` (Deadline Hub's read-only pitch + import default, new My
  Team's Squad view section), `fpl-authentication.md` (import-naming consolidation, `entryId`),
  `frontend-conventions.md` (`resolveRequestedDraft`'s new preference, `lib/manager-picks.ts`,
  `PitchView`'s `SquadLayout` generalisation), `manager-profile.md` (back-link only). No new page.

- 2026-08-15 — Wiki created: moved 7 source specs + the API-Football PDF into `docs/sources/`,
  repaired 18 markdown links + 3 code/SQL comments, built 22 topic pages synthesising `docs/` and
  `CLAUDE.md`/`AGENTS.md`, added `index.md`/`log.md`/`AGENTS.md`.
