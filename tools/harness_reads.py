#!/usr/bin/env python3
"""harness_reads.py: the files a headless Hermes or Antigravity run read, from its stream.jsonl.

Standard library only; read-only. The harness already keeps each run's
stream-json log (.worktrees/logs/<agent>-<topic>/runN/stream.jsonl). This tool
reads it and lists the read_file calls, so `coverage_check.py --read-log` can
check a handoff's Coverage table against what the agent actually opened.

    python tools/harness_reads.py RUNDIR_OR_STREAM [--agent hermes|antigravity]
                                  [--cwd WORKSPACE] [--out FILE] [--full]

Output: JSON lines {"path": ...} of reads that succeeded (what --read-log
reads). With --full, each line also has tool, agent, ok, offset, limit
(Hermes) or start, end (Antigravity), and failed reads are included with
ok=false so a "file too large" rejection is visible. A summary goes to stderr.

Formats (seen in real runs, 12 Dec 2026; a new CLI version may change them):
  Hermes       {"type":"tool_use","name":"read_file","tool_call_id":ID,"input":{"path","offset","limit"}}
               then {"type":"tool_result","tool_call_id":ID,"is_error":bool}
  Antigravity  {"event":"step_update","step_update":{"step_index":N,"state":"ACTIVE"|"DONE"|"ERROR",
               "step_type":"tool","tool_info":{"name":"read_file","parameters":{"Path","StartLine","EndLine"}}}}
               The last state of a step_index decides: only DONE counts as read.

What it cannot see: files opened by a command (Hermes terminal and
execute_code, Antigravity run_command: cat, pdftotext, python). The summary
counts those calls so a reader knows the log may be short. A read_file that
the CLI accepted may still return only part of a file; offset, limit, start
and end are kept for that reason, not checked.
"""
import argparse
import json
import sys
from pathlib import Path

HERMES_CMD_TOOLS = {"terminal", "execute_code"}
AGY_CMD_TOOLS = {"run_command"}


def load(stream):
    out = []
    for ln in Path(stream).read_text(encoding="utf-8", errors="replace").splitlines():
        if not ln.strip():
            continue
        try:
            e = json.loads(ln)
        except ValueError:
            continue
        if isinstance(e, dict):
            out.append(e)
    return out


def detect(events):
    for e in events:
        if e.get("event") in ("init", "step_update"):
            return "antigravity"
        if e.get("type") in ("tool_use", "tool_result", "system"):
            return "hermes"
    return None


def norm(path, cwd):
    p = str(path).replace("\\", "/")
    if cwd and not (p.startswith("/") or (len(p) > 1 and p[1] == ":")):
        p = str(cwd).replace("\\", "/").rstrip("/") + "/" + p.lstrip("./")
    return p


def hermes(events, cwd):
    reads, cmds, errors = [], 0, {}
    for e in events:
        if e.get("type") == "tool_result" and e.get("is_error"):
            errors[e.get("tool_call_id")] = True
    for e in events:
        if e.get("type") != "tool_use":
            continue
        name, inp = e.get("name"), e.get("input") or {}
        if name in HERMES_CMD_TOOLS:
            cmds += 1
        if name != "read_file":
            continue
        path = inp.get("path") or inp.get("file_path")
        if not path:
            continue
        row = {"path": norm(path, cwd), "tool": "read_file", "agent": "hermes",
               "ok": not errors.get(e.get("tool_call_id"))}
        for k in ("offset", "limit"):
            if inp.get(k) is not None:
                row[k] = inp[k]
        reads.append(row)
    return reads, cmds


def antigravity(events, cwd):
    last = {}  # step_index -> latest tool step_update
    for e in events:
        su = e.get("step_update")
        if isinstance(su, dict) and su.get("step_type") == "tool" and su.get("tool_info"):
            last[su.get("step_index")] = su
    reads, cmds = [], 0
    for _, su in sorted(last.items(), key=lambda kv: (kv[0] is None, kv[0])):
        ti = su["tool_info"]
        name = ti.get("name") or su.get("tool_name")
        par = ti.get("parameters") or {}
        if name in AGY_CMD_TOOLS:
            cmds += 1
        if name != "read_file":
            continue
        path = par.get("Path") or par.get("path")
        if not path:
            continue
        row = {"path": norm(path, cwd), "tool": "read_file", "agent": "antigravity",
               "ok": su.get("state") == "DONE"}
        if par.get("StartLine") is not None:
            row["start"] = par["StartLine"]
        if par.get("EndLine") is not None:
            row["end"] = par["EndLine"]
        reads.append(row)
    return reads, cmds


def extract(target, agent=None, cwd=None):
    t = Path(target)
    stream = t / "stream.jsonl" if t.is_dir() else t
    if cwd is None and t.is_dir() and (t / "cmd.json").is_file():
        try:
            cwd = json.loads((t / "cmd.json").read_text(encoding="utf-8")).get("cwd")
        except ValueError:
            pass
    events = load(stream)
    agent = agent or detect(events)
    if agent == "hermes":
        reads, cmds = hermes(events, cwd)
    elif agent == "antigravity":
        reads, cmds = antigravity(events, cwd)
    else:
        raise SystemExit(f"cannot tell which agent wrote {stream}; pass --agent")
    return agent, reads, cmds


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    ap.add_argument("target", help="a run folder (with stream.jsonl) or a stream.jsonl file")
    ap.add_argument("--agent", choices=("hermes", "antigravity"))
    ap.add_argument("--cwd", help="workspace that relative paths resolve against (default: cmd.json cwd)")
    ap.add_argument("--out")
    ap.add_argument("--full", action="store_true")
    a = ap.parse_args(argv)
    agent, reads, cmds = extract(a.target, a.agent, a.cwd)
    if a.full:
        rows = reads
    else:
        seen, rows = set(), []
        for r in reads:
            if r["ok"] and r["path"] not in seen:
                seen.add(r["path"])
                rows.append({"path": r["path"]})
    text = "".join(json.dumps(r) + "\n" for r in rows)
    if a.out:
        Path(a.out).write_text(text, encoding="utf-8", newline="\n")
    else:
        sys.stdout.write(text)
    ok = sum(1 for r in reads if r["ok"])
    print(f"{agent}: {len(reads)} read_file call(s), {ok} succeeded, {len(reads) - ok} failed; "
          f"{cmds} command call(s) that may have read files unseen", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
