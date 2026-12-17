"""project-brain claims: who is editing what right now. Standard library only.

Two kinds of project, one tool. The mode comes from `agent_model` in plans/project-brain.json:

  equal         co-equal agents who may all edit anything. Before editing a shared file, a wiki page, a sheet or an
                output folder an agent claims it in plans/agents/ACTIVE.md and releases it when done.
  hierarchical  one main agent and lane agents. The brief is the claim, so there is no ACTIVE.md. The tool checks the
                open briefs for overlapping "May touch" lists and for briefs that stayed open too long.

    python tools/claims.py claim AGENT WHAT [--ttl 2h]   equal mode: take a claim, or exit 1 if someone holds it
    python tools/claims.py release AGENT [--what TEXT]   drop this agent's claims (all, or those containing TEXT)
    python tools/claims.py list [--stale]                every claim with its age; --stale shows only expired ones
    python tools/claims.py check-briefs [--days 14]      hierarchical mode: overlaps between open briefs, stale briefs
    python tools/claims.py hook                          one-line summary for `pb.py start`; silent when all is well

Claim line (the format is plain text so any agent can read or write it by hand):
    - <agent> | <what: files, pages, sheet rows, folders; comma-separated> | started YYYY-MM-DD HH:MM [| ttl 2h]

A claim expires after its ttl (default 2 hours). An expired claim blocks nobody: the next claim over the same thing
takes it over and says so. A claim is advisory, like a lock file: it works because every agent checks it, and the lock
below only stops two agents from writing the file in the same instant. It never deletes anything but claim lines.

Exit codes: 0 ok, 1 a claim is held by someone else, 2 bad option or unreadable setup.
Tests: python -m unittest tests/test_claims.py
"""
import argparse
import datetime
import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
try:
    import pbconfig
except ImportError:  # a copy without pbconfig still works in equal mode
    pbconfig = None

ACTIVE_REL = "plans/agents/ACTIVE.md"
BRIEFS_REL = "plans/agents/briefs"
LOCK_REL = ".pb/active.lock"
DEFAULT_TTL = datetime.timedelta(hours=2)
STALE_BRIEF_DAYS = 14
TS_FMT = "%Y-%m-%d %H:%M"
CLAIM_RE = re.compile(r"^-\s+(?P<agent>[^|]+?)\s*\|\s*(?P<what>.+?)\s*\|\s*started\s+(?P<ts>\d{4}-\d{2}-\d{2} \d{2}:\d{2})"
                      r"(?:\s*\|\s*ttl\s+(?P<ttl>\d+[mh]))?\s*$")
HEADER = """# Active claims

One line per thing an agent is editing right now, so co-equal agents never edit the same file, sheet or folder at once.
Add a line before you start (`python tools/claims.py claim AGENT WHAT`); remove it when you finish (`release`).
A claim expires after its ttl (default 2 hours); an expired claim blocks nobody.

Format: `- <agent> | <what: file, wiki page, sheet rows, output folder> | started YYYY-MM-DD HH:MM [| ttl 2h]`

## Claims

"""


def project_root():
    return Path(__file__).resolve().parent.parent


def agent_model(root):
    if pbconfig is None:
        return "hierarchical"
    return pbconfig.load_or_default(root).get("agent_model", "hierarchical")


def parse_ttl(text):
    m = re.fullmatch(r"(\d+)([mh])", text.strip())
    if not m:
        raise ValueError(f"ttl must look like 90m or 2h, not {text!r}")
    n = int(m.group(1))
    if n <= 0:
        raise ValueError("ttl must be more than zero")
    return datetime.timedelta(minutes=n) if m.group(2) == "m" else datetime.timedelta(hours=n)


