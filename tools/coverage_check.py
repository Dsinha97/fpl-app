#!/usr/bin/env python3
"""coverage_check.py: compare a brief's input list with a handoff's coverage table.

Read-only. Standard library only.

    python coverage_check.py BRIEF.md HANDOFF.md [--read-log LOG.jsonl]

Brief: a section "## Inputs" (any heading level). Each list item (or table row whose
first cell is a `backticked` path) is one input; the id is the first `backticked` token.

Handoff: a section "## Coverage" with a table whose columns are
Input | Status | Evidence. Status is one of
READ IN FULL, PARTIAL, SKIPPED, NOT OPENED.

Checks (each failure is printed; exit code 1 if any):
  1. every brief input appears in the table (silent skip);
  2. the table lists nothing the brief did not name (flagged as a warning only);
  3. Status is one of the four values;
  4. READ IN FULL and PARTIAL carry evidence: a tool name plus pages, lines,
     seconds or a count (a bare "yes" is not evidence);
  5. PARTIAL, SKIPPED and NOT OPENED carry a reason or what was read;
  6. with --read-log (JSON lines, each {"path": "..."}; read_ledger.py export
     writes this): a READ IN FULL or PARTIAL claim whose file is absent from the
     log fails (claimed, not read); a file in the log that the table calls
     NOT OPENED or SKIPPED fails too. The log sees only the Read tool. A claim
     whose evidence names another tool (pdftotext, python, bash, ffmpeg,
     markitdown, grep) and not read is a warning, not a failure.
  7. hashes: when the brief gives a 64-hex sha256 on an input, the file (path
     resolved against --root, default the current folder) must exist and hash
     to it. A missing file or a different hash fails: the brief's stop point.
     --no-hash turns this off.
  8. --log FILE.tsv appends one row per run (date, brief, handoff, inputs, and
     the counts of READ IN FULL, PARTIAL, SKIPPED, NOT OPENED, fails, warns,
     result, and --overturned N: how many spot-checked claims the reviewer
     found wrong). The file gets a header when new. Read it to see how often
     handoffs overclaim. --rework N adds a last column, rework: how many times
     the person sent the delivered work back. A log made without it keeps its
     12 columns; --rework on such a log is refused (nothing is written), and a
     log with any other header is never appended to.
  9. --footer prints, after the check, a Markdown delivery footer (the result
     and the counts, to paste under the handoff) and a prompt for a fresh
     checker session. It reads the same files and writes nothing.
"""
import argparse
import datetime
import hashlib
import json
import re
import sys
from pathlib import Path

STATUSES = ("READ IN FULL", "PARTIAL", "SKIPPED", "NOT OPENED")
TOOLS = re.compile(r"\b(read_file|read|pdftotext|grep|glob|bash|python|script|"
                   r"markitdown|view|open|ffmpeg|parakeet)\b", re.I)
AMOUNT = re.compile(r"\d")
HEX64 = re.compile(r"\b[0-9a-fA-F]{64}\b")
OTHER_TOOL = re.compile(r"\b(pdftotext|bash|python|ffmpeg|markitdown|grep|script)\b", re.I)
READ_TOOL = re.compile(r"\b(read_file|read)\b", re.I)


def section(text, name):
    """Return the lines under the first heading whose title is `name`."""
    lines = text.splitlines()
    start = None
    level = 0
    for i, ln in enumerate(lines):
        m = re.match(r"^(#+)\s+(.*?)\s*$", ln)
        if m and m.group(2).strip().lower() == name.lower():
            start, level = i + 1, len(m.group(1))
            break
    if start is None:
        return None
    out = []
    for ln in lines[start:]:
        m = re.match(r"^(#+)\s", ln)
        if m and len(m.group(1)) <= level:
            break
        out.append(ln)
    return out


