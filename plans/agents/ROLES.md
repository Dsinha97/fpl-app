---
title: "Agent roles and rotation"
status: draft
updated: 2026-12-09
---

> Who does what. Rules: [AGENTS.md](../../AGENTS.md). The main session updates this file when roles change.

## Roles

| Agent | Role | Writes | Report rights |
|---|---|---|---|
| Claude (co-equal) | Contributor and orchestrator when it is the working session | anything outside frozen `docs/sources/`, claimed first | yes |
| Antigravity (Gemini model, co-equal) | Same as Claude: any task, any file, orchestrator when it is the working session | anything outside frozen `docs/sources/`, claimed first | yes |
| `worker` (Claude subagent) | One ticket from `plans-private/tickets/`, then stops | that ticket's `out/` only | yes |
| `reviewer` (Claude subagent) | Checks a worker's output against its `eval.md`; never fixes | nothing | yes |

## Report rights

Models on this list may write analysis, drafts and reports: claude, gemini (Antigravity). Both are co-equal; claim files before editing (`python tools/claims.py`).

## Current and future workstreams

(None recorded. Lane rules are in the root `AGENTS.md`; briefs and handoffs are in `plans-private/agents/`.)