def fmt_ttl(td):
    mins = int(td.total_seconds() // 60)
    return f"{mins // 60}h" if mins % 60 == 0 else f"{mins}m"


def parse_claims(text):
    """Claims in a file: [(line index, dict)]. A line that does not match the format is not a claim."""
    out = []
    for i, line in enumerate(text.split("\n")):
        m = CLAIM_RE.match(line.rstrip("\r"))
        if m:
            ttl = parse_ttl(m.group("ttl")) if m.group("ttl") else DEFAULT_TTL
            started = datetime.datetime.strptime(m.group("ts"), TS_FMT)
            out.append((i, {"agent": m.group("agent").strip(), "what": m.group("what"), "started": started,
                            "ttl": ttl, "expires": started + ttl, "explicit_ttl": bool(m.group("ttl"))}))
    return out


def norm_item(s):
    return s.strip().strip("`").replace("\\", "/").strip().rstrip("/").casefold()


def items(what):
    return [norm_item(x) for x in re.split(r",\s+|;\s*", what) if norm_item(x)]


def overlap(a, b):
    """True when two path lists share a path or one holds a folder the other sits under."""
    for x in items(a):
        for y in items(b):
            if x == y or x.startswith(y + "/") or y.startswith(x + "/"):
                return True
    return False


def is_expired(claim, now):
    return now >= claim["expires"]


class Lock:
    """A lock file made with O_EXCL, so two agents cannot rewrite ACTIVE.md in the same instant.
    A lock older than 30 seconds is left over from a crash and is removed."""

    def __init__(self, root, wait=5.0):
        self.path = Path(root) / LOCK_REL
        self.wait = wait

    def __enter__(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        end = time.time() + self.wait
        while True:
            try:
                fd = os.open(str(self.path), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
                os.write(fd, str(os.getpid()).encode())
                os.close(fd)
                return self
            except (FileExistsError, PermissionError):  # Windows reports a lock that is being deleted as PermissionError
                try:
                    if time.time() - self.path.stat().st_mtime > 30:
                        self.path.unlink()
                        continue
                except OSError:
                    pass
                if time.time() > end:
                    raise TimeoutError(f"could not get {LOCK_REL} in {self.wait:.0f}s: another agent is writing ACTIVE.md")
                time.sleep(0.02)

    def __exit__(self, *exc):
        try:
            self.path.unlink()
        except OSError:
            pass


def read_active(root):
    p = Path(root) / ACTIVE_REL
    return p.read_text(encoding="utf-8") if p.is_file() else HEADER


def write_active(root, text):
    p = Path(root) / ACTIVE_REL
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + ".tmp")
    tmp.write_text(text, encoding="utf-8", newline="\n")
    for attempt in range(5):  # Windows refuses os.replace while a reader holds the file open
        try:
            os.replace(tmp, p)
            return
        except PermissionError:
            if attempt == 4:
                raise
            time.sleep(0.05)


def claim_line(agent, what, now, ttl):
    tail = f" | ttl {fmt_ttl(ttl)}" if ttl != DEFAULT_TTL else ""
    return f"- {agent} | {what} | started {now.strftime(TS_FMT)}{tail}"


def do_claim(root, agent, what, now, ttl=DEFAULT_TTL, wait=5.0):
    """Take a claim. Returns (ok, messages). Not ok when a live claim by another agent overlaps."""
    if "|" in agent or "|" in what or not agent.strip() or not what.strip():
        raise ValueError("agent and what must be non-empty and must not contain |")
    with Lock(root, wait):
        text = read_active(root)
        lines = text.split("\n")
        msgs, drop = [], set()
        for i, c in parse_claims(text):
            if not overlap(what, c["what"]):
                continue
            if c["agent"] == agent:
                drop.add(i)  # the same agent claiming again refreshes its own line
            elif is_expired(c, now):
                drop.add(i)
                msgs.append(f"took over an expired claim: {c['agent']} | {c['what']} (started {c['started'].strftime(TS_FMT)}, "
                            f"ttl {fmt_ttl(c['ttl'])})")
            else:
                return False, [f"BLOCKED: {c['agent']} holds {c['what']} since {c['started'].strftime(TS_FMT)} "
                               f"(expires {c['expires'].strftime(TS_FMT)}). Wait, or ask the user."]
        lines = [l for i, l in enumerate(lines) if i not in drop]
        if "## Claims" not in "\n".join(lines):
            lines += ["", "## Claims", ""]
        while lines and lines[-1] == "":
            lines.pop()
        lines += [claim_line(agent, what, now, ttl), ""]
        write_active(root, "\n".join(lines))
        msgs.append(f"claimed for {fmt_ttl(ttl)}: {agent} | {what}")
        return True, msgs


def do_release(root, agent, what=None, wait=5.0):
    """Drop this agent's claims (those containing `what`, or all). Returns the removed lines."""
    with Lock(root, wait):
        text = read_active(root)
        lines = text.split("\n")
        drop = {i for i, c in parse_claims(text)
                if c["agent"] == agent and (what is None or what.casefold() in c["what"].casefold())}
        if drop:
            write_active(root, "\n".join(l for i, l in enumerate(lines) if i not in drop))
        return [lines[i] for i in sorted(drop)]


def age_text(td):
    mins = max(int(td.total_seconds() // 60), 0)
    return f"{mins // 60}h{mins % 60:02d}m" if mins >= 60 else f"{mins}m"


# ---- hierarchical mode: briefs -------------------------------------------------------------------------------

BRIEF_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})-(.+)\.md$")


def lane_names(root):
    base = Path(root) / "plans" / "agents"
    if not base.is_dir():
        return []
    return sorted((p.name for p in base.iterdir() if p.is_dir() and p.name not in ("briefs", "prompts")), key=len, reverse=True)


def split_brief_name(name, lanes):
    """(date, agent, topic) from YYYY-MM-DD-<agent>-<topic>.md. The agent is the longest lane folder that fits, else the first word."""
    m = BRIEF_RE.match(name)
    if not m:
        return None
    rest = m.group(2)
    for lane in lanes:
        if rest.startswith(lane + "-"):
            return m.group(1), lane, rest[len(lane) + 1:]
    head, _, topic = rest.partition("-")
    return m.group(1), head, topic


def may_touch(text):
    """Paths named under the '## May touch' heading of a brief."""
    out, on = [], False
    for line in text.replace("\r\n", "\n").split("\n"):
        if line.startswith("## "):
            on = line.strip().lower() == "## may touch"
            continue
        if not on or not line.strip():
            continue
        s = re.sub(r"^\s*[-*]\s+", "", line).strip()
        ticks = re.findall(r"`([^`]+)`", s)
        parts = ticks if ticks else re.split(r",\s+", re.sub(r"\s+\(.*$", "", s))
        out += [norm_item(p) for p in parts if norm_item(p) and len(norm_item(p)) > 2]
    return out


def handoff_done(root, agent, topic, resolved):
    p = Path(root) / "plans" / "agents" / agent / f"HANDOFF-{topic}.md"
    rel = p.relative_to(root).as_posix()
    if rel in resolved:
        return True
    if not p.is_file():
        return False
    first = next((l.strip() for l in p.read_text(encoding="utf-8", errors="replace").split("\n")
                  if l.strip() and not l.strip().startswith(("---", "title:", "status:", "updated:"))), "")
    return first == "STATUS: DONE"


def open_briefs(root):
    """Briefs with no finished handoff: [{name, date, agent, topic, touch}]."""
    root = Path(root)
    bdir = root / BRIEFS_REL
    if not bdir.is_dir():
        return []
    lanes = lane_names(root)
    res_file = root / "plans" / "agents" / "resolved-handoffs.txt"
    resolved = set()
    if res_file.is_file():
        for l in res_file.read_text(encoding="utf-8", errors="replace").splitlines():
            l = l.split("#", 1)[0].strip()
            if l:
                resolved.add(l.replace("\\", "/"))
    out = []
    for p in sorted(bdir.glob("*.md")):
        parts = split_brief_name(p.name, lanes)
        if not parts:
            continue
        date, agent, topic = parts
        if handoff_done(root, agent, topic, resolved):
            continue
        out.append({"name": p.name, "date": datetime.date.fromisoformat(date), "agent": agent, "topic": topic,
                    "touch": may_touch(p.read_text(encoding="utf-8", errors="replace"))})
    return out


def check_briefs(root, today, days=STALE_BRIEF_DAYS):
    """(overlaps, stale): overlapping May-touch paths between two open briefs, and open briefs older than `days`."""
    briefs = open_briefs(root)
    overlaps = []
    for i, a in enumerate(briefs):
        for b in briefs[i + 1:]:
            hit = [x for x in a["touch"] for y in b["touch"] if x == y or x.startswith(y + "/") or y.startswith(x + "/")]
            if hit:
                overlaps.append((a["name"], b["name"], sorted(set(hit))[:3]))
    stale = [(b["name"], (today - b["date"]).days) for b in briefs if (today - b["date"]).days > days]
    return overlaps, stale


# ---- commands ------------------------------------------------------------------------------------------------

def summary_lines(root, now, days=STALE_BRIEF_DAYS):
    """What `pb.py start` shows. Empty when there is nothing to say."""
    lines = []
    if agent_model(root) == "equal":
        claims = [c for _, c in parse_claims(read_active(root))]
        live = [c for c in claims if not is_expired(c, now)]
        stale = [c for c in claims if is_expired(c, now)]
        if live:
            lines.append("claims: held now: " + "; ".join(f"{c['agent']} on {c['what'][:70]} ({age_text(now - c['started'])} ago)" for c in live[:4])
                         + (f" and {len(live) - 4} more" if len(live) > 4 else "") + ". Do not edit those; wait or ask the user.")
        if stale:
            lines.append(f"claims: {len(stale)} expired claim(s) in {ACTIVE_REL}: "
                         + "; ".join(f"{c['agent']} on {c['what'][:60]} ({age_text(now - c['started'])} old, ttl {fmt_ttl(c['ttl'])})" for c in stale[:4])
                         + ". The holder may have crashed: ask the user, or take over with `python tools/claims.py claim`.")
    else:
        overlaps, stale = check_briefs(root, now.date(), days)
        for a, b, hit in overlaps[:3]:
            lines.append(f"briefs: {a} and {b} both list {', '.join(hit)} under May touch: two agents could edit the same files.")
        for name, age in stale[:3]:
            lines.append(f"briefs: {name} has been open {age} days with no finished handoff.")
    return lines


def main(argv=None, now=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", help="project root (default: the folder above tools/)")
    ap.add_argument("--now", help="YYYY-MM-DD HH:MM, for tests")
    sub = ap.add_subparsers(dest="cmd", required=True)
    pc = sub.add_parser("claim")
    pc.add_argument("agent")
    pc.add_argument("what")
    pc.add_argument("--ttl", default="2h")
    pr = sub.add_parser("release")
    pr.add_argument("agent")
    pr.add_argument("--what")
    pl = sub.add_parser("list")
    pl.add_argument("--stale", action="store_true")
    pb_ = sub.add_parser("check-briefs")
    pb_.add_argument("--days", type=int, default=STALE_BRIEF_DAYS)
    sub.add_parser("hook")
    try:
        args = ap.parse_args(argv)
    except SystemExit as e:
        return 2 if e.code else 0
    root = Path(args.root) if args.root else project_root()
    try:
        now = datetime.datetime.strptime(args.now, TS_FMT) if args.now else (now or datetime.datetime.now().replace(second=0, microsecond=0))
    except ValueError:
        print("--now must be YYYY-MM-DD HH:MM", file=sys.stderr)
        return 2
    try:
        if args.cmd == "claim":
            if agent_model(root) != "equal":
                print("note: agent_model is not 'equal' in plans/project-brain.json; claims are for co-equal agents "
                      "(a hierarchical project claims by brief). Claiming anyway.", file=sys.stderr)
            ok, msgs = do_claim(root, args.agent, args.what, now, parse_ttl(args.ttl))
            print("\n".join(msgs))
            return 0 if ok else 1
        if args.cmd == "release":
            gone = do_release(root, args.agent, args.what)
            print(f"released {len(gone)} claim(s)" + ("".join("\n  " + g for g in gone)))
            return 0
        if args.cmd == "list":
            rows = [c for _, c in parse_claims(read_active(root))]
            if args.stale:
                rows = [c for c in rows if is_expired(c, now)]
            for c in rows:
                state = "EXPIRED" if is_expired(c, now) else "live"
                print(f"{state:7} {c['agent']} | {c['what']} | {age_text(now - c['started'])} old, ttl {fmt_ttl(c['ttl'])}")
            if not rows:
                print("no stale claims" if args.stale else "no claims")
            return 0
        if args.cmd == "check-briefs":
            overlaps, stale = check_briefs(root, now.date(), args.days)
            for a, b, hit in overlaps:
                print(f"OVERLAP {a} and {b}: {', '.join(hit)}")
            for name, age in stale:
                print(f"STALE   {name}: open {age} days with no finished handoff")
            if not overlaps and not stale:
                print(f"{len(open_briefs(root))} open brief(s); no overlaps, none older than {args.days} days")
            return 0
        if args.cmd == "hook":
            lines = summary_lines(root, now)
            if lines:
                print("\n".join(lines))
            return 0
    except (ValueError, TimeoutError, OSError) as exc:
        print(f"claims: {exc}", file=sys.stderr)
        return 2
    return 2


if __name__ == "__main__":
    sys.exit(main())