def brief_inputs(text):
    body = section(text, "Inputs")
    if body is None:
        body = section(text, "Media inputs")
    if body is None:
        return None
    items = []
    for ln in body:
        if re.match(r"^\s*(?:[-*]|\d+[.)])\s+", ln):
            m = re.search(r"`([^`]+)`", ln)
            if m:
                h = HEX64.search(ln)
                items.append((m.group(1).strip(), h.group(0).lower() if h else None))
        elif ln.strip().startswith("|"):
            cell = ln.strip().strip("|").split("|")[0].strip()
            m = re.fullmatch(r"`([^`]+)`", cell)
            if m:
                h = HEX64.search(ln)
                items.append((m.group(1).strip(), h.group(0).lower() if h else None))
    return items


def handoff_rows(text):
    body = section(text, "Coverage")
    if body is None:
        return None
    rows = []
    for ln in body:
        if not ln.strip().startswith("|"):
            continue
        cells = [c.strip() for c in ln.strip().strip("|").split("|")]
        if len(cells) < 3 or set("".join(cells)) <= set("-: "):
            continue
        if cells[0].lower() == "input":
            continue
        rows.append((cells[0].strip("`"), cells[1].upper(), cells[2]))
    return rows


def norm(p):
    return p.replace("\\", "/").strip().lower()


def same(a, b):
    a, b = norm(a), norm(b)
    return a == b or a.endswith("/" + b) or b.endswith("/" + a) or \
        Path(a).name == Path(b).name


def check(brief_text, handoff_text, read_paths=None, root=".", hashes=True):
    """Return {"inputs": [...], "rows": [...], "fails": [...], "warns": [...]}, or {"error": text} when the brief
    has no Inputs section or the handoff has no Coverage table. read_paths: files a log says were opened."""
    inputs = brief_inputs(brief_text)
    rows = handoff_rows(handoff_text)
    if inputs is None:
        return {"error": "brief has no '## Inputs' section"}
    if rows is None:
        return {"error": "handoff has no '## Coverage' table"}
    fails, warns = [], []
    if hashes:
        for inp, want in inputs:
            if not want:
                continue
            f = Path(inp)
            if not f.is_absolute():
                f = Path(root) / f
            if not f.is_file():
                fails.append(f"hash: input not on disk: {inp}")
                continue
            got = hashlib.sha256(f.read_bytes()).hexdigest()
            if got != want:
                fails.append(f"hash differs from brief (stop point): {inp}")
    inputs = [i for i, _ in inputs]
    for inp in inputs:
        if not any(same(inp, r[0]) for r in rows):
            fails.append(f"silent skip: input not in coverage table: {inp}")
    for r in rows:
        if not any(same(i, r[0]) for i in inputs):
            warns.append(f"extra row, not in brief inputs: {r[0]}")

    for name, status, ev in rows:
        if status not in STATUSES:
            fails.append(f"{name}: status '{status}' is not one of {STATUSES}")
            continue
        if status in ("READ IN FULL", "PARTIAL"):
            if not (TOOLS.search(ev) and AMOUNT.search(ev)):
                fails.append(f"{name}: {status} without evidence "
                             "(need tool name and pages/lines/seconds/count)")
        if status != "READ IN FULL" and len(ev.split()) < 3:
            fails.append(f"{name}: {status} needs a reason or what was read")

    if read_paths is not None:
        for name, status, ev in rows:
            was = any(same(name, o) for o in read_paths)
            if status in ("READ IN FULL", "PARTIAL") and not was:
                if OTHER_TOOL.search(ev) and not READ_TOOL.search(ev):
                    warns.append(f"{name}: {status} by a tool the read log cannot see; check by hand")
                else:
                    fails.append(f"{name}: claimed {status} but not in read log")
            if status in ("SKIPPED", "NOT OPENED") and was:
                fails.append(f"{name}: marked {status} but the read log shows it opened")
    return {"inputs": inputs, "rows": rows, "fails": fails, "warns": warns}


