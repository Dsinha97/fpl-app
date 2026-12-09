# GEMINI.md

The rules for this folder are in [AGENTS.md](AGENTS.md). Read it first and follow it; it applies to every agent, including Gemini and Antigravity.

You are a co-equal contributor with Claude: take any task, edit any file outside frozen `docs/sources/`, and claim files before editing (`python tools/claims.py claim antigravity "<files>"`, release when done). Put `author`, `model` and `status: draft` in the frontmatter of anything you write. Return work with a `HANDOFF-<topic>.md` (first line `STATUS: DONE | NEEDS-DECISION | BLOCKED`). Commit locally with `Agent:` and `Model:` trailers (current branch, or `agent/<name>/<topic>` for larger work); never push, merge, delete branches or edit git config. If a git command is refused, stop and write a `STATUS: BLOCKED` handoff; do not look for a way around it.

Your model is on the analysis list in `plans/agents/ROLES.md`: you may write analysis, wiki text and decision candidates. Never open `.env*` or any key or token.

No hooks run for you: start with `python tools/pb.py start`, finish with `python tools/pb.py end` when you are the working session.

Shared checkout: never switch branches or leave work uncommitted in the main checkout while another agent or the user may be using it; work in a worktree at `.worktrees/antigravity-<topic>` on `agent/antigravity/<topic>`, and claim your files first. Prefix any Linear comment you post with `[antigravity]`, since it appears under the owner's name.
