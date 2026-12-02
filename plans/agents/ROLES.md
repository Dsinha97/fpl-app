---
title: "Agent roles and rotation"
status: draft
updated: 2026-12-01
---

> Who does what. Rules: [AGENTS.md](../../AGENTS.md). The main session updates this file when roles change.

## Roles

| Agent | Role | Writes | Report rights |
|---|---|---|---|
| Main session (Claude) | Orchestrator: roadmap, briefs, shared files, merges, promotion | everything, per lane rules | yes |
| `worker` (Claude subagent) | One ticket from `plans-private/tickets/`, then stops | that ticket's `out/` only | yes |
| `reviewer` (Claude subagent) | Checks a worker's output against its `eval.md`; never fixes | nothing | yes |
| Antigravity (Gemini model) | Coding briefs only, in a local clone with no remote | files its brief names under `app/`, `components/`, `lib/` | no |

## Report rights

Models on this list may write analysis, drafts and reports in their lane: claude. Any other model writes only code, raw outputs, logs and the status handoff.

## Current and future workstreams

(None recorded. Lane rules are in the root `AGENTS.md`; briefs and handoffs are in `plans-private/agents/`.)