def footer_text(brief, handoff, inputs, rows, fails, warns, hashes, read_log):
    today = datetime.date.today().isoformat()
    n = {st: sum(1 for r in rows if r[1] == st) for st in STATUSES}
    result = "FAIL" if fails else "PASS"
    foot = (f"Coverage check: {result} on {today} by coverage_check.py. Inputs {len(inputs)}: read in full {n['READ IN FULL']}, "
            f"partial {n['PARTIAL']}, skipped {n['SKIPPED']}, not opened {n['NOT OPENED']}; fails {len(fails)}, warns {len(warns)}. "
            f"Hashes {'checked' if hashes else 'not checked'}; read log {'used' if read_log else 'not used'}. "
            "This line says the table is complete and consistent, not that the claims are true.")
    prompt = (f"You are a checker with no memory of this work. Read `{brief}` (the brief) and `{handoff}` (the handoff). "
              "Do not rely on the worker's own summary. 1. Run `python tools/coverage_check.py "
              f"{brief} {handoff}` and report its result first. 2. Pick two or three claims yourself (a count, a quote, a "
              "'no match' row) and open the source for each. A claim with no file and line, quote or tool output behind it is "
              "Unverified. 3. For each claim you open, look for the evidence that would show it wrong and say what you found. "
              "4. Return a verdict PASS, FAIL or BLOCKED, then: claims tried (confirmed, needs checking, ruled out, with the "
              "file and line), rule breaches, and what you could not check. You are read-only: change nothing.")
    return foot, prompt


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("brief")
    ap.add_argument("handoff")
    ap.add_argument("--read-log")
    ap.add_argument("--root", default=".", help="folder that relative brief paths resolve against")
    ap.add_argument("--no-hash", action="store_true")
    ap.add_argument("--log", help="append one row for this run to a TSV file")
    ap.add_argument("--overturned", type=int, help="spot-checked claims the reviewer found wrong (goes in the log row)")
    ap.add_argument("--rework", type=int, help="times the person sent the delivered work back (adds a last 'rework' column to the log)")
    ap.add_argument("--footer", action="store_true", help="also print a delivery footer and a fresh-checker prompt")
    a = ap.parse_args()
    opened = None
    if a.read_log:
        opened = [json.loads(ln)["path"] for ln in Path(a.read_log).read_text(encoding="utf-8").splitlines() if ln.strip()]
    res = check(Path(a.brief).read_text(encoding="utf-8"), Path(a.handoff).read_text(encoding="utf-8"),
                opened, a.root, not a.no_hash)
    if "error" in res:
        print("FAIL: " + res["error"])
        return 1
    inputs, rows, fails, warns = res["inputs"], res["rows"], res["fails"], res["warns"]

    for w in warns:
        print("WARN:", w)
    for f in fails:
        print("FAIL:", f)
    print(f"inputs={len(inputs)} rows={len(rows)} fails={len(fails)} warns={len(warns)}")
    if a.footer:
        foot, prompt = footer_text(a.brief, a.handoff, inputs, rows, fails, warns, not a.no_hash, bool(a.read_log))
        print("\n--- delivery footer (paste under the handoff) ---\n" + foot + "\n\n--- checker prompt (paste into a fresh session) ---\n" + prompt)
    if a.log:
        count = {s: sum(1 for r in rows if r[1] == s) for s in STATUSES}
        head = ["date", "brief", "handoff", "inputs", "read_in_full", "partial", "skipped", "not_opened",
                "fails", "warns", "result", "overturned"]
        row = [datetime.date.today().isoformat(), a.brief, a.handoff, len(inputs), count["READ IN FULL"],
               count["PARTIAL"], count["SKIPPED"], count["NOT OPENED"], len(fails), len(warns),
               "FAIL" if fails else "PASS", "" if a.overturned is None else a.overturned]
        log = Path(a.log)
        new = not log.exists()
        if not new:
            first = log.read_text(encoding="utf-8").split("\n", 1)[0].split("\t")
            if first == head + ["rework"]:
                head = first
            elif first != head:
                print(f"FAIL: {log} has a header this tool does not write; not appending", file=sys.stderr)
                return 2
            elif a.rework is not None:
                print(f"FAIL: {log} has no rework column (made before --rework existed); start a new log; nothing written", file=sys.stderr)
                return 2
        elif a.rework is not None:
            head = head + ["rework"]
        if len(head) == 13:
            row.append("" if a.rework is None else a.rework)
        with open(log, "a", encoding="utf-8", newline="\n") as f:
            if new:
                f.write("\t".join(head) + "\n")
            f.write("\t".join(str(x).replace("\t", " ") for x in row) + "\n")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
