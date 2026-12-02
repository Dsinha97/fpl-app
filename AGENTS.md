<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Multi-agent rules (lean roster)

Roles
- Main Claude session: orchestrator. Only writer of `docs/wiki/log.md`, `docs/wiki/index.md`,
  `docs/wiki/.manifest.json` and `CLAUDE.md`. Delegates by brief. Merges.
- `worker` and `reviewer` (Claude subagents): one ticket, then a check against its `eval.md`.
- Antigravity (Gemini model): coding briefs only. Writes code, raw outputs with hashes, run logs,
  test output and the status handoff. No analysis, wiki text, copy, or decision candidates.
The user alone approves moves, renames, deletions, pushes, PRs and merges.

Lanes
- Agents other than Claude never edit: `supabase/**`, `.env*`, `.github/`, `.claude/`, `docs/`,
  `CLAUDE.md`, `AGENTS.md`, or a file named in an active freeze.
- A brief may allow named files under `app/`, `components/` and `lib/`.
- Never open: `.env*`, any key or token, and `plans-private/`. A Gemini-model agent opens only the one brief its prompt names, by path.

Git
- One branch per task: `agent/<name>/<topic>`. Antigravity works in a local clone with no remote. Its handoff and raw outputs go in a lane-only
  branch under `agent-lanes/` in the clone; lane branches are never merged or pushed.
- Agents commit only to their branch and never push, open PRs or merge. Commits carry the
  trailers `Agent:` and `Model:`.
- The repo is public: nothing private, no key name and no personal data in a commit, PR or tracked file.

Review and provenance
- Review before promotion: a reviewer reports pass or fail per check with evidence and never fixes.
  The main session recomputes any number before using it.
- Draft files carry `author`, `model`, `status`, `reviewed_by` in frontmatter.

Where things live
- Briefs, handoffs, tickets and the decision register are in `plans-private/` (gitignored).

<!-- project-brain:agents -->

## Agents: roles and handoffs (agents module, mapped to this repo)

Roles and their report rights: [plans/agents/ROLES.md](plans/agents/ROLES.md). The rules above are the rules; this block only says where the kit's pieces live here.

- **Working files are private.** Briefs, handoffs, tickets and agent lanes live in `plans-private/agents/` and `plans-private/tickets/` (gitignored). `plans/agents/` holds only the generic templates and role prompts, with no brief or handoff in it.
- **Briefs and handoffs.** A brief is `plans-private/agents/briefs/YYYY-MM-DD-<agent>-<topic>.md`, from `plans/agents/TEMPLATE-brief.md`. An agent returns a `HANDOFF-<topic>.md` from `TEMPLATE-handoff.md`, never overwriting an earlier one, whose first body line is `STATUS: DONE`, `STATUS: NEEDS-DECISION` or `STATUS: BLOCKED`. Do not start work another agent holds a brief for.
- **Single-writer files** (main session only): `docs/wiki/log.md`, `docs/wiki/index.md`, `docs/wiki/.manifest.json`, `CLAUDE.md`. Other agents describe what they want logged in their handoff. The root `log.md` is the plugin's own and is also main-session only.
- **Frozen:** `docs/sources/` is read-only for every agent.
- **Provenance and review** are as in "Review and provenance" above. Commit trailers are `Agent:` and `Model:`.
- **Git isolation** is as in "Git" above: one branch per task, `agent/<name>/<topic>`. A worktree per task at `.worktrees/<agent>-<topic>` is allowed; keep `.worktrees/` in `.git/info/exclude`.
<!-- project-brain:gates -->
## Gates: approvals and checkpointed ingest (gates module)

Some rules above are enforced by code, not by this text. Tool: `tools/gate.py`. Rules it enforces: `plans/gates.json`. A model can skip a prose rule; it cannot skip a hook. This is still a guard rail, not a security boundary (see the limits in the tool's docstring).

**Approvals.** A command that matches a rule in `plans/gates.json` (by default: `git push`, delete, move or rename, discard of work) is blocked until the user has approved that action. The user approves in their own terminal: `python tools/gate.py approve push` (default one use, ten minutes; `--uses N --ttl MIN` widen it). An agent never runs `approve`, never writes `.pb/approvals.json` and never edits `plans/gates.json` or `tools/gate.py`; the hook refuses all three. When blocked: stop, say what you wanted to do and why, and wait. Do not look for another way to run the same command.

**Pushes, for every agent.** `python tools/gate.py install-git-hook` (the user runs it once) adds a git `pre-push` hook, so a push needs a push approval whichever agent or terminal runs it. Claude Code also gets the plugin's `PreToolUse` hook; other agents rely on the git hook and on this text.

**Checkpointed ingest** (needs the wiki module). Record each ingest step as it is done: `python tools/gate.py ingest start <source...>`, then `ingest step <name>` for hash, triage, screen (needs `--note`, even "none found"), plan, write, link, index, manifest, log, then `ingest finish`. A step cannot be recorded before the steps before it. `finish` refuses unless every step is recorded, every source has a manifest entry whose hash matches the file, and the wiki lint is clean. An interrupted ingest resumes with `ingest status`; the record is in `.pb/ingest.json`, not in the chat.

**When to use a fixed sequence, a fan-out or the main session alone.** Default to the main session alone with its tools. Use a fixed, checked sequence (as above) when a wrong step costs something and cannot be undone, or when a step must not be skipped. Fan out to several agents only when two or more pieces are independent of each other and each needs its own context; a sequential task split across agents loses information at each handoff. A brief gives a worker only the inputs it needs (files, facts, the check to run), not the whole conversation.
<!-- project-brain:map -->
## Folder map (map module)

Tool: `tools/build_folder_map.py`. Files: `plans/map/folder-map.md` and `folder-map.json` (generated, never hand-edited), `plans/map/descriptions.json` and `plans/map/map-config.json` (hand-edited; see `plans/map/README.md`).

**Rules**
1. **Use the map to find where something is, then search there.** It lists folders, whether git can see them (`tracked`, `ignored`, `untracked`) and the Office documents that grep cannot read. It is a routing table in front of search, not a replacement for it.
2. **Run `python tools/build_folder_map.py` after you add a folder or change its name.** A SessionStart check prints a line only when the map is stale or its config changed. `--check` is read-only and exits 1 on a missing or extra path.
3. **Read a `.docx`, `.pptx` or `.xlsx` with `python tools/build_folder_map.py --text PATH`.** Retriever agents have no shell; the main session runs it for them.
4. **Excluded paths stay out.** Private, sealed, withheld, credential, cache and worktree paths, and anything `map-config.json` adds, are never opened, counted or named. The config can add exclusions and can never remove a built-in one. Card text (the first 300 characters of an Office file) is shown only for files git tracks under `plans/`, and for folders the config lists under `allow_ignored_body`.
5. **A new folder needs a description.** Add it to `descriptions.json` in the user's words; do not guess what a folder is for. Rows without a description are marked "description needed".
