---
title: "Brief template (main session to an agent)"
status: draft
---

Copy to `plans-private/agents/briefs/YYYY-MM-DD-<agent>-<topic>.md`. The brief is the claim. List it on the board.

## Goal
One or two lines: what done looks like.

## Council verdict (optional)
If a council ran (council module), cite `.council/<slug>/final-answer.md` and copy its task contract here: goal, in-scope files, out-of-scope files, verify command. Say which seats split. A council advises; the brief is still the user's to approve. Add the line `approved_by: user, <date>` only after the user has said yes to this brief; never write it on the user's behalf. Do not delegate a brief that cites a council verdict without that line.

## Inputs
Files and their sha256 (full 64 hex). Say which are frozen.

## May touch
Folders and files the agent may write.

## Must not touch
Frozen files, confidential material, `docs/sources/`, `docs/wiki/`, `docs/wiki/log.md`, other lanes.

## Spend cap
Money and time. The agent stops and asks at 80% of the cap. No retries on a paid step without a yes.

## Stop points
Where the agent stops and writes a handoff with `STATUS: NEEDS-DECISION` (a hash differs, a bug in a frozen file, an error twice, the user's go-ahead is needed before a post or a run).

## Steps
Numbered, exact commands without secrets, and what to check after each step.

## Outputs
Files, names and where they go. Raw outputs are saved as UTF-8 text without a BOM and hashed by recomputing, not retyping. Folders with hashed outputs get `* -text` in a `.gitattributes` before the first commit.

## Git
Branch `agent/<name>/<topic>`, worktree `.worktrees/<agent>-<topic>`. Say whether the agent may commit (`yes`) or the main session commits for it (`no`). The agent lists every git write and commit hash in its handoff. No push. No merge: the main session merges.

## Report rights
Say whether the agent's model may write analysis (on the analysis list in ROLES.md) or only code, raw outputs, logs and the status handoff.
