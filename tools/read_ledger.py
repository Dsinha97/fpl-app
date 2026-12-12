#!/usr/bin/env python3
"""read_ledger.py: a log of the files Claude Code's Read tool opened, per session.

Standard library only. Opt-in: nothing is written until `enable` makes
.pb/reads/ (the folder is gitignored with the rest of .pb/).

    python tools/read_ledger.py [--root DIR] enable
    python tools/read_ledger.py record --hook      (PostToolUse hook; JSON on stdin)
    python tools/read_ledger.py export [--session ID | --latest] [--agent NAME]
                                       [--since YYYY-MM-DD[THH:MM]] [--out FILE]
    python tools/read_ledger.py status

`export` writes JSON lines, each {"path": ...}, which is what
`coverage_check.py --read-log` reads. Each ledger line also keeps tool, time,
session, agent (when the hook payload names one) and offset and limit when the
Read call used them, so a PARTIAL claim can be checked by hand.

What it cannot see: only the Read tool is logged. Text read through Bash
(pdftotext, python, cat) or by another program (Hermes, Antigravity through
tools/harness.py) is not in it. A hook failure never blocks a tool call:
`record` always exits 0 and prints nothing.
"""
import argparse
import datetime
import json
import os
import sys
from pathlib import Path

REL = Path(".pb") / "reads"


def root_of(arg):
    return Path(arg or os.environ.get("CLAUDE_PROJECT_DIR") or ".").resolve()


def ledger_dir(root):
    return root / REL


def cmd_enable(a):
    d = ledger_dir(root_of(a.root))
    d.mkdir(parents=True, exist_ok=True)
    print(f"read ledger on: {d}")
    return 0


def cmd_record(a):
    try:
        payload = json.loads(sys.stdin.read() or "{}")
        if payload.get("tool_name") != "Read":
            return 0
        d = ledger_dir(root_of(a.root))
        if not d.is_dir():  # not enabled
            return 0
        ti = payload.get("tool_input") or {}
        path = ti.get("file_path") or ti.get("path")
        if not path:
            return 0
        sid = "".join(c for c in str(payload.get("session_id") or "unknown") if c.isalnum() or c in "-_")[:80]
        row = {"path": str(path).replace("\\", "/"), "tool": "Read",
               "time": datetime.datetime.now().isoformat(timespec="seconds"), "session": sid}
        if payload.get("agent_id"):
            row["agent_id"] = payload["agent_id"]
        if payload.get("agent_type"):
            row["agent"] = payload["agent_type"]
        for k in ("offset", "limit", "pages"):
            if ti.get(k) is not None:
                row[k] = ti[k]
        target = d / f"{sid}.jsonl"
        if target.is_file():  # the plugin hook and a project hook can both fire: skip an identical repeat
            tail = target.read_text(encoding="utf-8").splitlines()[-1:]
            if tail:
                last = json.loads(tail[0])
                same = {k: v for k, v in last.items() if k != "time"} == {k: v for k, v in row.items() if k != "time"}
                if same and last.get("time", "")[:19] >= row["time"][:17] + "00":  # same minute
                    return 0
        with open(target, "a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    except Exception:
        pass
    return 0


def rows(root, session=None, latest=False, agent=None, since=None):
    d = ledger_dir(root)
    if not d.is_dir():
        return None
    files = sorted(d.glob("*.jsonl"), key=lambda p: p.stat().st_mtime)
    if session:
        files = [f for f in files if f.stem == session]
    elif latest and files:
        files = files[-1:]
    out = []
    for f in files:
        for ln in f.read_text(encoding="utf-8").splitlines():
            if not ln.strip():
                continue
            r = json.loads(ln)
            if agent and r.get("agent") != agent:
                continue
            if since and r.get("time", "") < since:
                continue
            out.append(r)
    return out


def cmd_export(a):
    got = rows(root_of(a.root), a.session, a.latest, a.agent, a.since)
    if got is None:
        print("read ledger is not enabled: run `read_ledger.py enable`", file=sys.stderr)
        return 1
    seen, paths = set(), []
    for r in got:
        if r["path"] not in seen:
            seen.add(r["path"])
            paths.append(r["path"])
    text = "".join(json.dumps({"path": p}) + "\n" for p in paths)
    if a.out:
        Path(a.out).write_text(text, encoding="utf-8", newline="\n")
        print(f"{len(paths)} file(s) written to {a.out}")
    else:
        sys.stdout.write(text)
    return 0


def cmd_status(a):
    root = root_of(a.root)
    d = ledger_dir(root)
    if not d.is_dir():
        print("read ledger: off")
        return 0
    fs = list(d.glob("*.jsonl"))
    n = sum(len(f.read_text(encoding="utf-8").splitlines()) for f in fs)
    print(f"read ledger: on, {len(fs)} session file(s), {n} read(s)")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    ap.add_argument("--root")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("enable")
    r = sub.add_parser("record")
    r.add_argument("--hook", action="store_true")
    e = sub.add_parser("export")
    e.add_argument("--session")
    e.add_argument("--latest", action="store_true")
    e.add_argument("--agent")
    e.add_argument("--since")
    e.add_argument("--out")
    sub.add_parser("status")
    a = ap.parse_args(argv)
    return {"enable": cmd_enable, "record": cmd_record, "export": cmd_export, "status": cmd_status}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
