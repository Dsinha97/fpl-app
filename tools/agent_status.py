"""Read-only status of agent work for the main session. Standard library only.

It lists what is waiting for the main session:
  - handoffs whose first status line is NEEDS-DECISION or BLOCKED (in the vault or in an agent worktree);
  - handoff files that exist only in a worktree (not yet committed on main);
  - worktrees under .worktrees/ with uncommitted work;
  - agent branches that are ahead of main, whose patches are not yet on main, and not listed in plans/agents/kept-branches.txt.
Handoffs listed in plans/agents/resolved-handoffs.txt are not reported (their STATUS line is never edited).
It writes nothing. With --hook it prints one SessionStart JSON object, and nothing when nothing is waiting.

Usage: python tools/agent_status.py [--hook] [--root PATH]
"""
import argparse
import json
import os
import re
import subprocess
import sys

STATUS_RE = re.compile(r"^STATUS:\s*(DONE|NEEDS-DECISION|BLOCKED)\s*$")
WAITING = ("NEEDS-DECISION", "BLOCKED")
KEPT_FILE = os.path.join("plans", "agents", "kept-branches.txt")
RESOLVED_FILE = os.path.join("plans", "agents", "resolved-handoffs.txt")


def git(root, *args):
    """Run git in root and return stdout text; return '' on any failure."""
    try:
        r = subprocess.run(["git", "-C", root, *args], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=20)
    except (OSError, subprocess.SubprocessError):
        return ""
    return r.stdout if r.returncode == 0 else ""


def parse_status(path):
    """Return the status word of a handoff file, or None. The frontmatter is skipped."""
    try:
        with open(path, encoding="utf-8", errors="replace") as fh:
            lines = fh.read().replace("\r\n", "\n").split("\n")
    except OSError:
        return None
    i = 0
    if lines and lines[0].strip() == "---":
        i = 1
        while i < len(lines) and lines[i].strip() != "---":
            i += 1
        i += 1
    for line in lines[i:]:
        if line.strip() == "":
            continue
        m = STATUS_RE.match(line.strip())
        return m.group(1) if m else None
    return None


def kept_branches(root):
    """Branch names listed in plans/agents/kept-branches.txt (comments with #)."""
    path = os.path.join(root, KEPT_FILE)
    try:
        with open(path, encoding="utf-8") as fh:
            return {ln.split("#", 1)[0].strip() for ln in fh if ln.split("#", 1)[0].strip()}
    except OSError:
        return set()


def resolved_handoffs(root):
    """Repo-relative handoff paths listed in plans/agents/resolved-handoffs.txt (comments with #).
    A listed handoff was dispositioned by the user or the main session; its STATUS line, which an agent's
    handoff keeps forever (the file is never edited), no longer counts as waiting."""
    path = os.path.join(root, RESOLVED_FILE)
    try:
        with open(path, encoding="utf-8") as fh:
            return {ln.split("#", 1)[0].strip().replace("\\", "/") for ln in fh if ln.split("#", 1)[0].strip()}
    except OSError:
        return set()


def handoff_files(base):
    """HANDOFF*.md files under base/plans/agents (any depth, not in briefs or templates)."""
    out = []
    top = os.path.join(base, "plans", "agents")
    for dirpath, dirnames, filenames in os.walk(top):
        dirnames[:] = [d for d in dirnames if d not in ("briefs", "runs", "__pycache__")]
        for fn in filenames:
            if fn.startswith("HANDOFF") and fn.endswith(".md"):
                out.append(os.path.join(dirpath, fn))
    return sorted(out)


def worktrees(root):
    """(path, branch) for worktrees under <root>/.worktrees."""
    res = []
    cur = {}
    for line in (git(root, "worktree", "list", "--porcelain") + "\n").split("\n"):
        if not line.strip():
            if cur.get("path", "").replace("\\", "/").find("/.worktrees/") != -1:
                res.append((cur["path"], cur.get("branch", "").replace("refs/heads/", "")))
            cur = {}
        elif " " in line:
            k, v = line.split(" ", 1)
            cur[k] = v
    return res


def applied(root, ref):
    """True when every commit the branch has beyond main has an equivalent patch on main (merged by checkout or by merge)."""
    out = git(root, "cherry", "main", ref)
    return not any(line.startswith("+") for line in out.splitlines())


def collect(root):
    data = {"waiting": [], "worktree_only": [], "dirty": [], "ahead": []}
    seen = set()
    on_main = set(git(root, "ls-files", "plans/agents").split("\n"))
    resolved = resolved_handoffs(root)
    for path in handoff_files(root):
        rel = os.path.relpath(path, root).replace("\\", "/")
        st = parse_status(path)
        if st in WAITING and rel not in resolved:
            data["waiting"].append((rel, st))
        seen.add(rel)
    wt_branches = set()
    for wpath, branch in worktrees(root):
        wt_branches.add(branch)
        changes = [ln for ln in git(wpath, "status", "--short").split("\n") if ln.strip()]
        if changes:
            data["dirty"].append((os.path.relpath(wpath, root).replace("\\", "/"), branch, len(changes)))
        for path in handoff_files(wpath):
            rel = os.path.relpath(path, wpath).replace("\\", "/")
            st = parse_status(path)
            if rel not in on_main:
                data["worktree_only"].append((os.path.basename(wpath), rel, st or "no STATUS line"))
            if st in WAITING and rel not in resolved:
                data["waiting"].append((os.path.basename(wpath) + ":" + rel, st))
    kept = kept_branches(root)
    for ref in git(root, "for-each-ref", "--format=%(refname:short)", "refs/heads/agent/").split("\n"):
        ref = ref.strip()
        if not ref or ref in kept or ref in wt_branches:
            continue
        n = git(root, "rev-list", "--count", "main.." + ref).strip()
        if n.isdigit() and int(n) > 0 and not applied(root, ref):
            data["ahead"].append((ref, int(n)))
    return data


def render(data):
    """Short text lines for what is waiting; an empty list when nothing is."""
    lines = []
    for rel, st in data["waiting"]:
        lines.append(f"agents: handoff {st}: {rel}")
    for name, rel, st in data["worktree_only"]:
        lines.append(f"agents: new handoff in worktree {name} ({st}): {rel}")
    for wt, branch, n in data["dirty"]:
        lines.append(f"agents: {n} uncommitted file(s) in {wt} ({branch}); commit on the agent's behalf (set -text first for hashed outputs)")
    for ref, n in data["ahead"]:
        lines.append(f"agents: branch {ref} is {n} commit(s) ahead of main and not merged")
    return lines[:8] + ([f"agents: ... and {len(lines) - 8} more"] if len(lines) > 8 else [])


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--hook", action="store_true")
    ap.add_argument("--root", default=None)
    a = ap.parse_args(argv)
    root = a.root or git(os.path.dirname(os.path.abspath(__file__)), "rev-parse", "--show-toplevel").strip()
    if not root:
        return 0
    lines = render(collect(root))
    if a.hook:
        if lines:
            text = "Agent work waiting for the main session:\n" + "\n".join(lines)
            print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": text}}))
    else:
        print("\n".join(lines) if lines else "No agent items waiting.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:  # a status helper must never break a session
        if "--hook" not in sys.argv:
            print(f"agent_status: {exc}", file=sys.stderr)
        sys.exit(0)
