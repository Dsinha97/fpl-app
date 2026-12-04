@AGENTS.md

# FPL Decision — Analytics Hub

Personal Fantasy Premier League analytics and decision-support app. Static Next.js
front end on Cloudflare, Supabase Postgres + Edge Functions behind it.

- Live: https://fpldecision.com/ on Cloudflare Workers static assets ·
  repo `Dsinha97/fpl-app` (**public**; fork-PR workflows need approval for every external
  contributor, confirmed DSI-55)
- Supabase project `FPL-App`, ref `fyxyqxpscmqjyjxsyhms`
- Owner's FPL manager ID **274486**; season being ingested 2026-27 (GW1 deadline 2026-08-21)
- Full documentation index, including status: [docs/README.md](docs/README.md). Start there.
  Planned work and its status live in Linear — mapping: [docs/linear.md](docs/linear.md).
  Sprint plan: [docs/roadmap.md](docs/roadmap.md). Architecture/schema: [docs/architecture.md](docs/architecture.md).
  xP model method + backtest: [docs/phase-4-model.md](docs/phase-4-model.md). Topic wiki (how/why,
  cross-linked, source-attributed): [docs/wiki/index.md](docs/wiki/index.md).

## Commands

```bash
npm run dev          # Next dev server (Turbopack)
npx tsc --noEmit     # typecheck — run before every commit
npm run lint         # eslint
npm run test:llm     # AI chat: loop, provider adapters, grounding, golden answer checks
npm run build        # static export to out/ — must pass before pushing
```

Never start the dev server with Bash; use the preview tools. If Turbopack reports a
parse error that `tsc` and `npm run build` both disagree with, it is a stale `.next`
cache — delete `.next` and restart.

## Current state

Status, built features, and version are tracked in [docs/README.md](docs/README.md) — check
there, not here. **Next:** the Linear backlog, then roadmap.md's "Next up" section; this file
deliberately names no sprint. Full plan: [docs/roadmap.md](docs/roadmap.md).

## Ground rules

**Linear is the planning interface.** The [FPL-App](https://linear.app/dsinha-org/project/fpl-app-83aaf6f4e868)
project (team `DSI`) holds what is planned and what its status is; `docs/` holds what happened and
why. Read the Linear backlog before proposing new work — an item changed or added in the dashboard
outranks a stale "Next up" line in roadmap.md. When a sprint ships, close its issue and add its row
to [docs/linear.md](docs/linear.md). Don't restate a gate in Linear that `docs/roadmap.md` already
states — link it. `/linear-sync` reconciles the two and reports drift in both directions.

**Secrets.** Never ask for, store, or accept the Supabase DB password or an FPL password.
Migrations and function deploys go through the Supabase MCP OAuth integration; secrets are
referenced by name only, in `.env.local`, GitHub Secrets, or Cloudflare Build variables —
never pasted into chat or a commit.

**FPL login is blocked, and a pasted cookie authenticates nothing — don't re-derive
either.** PingOne (FPL's identity provider) offers no password grant, and its one reachable
flow opens with bot detection. `/api/` calls need a bearer token minted from a
browser-only OIDC refresh token, never a cookie. `app/settings/fpl` and
`supabase/functions/fpl-session`/`fpl-my-team` are superseded but deliberately still
deployed — don't remove them. Real purchase prices come from the owner pasting `my-team`
JSON they fetch themselves, parsed by `teamStateFromMyTeamJson` (`lib/fpl-squad.ts`). Full
probe evidence: [docs/sprints/sprint-14.md](docs/sprints/sprint-14.md).

**Row Level Security is a real access boundary — verify it, don't just enable it.** Before
trusting a new policy, simulate a second user with `set_config('request.jwt.claims', ...)`
inside a rolled-back `execute_sql` transaction and confirm zero rows/writes leak. New
owner-scoped tables use `auth.uid() = user_id` in both directions; tables before Sprint 14
use public-read/service-write (`to anon, authenticated using (true)`) — don't mix the
shapes without a reason.

**Missing pre-season data — drop, renormalise, disclose.** Several formulas reference
fields FPL zeroes between seasons (team strength, `players.form`). Don't multiply a term by
zero and ship a quietly shrunken score — drop the term, renormalise the remaining weights,
and surface a `*_MODEL_NOTE`/`*_NOTE` next to the number (grep `lib/` for the existing
precedents before writing a new one).

**When a term cannot be dropped, make it an input.** If the missing quantity is itself the
feature, don't estimate it — expose it as a documented, user-set input instead
(`decisionMargin` in `lib/transfer-optimizer.ts` is the precedent). Never tune an invented
coefficient until the answer looks reasonable.

**Say what the number means.** Downgrades are labelled as downgrades; empty result sets say
so rather than ranking worse options. Costs and assumptions stay their own terms — a
headline reads `+8.5 xP − 8 hit − 0.2 risk = +0.3`, never a bare net figure.

**One quantity, one implementation.** `riskPoints` (`lib/squad-score.ts`) is the only
risk→points rate; the transfer optimiser scores every branch through `simulateTransfers`
rather than a second scorer. Two implementations of one number is a bug with a delay on it.

**Squad rules come from the database.** Load `SquadRules` from `game_settings`; never
hardcode 15 players / £100m / 3-per-club.

**Verify, don't assume.** Probe the FPL API before designing against it, and check asset
URLs with curl — several documented patterns 404.

## Layout

```
app/            routes: / · /team · /leagues · /players · /shortlist · /fixtures · /builder ·
                /scenarios · /transfers · /chips · /compare · /changes · /news · /deadline ·
                /review · /status · /signin · /settings
lib/            stats.ts (shared mean/median/variance/quantile — import, don't redeclare),
                team-state.ts, optimizer.ts, lineup.ts, scoring.ts, squad-score.ts, transfers.ts,
                transfer-optimizer.ts, chips.ts, tactical-profile.ts (types + loader only,
                deliberately no scoring function), player-search.ts, formation.ts, fdr.ts,
                drafts.ts, draft-sync.ts, fpl-squad.ts, manager-profile.ts, utils.ts
components/     pitch-view, pitch, player-card, player-detail (the fast 320px pitch popover) ·
                player-modal + player-modal/ (the full profile: one three-tab card, the same
                from every page — it loads its own context rather than taking it from the
                caller) · player-identity (shared header), armband, transfer-plan,
                fixture-schedule, fdr-matrix, draft-timeline, confidence-badge,
                manager-profile-card, club-tactics, brand, theme, nav-links, account-menu, ui/
supabase/       migrations/ (SQL) · functions/ (Deno Edge Functions) · functions/_shared/
docs/           README.md is the index — see it for the full file map
```

Full module-by-module map, routes table, and data model: [docs/architecture.md](docs/architecture.md).

`supabase/functions/**` is Deno and is **excluded from tsconfig and eslint** — it must be,
or `tsc --noEmit` breaks on Deno globals.

## Front-end conventions

- AI chat UI (DSI-226): read [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md), reuse existing components, and ask before inventing a token or pattern.

- Everything squad-shaped consumes the shared `TeamState` (`lib/team-state.ts`). Mutations
  are pure functions returning a new state — `addPlayer`, `removePlayer`, `setCaptain`,
  `setViceCaptain` (which **swaps** rather than vacating the other armband).
- Horizon (`1 | 3 | 5 | 8 | 19 | "season"`, with `HORIZONS`, `horizonLabel` and
  `horizonLength` in `lib/team-state.ts`) is a **page-level** control that drives the
  projection, picker, optimiser, and comparison. `"season"` is a string, so anything doing
  arithmetic on a horizon must go through `horizonLength`, never the value itself.
- Player search goes through `matchesPlayerQuery` (`lib/player-search.ts`) — `web_name`
  alone is not enough, FPL abbreviates it (`E.Anderson`).
- Dark theme is class-based (`.dark` on `<html>`, no-FOUC boot script in `app/layout.tsx`).
  Brand purple: `#0E0118` page / `#1E0234` card / `#2A0A45` input, `#00FF87` accent. Style
  both themes on anything new.
- Static export means no server components fetching at request time, no route handlers, no
  `next/image` optimisation.

## Gotchas that have bitten

Thirty-two, one file each, with an index: `plans-private/Gotchas/index.md` (private, gitignored,
so absent on a fresh clone). Before a change in an area below, open the matching file. The
ones that fail *silently*, so nothing warns you:

- **1000-row API cap** (02, 23) — page with `.range()`/`fetchAll`; a uniformly null or zero reading means check the row count first.
- **`transfers_in/out_event` reset every deadline** (24) — never difference first and last sample; detect the reset.
- **Bank is stored cash** (19) — read only via `squadBank` (`lib/squad-budget.ts`).
- **Flex/grid stretch and `min-width: auto`** (20, 21) — `min-w-0` / `minmax(0,…)` at every breakpoint; verify with `document.body.scrollWidth === window.innerWidth`.
- **Greedy squad fill and pruned beams** (11, 12) — knapsack order by score per £m; carry funders in the beam.
- **`router.replace()` belongs in an effect** (10), and **test both RLS roles** (09).
- **Supabase `.select()` needs one string literal** (01); **CORS preflight** for browser-called functions (03).
- **Cloudflare:** the setup wizard re-adds OpenNext (05); `NEXT_PUBLIC_*` must be a *build* variable (06).
- **Price and scoring data come from FPL's own fields** (25, 28, 30, 31) — thresholds fitted, labels describe position not timing, `cost_change_event` is cumulative, scoring rules live in the database.

## Agents

Read-only subagents in `.claude/agents/`. For any multi-step build, run `wiki-retriever`
(`docs/wiki/`), `history-retriever` (sprints, roadmap, Linear, git) and `code-retriever` (code, via
graft) and `gotcha-retriever` (`plans-private/Gotchas/`, private) **in parallel**, then pass their results and the available skill list to `planner`, and
execute its plan in the main session. Subagents cannot start subagents, so the session does the
orchestration. The planner plans only; it does not invoke skills or edit files.

After `planner`, run `worker` per ticket and `reviewer` after every worker; Antigravity is a co-equal
contributor, not a lane agent: either agent may take any task, claiming files first. Rules: AGENTS.md.

## Decisions and learning

Jobs: DECISIONS and RETRO. Detail: `plans-private/Decisions/CONVENTIONS.md` (gitignored; the repo is public).

- A decision or gotcha is only registered after the user's verdict. A choice made unasked is
  logged `Decision (Claude): ...` in `docs/wiki/log.md` and stays `pending` until acknowledged.
- The scanner reads `docs/wiki/log.md` and proposes candidates in a local inbox. It never
  promotes anything and never edits CLAUDE.md.
- RETRO: turn recurring corrections into one-line rules, show the diff, wait for a yes.
- The "Gotchas that have bitten" list stays here; copies go to `gotchas.md` with line citations.

## Communication style

**Keep responses concise.** Skip preamble and restating the request; lead with the answer
or the change. Match length to the question — a one-line question gets a one-line answer.

## Notifications

`PushNotification` reaches the owner's phone when Claude Code Remote Control is paired. Use it at
approval gates and when a long run finishes — a migration awaiting sign-off, a red build, a sprint
landing. Not for routine progress.
