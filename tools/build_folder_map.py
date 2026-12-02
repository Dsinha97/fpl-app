"""build_folder_map.py: a generated map of this project's folders and Office documents, so a retriever can find
files that wiki/ does not cover (gitignored folders, docx/pptx/xlsx, untracked folders).

    PYTHONUTF8=1 python tools/build_folder_map.py                      write plans/map/folder-map.md and folder-map.json
    PYTHONUTF8=1 python tools/build_folder_map.py --check              read-only; exit 1 when the committed map is stale
    PYTHONUTF8=1 python tools/build_folder_map.py --hook               SessionStart hook: speaks only when the map is stale
    PYTHONUTF8=1 python tools/build_folder_map.py --text PATH [--max-chars N]
                                                                       print the text of a docx, pptx or xlsx file

The map is a routing table in front of search, not a replacement for it. Hand-written meaning lives in
plans/map/descriptions.json and project settings in plans/map/map-config.json; this tool only reads both. Standard
library only. Read-only everywhere except plans/map/. Paths excluded by rule (private, sealed, withheld, archives,
caches, secrets, agent worktrees, plus anything the config adds) are pruned before any stat or open, are never counted
or named, and cannot be read with --text. The config can add exclusions but never remove a built-in one.

Exit codes: 0 ok; 1 stale map, missing map or error; 2 bad option, bad config or refused path.
"""
import argparse
import bisect
import html
import json
import os
import re
import subprocess
import sys
import urllib.parse
import zipfile
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pbconfig  # noqa: E402

try:  # the wiki module's lint tool owns this helper; a map-only install uses the copy below
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from lint_wiki import split_frontmatter  # noqa: E402
except ImportError:
    def split_frontmatter(s):
        """Return (frontmatter text or None, body text)."""
        m = re.match(r"---\n(.*?)\n---\n", s, re.S)
        return (None, s) if not m else (m.group(1), s[m.end():])

ROOT = Path(__file__).resolve().parent.parent
OUT_REL = "plans/map"
GENERATED = {f"{OUT_REL}/folder-map.md", f"{OUT_REL}/folder-map.json"}  # never counted, so a second run gives the same bytes
MAX_ROWS = 400
CARD_CHARS = 300
PART_LIMIT = 2_000_000  # bytes read from one XML part of an Office file

# ---- what is never opened, counted or named ----------------------------------------------------------------------
# Built-in lists. plans/map/map-config.json can add to them (configure() below) and can never remove from them.
BUILTIN_DENY_NAMES = {".git", ".venv", "venv", "node_modules", "__pycache__", ".pytest_cache", ".worktrees", "_clone",
                      ".pii-store", ".pb", ".council", "_review"}  # lower-case: matched casefolded
BUILTIN_DENY_PREFIXES = ("plans/decisions/private",)  # lower-case
BUILTIN_DENY_FRAGMENTS = ("withhold", "sealed", "private-key")
SECRET_FILES = {"id_rsa", "id_ed25519", "credentials.json"}
SECRET_RE = re.compile(r"(?i)(^|[._-])(token|tokens|secret|secrets|credential|credentials)([._-]|$)")

# ---- card text policy --------------------------------------------------------------------------------------------
# Card text (the first characters of an Office file) is shown only for files git tracks under plans/, and for the
# prefixes listed in allow_ignored_body. It is never shown under a no-body prefix or for a withheld name.
BUILTIN_NO_BODY_PREFIXES = ("sources/",)
BUILTIN_NO_BODY_SEGMENT = r"report|results|funding|writeup|blind|held[-_ ]?out|private|confidential"  # substring of any folder or file name

CONFIG_REL = f"{OUT_REL}/map-config.json"
CONFIG_KEYS = ("deny_names", "deny_prefixes", "deny_fragments", "heldout", "allow_ignored_body", "no_body_prefixes",
               "no_body_segment_regex", "deep_dirs", "kinds", "wiki_dir", "manifest", "extra_notes")
DEFAULT_KINDS = {"wiki": "wiki", "sources": "source-frozen", "plans": "plan", "tools": "tool"}

# Active settings: the built-ins until configure(root) merges in the project's file.
DENY_NAMES = set(BUILTIN_DENY_NAMES)
DENY_PREFIXES = tuple(BUILTIN_DENY_PREFIXES)
DENY_FRAGMENTS = tuple(BUILTIN_DENY_FRAGMENTS)
HELDOUT_RE = None
HELDOUT_SCOPES = ()
ALLOW_IGNORED_BODY = ()
NO_BODY_PREFIXES = tuple(BUILTIN_NO_BODY_PREFIXES)
NO_BODY_SEGMENT_RE = re.compile("(?i)(?:" + BUILTIN_NO_BODY_SEGMENT + ")")
DEEP_DIRS = ("plans", "sources")
KINDS = dict(DEFAULT_KINDS)
WIKI_DIR = "wiki"
MANIFEST = "wiki/.manifest.json"
EXTRA_NOTES = ()


def _strs(raw, key, path):
    if not (isinstance(raw, list) and all(isinstance(x, str) and x.strip() for x in raw)):
        raise ValueError(f"{path}: {key} must be a list of non-empty strings")
    return [x.strip() for x in raw]


def _rel(value, key, path):
    raw = value.replace("\\", "/").strip()
    v = raw.strip("/")
    if not v or raw.startswith("/") or re.match(r"^[A-Za-z]:", v) or ".." in v.split("/"):
        raise ValueError(f"{path}: {key} must be a relative path inside the project: {value!r}")
    return v


def parse_config(raw, path=CONFIG_REL):
    """Validate a decoded config object and return the active settings. Raises ValueError, so a typo cannot pass."""
    if not isinstance(raw, dict):
        raise ValueError(f"{path} must hold a JSON object")
    unknown = sorted(set(raw) - set(CONFIG_KEYS))
    if unknown:
        raise ValueError(f"unknown key in {path}: {', '.join(unknown)}")
    out = {}
    names = _strs(raw.get("deny_names", []), "deny_names", path)
    out["DENY_NAMES"] = set(BUILTIN_DENY_NAMES) | {n.casefold() for n in names}
    prefixes = [_rel(p, "deny_prefixes", path).casefold() for p in _strs(raw.get("deny_prefixes", []), "deny_prefixes", path)]
    out["DENY_PREFIXES"] = tuple(BUILTIN_DENY_PREFIXES) + tuple(prefixes)
    frags = _strs(raw.get("deny_fragments", []), "deny_fragments", path)
    out["DENY_FRAGMENTS"] = tuple(BUILTIN_DENY_FRAGMENTS) + tuple(f.casefold() for f in frags)
    held = raw.get("heldout", {})
    if not isinstance(held, dict) or set(held) - {"pattern", "scopes"}:
        raise ValueError(f"{path}: heldout must be an object with pattern and scopes")
    pat = held.get("pattern", "")
    if not isinstance(pat, str):
        raise ValueError(f"{path}: heldout.pattern must be a string")
    try:
        out["HELDOUT_RE"] = re.compile("(?i)" + pat) if pat else None
    except re.error as exc:
        raise ValueError(f"{path}: heldout.pattern is not a valid regex ({exc})")
    scopes = [_rel(p, "heldout.scopes", path).casefold() + "/" for p in _strs(held.get("scopes", []), "heldout.scopes", path)]
    out["HELDOUT_SCOPES"] = tuple(scopes)
    out["ALLOW_IGNORED_BODY"] = tuple(_rel(p, "allow_ignored_body", path) + "/" for p in _strs(raw.get("allow_ignored_body", []), "allow_ignored_body", path))
    nb = [_rel(p, "no_body_prefixes", path) + "/" for p in _strs(raw.get("no_body_prefixes", []), "no_body_prefixes", path)]
    out["NO_BODY_PREFIXES"] = tuple(BUILTIN_NO_BODY_PREFIXES) + tuple(nb)
    extra_re = raw.get("no_body_segment_regex", "")
    if not isinstance(extra_re, str):
        raise ValueError(f"{path}: no_body_segment_regex must be a string")
    try:
        out["NO_BODY_SEGMENT_RE"] = re.compile("(?i)(?:" + BUILTIN_NO_BODY_SEGMENT + ")" + (f"|(?:{extra_re})" if extra_re else ""))
    except re.error as exc:
        raise ValueError(f"{path}: no_body_segment_regex is not a valid regex ({exc})")
    out["DEEP_DIRS"] = tuple(_rel(p, "deep_dirs", path) for p in _strs(raw.get("deep_dirs", ["plans", "sources"]), "deep_dirs", path))
    kinds = raw.get("kinds", DEFAULT_KINDS)
    if not isinstance(kinds, dict) or not all(isinstance(k, str) and isinstance(v, str) and k and v for k, v in kinds.items()):
        raise ValueError(f"{path}: kinds must map folder names to kind names")
    out["KINDS"] = {**DEFAULT_KINDS, **kinds}  # entries in the config add to the defaults and replace a default of the same name
    out["WIKI_DIR"] = _rel(raw.get("wiki_dir", "wiki"), "wiki_dir", path)
    out["MANIFEST"] = _rel(raw.get("manifest", f"{out['WIKI_DIR']}/.manifest.json"), "manifest", path)
    out["EXTRA_NOTES"] = tuple(_strs(raw.get("extra_notes", []), "extra_notes", path))
    return out


def configure(root):
    """Reset the active settings to the built-ins plus the project's map-config.json (if any). Raises ValueError."""
    p = Path(root) / CONFIG_REL
    raw = {}
    if p.is_file():
        try:
            raw = json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            raise ValueError(f"cannot read {CONFIG_REL}: {exc}")
    if isinstance(raw, dict):
        # plans/project-brain.json supplies the layout: its private directories are denied like the built-ins, and its
        # wiki directory is the default when map-config.json does not name one. map-config.json still wins.
        pb = pbconfig.load(root)
        raw = dict(raw)
        raw["deny_prefixes"] = list(raw.get("deny_prefixes", [])) + [d for d in pb["private_dirs"] if d not in raw.get("deny_prefixes", [])]
        raw.setdefault("wiki_dir", pb["wiki_dir"])
    globals().update(parse_config(raw))


TEXT = {".md", ".txt", ".json", ".jsonl", ".csv", ".tsv", ".html", ".htm", ".py", ".sh", ".yaml", ".yml", ".toml", ".tsx",
        ".ts", ".js", ".mjs", ".css", ".vtt", ".log", ".cfg", ".ini", ".xml", ".svg"}
DOCS = {".pdf", ".docx", ".pptx", ".xlsx", ".doc", ".ppt", ".xls", ".odt"}
MEDIA = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".mp4", ".mov", ".mp3", ".wav", ".ico"}
OFFICE = {".docx", ".pptx", ".xlsx"}


def norm_rel(rel):
    """Lower-case posix form of a repo-relative path, for matching only. None when the path is absolute or climbs out."""
    r = rel.replace("\\", "/")
    if r.startswith("/") or re.match(r"^[A-Za-z]:", r):
        return None
    parts = [seg.rstrip(". ") if seg not in (".", "..") else seg for seg in r.split("/") if seg not in ("", ".")]
    if ".." in parts:
        return None
    return "/".join(p.casefold() for p in parts)


def is_denied(rel):
    """rel is a path relative to the repo root (either slash, any case). True when any part of it is excluded by rule,
    and also when it is absolute or climbs out of the repository."""
    n = norm_rel(rel)
    if n is None:
        return True
    parts = n.split("/")
    for low in parts:
        if (low in DENY_NAMES or any(f in low for f in DENY_FRAGMENTS) or low.endswith((".zip", ".pem", ".p12"))
                or low.startswith(".env") or low in SECRET_FILES or SECRET_RE.search(low)):
            return True
    for p in DENY_PREFIXES:
        if n == p or n.startswith(p + "/"):
            return True
    if HELDOUT_RE is not None and any(n.startswith(sc) for sc in HELDOUT_SCOPES) and any(HELDOUT_RE.search(seg) for seg in parts):
        return True
    return False


HAVE_NATIVE_JUNCTION = hasattr(os.DirEntry, "is_junction")  # Python 3.12 and later


def _is_link(e):
    """True when the entry is a Windows junction or a symlink. Before Python 3.12 there is no is_junction, so compare
    the entry's real path with where its parent's real path says it should be."""
    if HAVE_NATIVE_JUNCTION:
        return e.is_junction() or e.is_symlink()
    try:
        here = os.path.normcase(os.path.realpath(e.path))
        expected = os.path.normcase(os.path.join(os.path.realpath(os.path.dirname(e.path)), e.name))
    except OSError:
        return True  # cannot tell: do not walk it
    return here != expected or e.is_symlink()


def real_dir(e):
    """A directory we may walk: not a symlink and not a Windows junction (which could point outside or at an excluded folder)."""
    return e.is_dir(follow_symlinks=False) and not _is_link(e)


def walk_files(root, rel=""):
    """Yield posix paths of files below rel, pruning excluded entries before any stat."""
    base = Path(root) / rel if rel else Path(root)
    try:
        with os.scandir(base) as it:
            entries = sorted(it, key=lambda e: e.name)
    except OSError:
        return
    for e in entries:
        r = f"{rel}/{e.name}" if rel else e.name
        if is_denied(r) or r in GENERATED:
            continue
        try:
            if real_dir(e):
                yield from walk_files(root, r)
            elif e.is_file(follow_symlinks=False):
                yield r
        except OSError:
            continue


def kind_of_ext(ext):
    return "text" if ext in TEXT else "docs" if ext in DOCS else "media" if ext in MEDIA else "other"


# ---- git state ---------------------------------------------------------------------------------------------------

def tracked_files(root):
    """Sorted list of tracked paths, or None when git is unavailable."""
    try:
        out = subprocess.run(["git", "-C", str(root), "ls-files", "-z"], capture_output=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return None
    return sorted(x for x in out.decode("utf-8", "replace").split("\0") if x)


def git_state(root, rel, tracked, is_dir):
    if tracked is None:
        return "unknown"
    key = rel + "/" if is_dir else rel
    i = bisect.bisect_left(tracked, key)
    if i < len(tracked) and (tracked[i].startswith(key) if is_dir else tracked[i] == key):
        return "tracked"
    try:
        r = subprocess.run(["git", "-C", str(root), "check-ignore", "-q", "--", rel], capture_output=True)
        if r.returncode == 0:
            return "ignored"
        if is_dir and any(Path(root, rel).iterdir()):
            # a folder whose files are all ignored (for example by a pattern on its contents) has nothing untracked to add
            left = subprocess.run(["git", "-C", str(root), "ls-files", "-o", "--exclude-standard", "-z", "--", rel],
                                  capture_output=True, check=True).stdout
            return "ignored" if not left else "untracked"
    except (OSError, subprocess.CalledProcessError):
        return "unknown"
    return "untracked"


# ---- ingest links ------------------------------------------------------------------------------------------------

def parse_list(fm, key):
    m = re.search(r"^%s:\s*\n((?:\s+-\s.*\n?)*)" % re.escape(key), fm + "\n", re.M)
    if not m:
        return []
    return [urllib.parse.unquote(x.strip()[1:].strip().strip('"').strip("'")) for x in m.group(1).splitlines()
            if x.strip().startswith("-")]


def wiki_citations(root):
    """source path -> sorted wiki pages that list it under sources: in their frontmatter."""
    cites = {}
    for rel in walk_files(root, WIKI_DIR):
        if not rel.endswith(".md"):
            continue
        try:
            text = (Path(root) / rel).read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        fm, _ = split_frontmatter(text)
        if fm is None:
            continue
        for src in parse_list(fm, "sources"):
            cites.setdefault(src, set()).add(rel)
    return {k: sorted(v) for k, v in cites.items()}


def load_manifest(root):
    p = Path(root) / MANIFEST
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def ingested_text(rel, is_dir, cites, manifest):
    pre = rel + "/"
    in_man = sum(1 for k in manifest if k == rel or k.startswith(pre)) if is_dir else int(rel in manifest)
    pages = {p for src, ps in cites.items() if src == rel or src.startswith(pre) for p in ps}
    bits = []
    if in_man:
        bits.append("in manifest" if not is_dir else f"{in_man} in manifest")
    if pages:
        bits.append(f"cited by {len(pages)} wiki page{'s' if len(pages) != 1 else ''}")
    return "; ".join(bits) if bits else "-"


# ---- Office text (zip + XML, standard library) ------------------------------------------------------------------

def _part(zf, name, notes=None):
    if name not in zf.namelist():
        return ""
    with zf.open(name) as f:
        data = f.read(PART_LIMIT + 1)
    if len(data) > PART_LIMIT:
        data = data[:PART_LIMIT]
        if notes is not None:
            notes.append(f"{name} is larger than {PART_LIMIT} bytes; only the first part was read")
    return data.decode("utf-8", "replace")


def _clean(s):
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def office_read(path):
    """Return (metadata title or '', non-empty paragraphs, notes). notes says what went wrong or was cut:
    'unreadable: ...' when the file is not a readable Office zip, 'part ... larger than ...' when text was cut."""
    ext = Path(path).suffix.lower()
    notes = []
    try:
        with zipfile.ZipFile(path) as zf:
            m = re.search(r"<dc:title>([^<]*)</dc:title>", _part(zf, "docProps/core.xml", notes))
            title = _clean(m.group(1)) if m else ""
            paras = []
            if ext == ".docx":
                for chunk in _part(zf, "word/document.xml", notes).split("</w:p>"):
                    t = _clean("".join(re.findall(r"<w:t(?:\s[^>]*)?>([^<]*)</w:t>", chunk)))
                    if t:
                        paras.append(t)
            elif ext == ".pptx":
                names = sorted((n for n in zf.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)),
                               key=lambda n: int(re.search(r"(\d+)", n.rsplit("/", 1)[1]).group(1)))
                for n in names:
                    for chunk in _part(zf, n, notes).split("</a:p>"):
                        t = _clean(" ".join(re.findall(r"<a:t(?:\s[^>]*)?>([^<]*)</a:t>", chunk)))
                        if t:
                            paras.append(t)
            elif ext == ".xlsx":
                for si in _part(zf, "xl/sharedStrings.xml", notes).split("</si>"):
                    t = _clean("".join(re.findall(r"<t(?:\s[^>]*)?>([^<]*)</t>", si)))
                    if t:
                        paras.append(t)
                sheets = sorted(n for n in zf.namelist() if re.fullmatch(r"xl/worksheets/sheet\d+\.xml", n))
                for n in sheets:  # inline strings (<is><t>..</t></is>) live in the sheet itself, not in sharedStrings
                    for si in re.findall(r"<is>(.*?)</is>", _part(zf, n, notes), flags=re.S):
                        t = _clean("".join(re.findall(r"<t(?:\s[^>]*)?>([^<]*)</t>", si)))
                        if t:
                            paras.append(t)
            return title, paras, notes
    except (OSError, zipfile.BadZipFile, KeyError, ValueError) as exc:
        return "", [], [f"unreadable: {type(exc).__name__}"]


def office_text(path):
    """Return (metadata title or '', list of non-empty paragraphs). Empty on any failure."""
    title, paras, _ = office_read(path)
    return title, paras


def body_allowed(rel, git):
    """Whether card text (the first characters of the body) may be copied into the tracked map."""
    low = rel.lower()
    parts = low.split("/")
    if any(low.startswith(p.lower()) for p in NO_BODY_PREFIXES):
        return False
    if any(NO_BODY_SEGMENT_RE.search(seg) for seg in parts):
        return False
    if any(rel.startswith(a) for a in ALLOW_IGNORED_BODY):
        return True
    return git == "tracked" and low.startswith("plans/")


def make_card(root, rel, git, cites, manifest):
    allowed = body_allowed(rel, git)
    meta, paras = office_text(Path(root) / rel)
    stem = Path(rel).stem
    if meta and len(meta) <= 200:
        title = meta
    elif allowed and paras:
        title = paras[0][:120]
    else:
        title = stem
    body = ""
    if allowed and paras:
        full = " ".join(paras)
        body = full[:CARD_CHARS] + ("…" if len(full) > CARD_CHARS else "")
    return {"path": rel, "format": Path(rel).suffix.lower().lstrip("."), "git": git, "title": title,
            "ingested": ingested_text(rel, False, cites, manifest), "body": body,
            "body_rule": "shown" if allowed else "withheld by rule"}


# ---- rows --------------------------------------------------------------------------------------------------------

def infer_kind(root, rel, is_dir):
    top = rel.split("/")[0]
    if not is_dir:
        return "file"
    if (Path(root) / rel / ".git").exists():
        return "code-repo"
    return KINDS.get(top, "other")


def readers_for(exts):
    out = []
    if any(e in TEXT for e in exts):
        out.append("Read")
    if ".pdf" in exts:
        out.append("pdftotext -enc UTF-8 FILE -")
    if any(e in OFFICE for e in exts):
        out.append("python tools/build_folder_map.py --text FILE")
    if not out and any(e in MEDIA for e in exts):
        out.append("none (media)")
    return "; ".join(out) if out else "-"


def make_row(root, rel, is_dir, tracked, cites, manifest, descs):
    counts, exts = Counter(), Counter()
    if is_dir:
        for f in walk_files(root, rel):
            ext = os.path.splitext(f)[1].lower()
            counts[kind_of_ext(ext)] += 1
            exts[ext or "(none)"] += 1
    else:
        ext = os.path.splitext(rel)[1].lower()
        counts[kind_of_ext(ext)] += 1
        exts[ext or "(none)"] += 1
    d = descs.get(rel, {})
    return {
        "path": rel, "type": "folder" if is_dir else "file",
        "kind": d.get("kind") or infer_kind(root, rel, is_dir),
        "git": git_state(root, rel, tracked, is_dir),
        "files": {k: counts.get(k, 0) for k in ("text", "docs", "media", "other")},
        "formats": [f"{e} {n}" for e, n in sorted(exts.items(), key=lambda x: (-x[1], x[0]))[:5]],
        "status": d.get("status") or "unknown",
        "reader": readers_for(set(exts)),
        "ingested": ingested_text(rel, is_dir, cites, manifest),
        "description": d.get("description", ""),
        "aliases": sorted(d.get("aliases", [])),
    }


def load_descriptions(root):
    p = Path(root) / OUT_REL / "descriptions.json"
    try:
        return json.loads(p.read_text(encoding="utf-8")).get("paths", {})
    except (OSError, ValueError):
        return {}


def rules_lines():
    """The rules section of the rendered map. Stored in the map data so --check can compare it without the config."""
    lines = ["Paths excluded by rule (restricted material, archives, caches, credentials, agent worktrees and anything the project "
             "config adds) are not opened, counted or named here.",
             "Card text is shown only for files git tracks under `plans/`"
             + (" and for the documents under " + ", ".join(f"`{a}`" for a in ALLOW_IGNORED_BODY) if ALLOW_IGNORED_BODY else "")
             + "; never under " + ", ".join(f"`{p}`" for p in NO_BODY_PREFIXES)
             + ", and never for a folder or file name containing report, results, funding, writeup, blind, held-out, private or confidential"
             + (" (or a pattern the project config adds)" if NO_BODY_SEGMENT_RE.pattern != "(?i)(?:" + BUILTIN_NO_BODY_SEGMENT + ")" else "") + ".",
             "File counts change daily; `--check` reports count changes as warnings and a missing or extra path as a failure."]
    return lines + list(EXTRA_NOTES)


def build(root, use_git=True):
    root = Path(root)
    configure(root)
    tracked = tracked_files(root) if use_git else None
    cites, manifest, descs = wiki_citations(root), load_manifest(root), load_descriptions(root)
    rel_paths = []  # (rel, is_dir)
    with os.scandir(root) as it:
        for e in sorted(it, key=lambda e: e.name):
            if is_denied(e.name):
                continue
            if real_dir(e):
                rel_paths.append((e.name, True))
                if e.name in DEEP_DIRS:
                    with os.scandir(e.path) as it2:
                        for e2 in sorted(it2, key=lambda x: x.name):
                            r2 = f"{e.name}/{e2.name}"
                            if real_dir(e2) and not is_denied(r2):
                                rel_paths.append((r2, True))
            elif e.is_file(follow_symlinks=False):
                rel_paths.append((e.name, False))
    # a described path that exists but is not at depth 1 or 2 still gets a row (for example vendor/some-lib)
    have = {r for r, _ in rel_paths}
    for rel in sorted(descs):
        if rel not in have and not is_denied(rel) and (root / rel).is_dir():
            rel_paths.append((rel, True))
    rows = sorted((make_row(root, r, d, tracked, cites, manifest, descs) for r, d in rel_paths), key=lambda r: r["path"])
    cards = []
    for rel in walk_files(root):
        if os.path.splitext(rel)[1].lower() in OFFICE and not rel.startswith(WIKI_DIR + "/"):
            git = git_state(root, rel, tracked, False)
            cards.append(make_card(root, rel, git, cites, manifest))
    cards.sort(key=lambda c: c["path"])
    return {"schema": 1, "generated_by": "tools/build_folder_map.py", "rules": rules_lines(), "rows": rows, "cards": cards}


# ---- output ------------------------------------------------------------------------------------------------------

def cell(s):
    return str(s).replace("|", "\\|").replace("\n", " ")


def link(path, is_dir=False):
    return f"[{cell(path)}](../../{urllib.parse.quote(path, safe='/')}{'/' if is_dir else ''})"


def render_md(data):
    L = ["# Folder map", "",
         "> Generated by `tools/build_folder_map.py`; do not edit by hand. Meaning and aliases are edited in "
         "`plans/map/descriptions.json`, then the tool is run again. A routing table in front of search, not a replacement for it.",
         "", "## How to use", "",
         "- Find the area in the table (names and aliases are written to be searched), then use the reader shown for its formats.",
         "- A `.docx`, `.pptx` or `.xlsx` file cannot be searched with grep. Its card below holds a title and, where the rules allow, the first "
         "300 characters; to read it all run `PYTHONUTF8=1 python tools/build_folder_map.py --text PATH`.",
         "- `Git` says whether git can see the folder: `tracked`, `ignored` (git tools miss it) or `untracked`. A folder git ignores is invisible to "
         "git-based tools and to `git grep`.",
         "- `Ingested` shows manifest entries and wiki pages that cite files under the path in their frontmatter `sources:` list (links in a page body "
         "are not counted). `-` means no such citation.",
         "- After an ingest or when a folder is added, run the tool again; `--check` fails when the map is structurally stale.",
         "", "## Readers by format", "", "| Format | Reader |", "|---|---|",
         "| text (md, txt, json, py, html, csv ...) | `Read`, `Grep` |",
         "| pdf | `pdftotext -enc UTF-8 FILE -` (on PATH with Git Bash) |",
         "| docx, pptx, xlsx | `python tools/build_folder_map.py --text FILE` (standard library only) |",
         "| png, jpg, mp4 ... | open in a viewer; nothing to search |",
         "", "## Folders and files", "",
         "| Path | Kind (status) | Git | Files: text / docs / media / other | Ingested | What it is |", "|---|---|---|---|---|---|"]
    for r in data["rows"]:
        f = r["files"]
        what = r["description"] or "(description needed)"
        if r["aliases"]:
            what += " Also called: " + ", ".join(r["aliases"]) + "."
        L.append(f"| {link(r['path'], r['type'] == 'folder')} | {cell(r['kind'])} ({cell(r['status'])}) | {r['git']} | "
                 f"{f['text']} / {f['docs']} / {f['media']} / {f['other']} | {cell(r['ingested'])} | {cell(what)} |")
    L += ["", "## Office documents outside the wiki (cards)", "",
          "| Path | Git | Title | Ingested | Card text |", "|---|---|---|---|---|"]
    for c in data["cards"]:
        body = cell(c["body"]) if c["body"] else f"({c['body_rule']})"
        L.append(f"| {link(c['path'])} | {c['git']} | {cell(c['title'])} | {cell(c['ingested'])} | {body} |")
    L += ["", "## Rules", ""] + [f"- {line}" for line in data.get("rules", [])] + [""]
    return "\n".join(L)


def write_outputs(root, data):
    out = Path(root) / OUT_REL
    out.mkdir(parents=True, exist_ok=True)
    (out / "folder-map.json").write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    (out / "folder-map.md").write_text(render_md(data), encoding="utf-8", newline="\n")


def norm_eol(s):
    return s.replace("\r\n", "\n")


def check(root):
    """Return (exit code, messages). Read-only."""
    root = Path(root)
    jp, mp = root / OUT_REL / "folder-map.json", root / OUT_REL / "folder-map.md"
    if not jp.is_file() or not mp.is_file():
        return 1, ["FAIL no committed map: run tools/build_folder_map.py"]
    try:
        configure(root)
    except ValueError as exc:
        return 1, [f"FAIL {exc}"]
    try:
        old = json.loads(norm_eol(jp.read_text(encoding="utf-8")))
        if not isinstance(old.get("rows"), list) or not isinstance(old.get("cards"), list):
            raise ValueError("rows or cards missing")
    except (OSError, ValueError) as exc:
        return 1, [f"FAIL folder-map.json is unreadable ({type(exc).__name__}): run tools/build_folder_map.py"]
    cur = build(root)
    msgs, fail = [], False
    op, cp = {r["path"] for r in old["rows"]}, {r["path"] for r in cur["rows"]}
    for p in sorted(cp - op):
        msgs.append(f"FAIL new path without a row: {p}")
        fail = True
    for p in sorted(op - cp):
        msgs.append(f"FAIL row for a path that no longer exists: {p}")
        fail = True
    for key in sorted(load_descriptions(root)):
        if is_denied(key) or not (root / key).exists():
            msgs.append(f"FAIL descriptions.json key is excluded or missing: {key}")
            fail = True
    if norm_eol(mp.read_text(encoding="utf-8")) != render_md(old):
        msgs.append("FAIL folder-map.md does not match folder-map.json (edited by hand?)")
        fail = True
    oldrows = {r["path"]: r for r in old["rows"]}
    drift = [p for p in sorted(cp & op) if oldrows[p]["files"] != next(r for r in cur["rows"] if r["path"] == p)["files"]]
    if drift:
        msgs.append(f"warn file counts changed under {len(drift)} row(s): {', '.join(drift[:5])}{' ...' if len(drift) > 5 else ''}")
    gdrift = [p for p in sorted(cp & op) if oldrows[p]["git"] != next(r for r in cur["rows"] if r["path"] == p)["git"]]
    if gdrift:
        msgs.append(f"warn git state changed for: {', '.join(gdrift)}")
    ocards, ccards = {c["path"] for c in old["cards"]}, {c["path"] for c in cur["cards"]}
    if ocards != ccards:
        msgs.append(f"warn office documents changed: {len(ccards - ocards)} new, {len(ocards - ccards)} gone")
    hand = ("description", "aliases", "kind", "status")  # edited by hand in descriptions.json
    if any(r[k] != oldrows[r["path"]].get(k) for r in cur["rows"] if r["path"] in oldrows for k in hand):
        msgs.append("warn descriptions.json changed since the map was built: run the tool again")
    if old.get("rules") != cur["rules"]:
        msgs.append("warn map-config.json changed since the map was built: run the tool again")
    derived = [r["path"] for r in cur["rows"] if r["path"] in oldrows
               and any(r[k] != oldrows[r["path"]].get(k) for k in ("reader", "ingested", "type"))]
    if derived:
        msgs.append(f"warn readers or ingest links changed for {len(derived)} row(s): {', '.join(derived[:5])}"
                    f"{' ...' if len(derived) > 5 else ''}")
    ocd = {c["path"]: c for c in old["cards"]}
    cdrift = [c["path"] for c in cur["cards"] if c["path"] in ocd
              and any(c.get(k) != ocd[c["path"]].get(k) for k in ("title", "body", "body_rule", "ingested", "git"))]
    if cdrift:
        msgs.append(f"warn office document cards changed: {', '.join(cdrift[:5])}{' ...' if len(cdrift) > 5 else ''}")
    blank = [r["path"] for r in cur["rows"] if not r["description"]]
    if blank:
        msgs.append(f"warn {len(blank)} row(s) have no description: {', '.join(blank[:6])}{' ...' if len(blank) > 6 else ''}")
    if len(cur["rows"]) > MAX_ROWS:
        msgs.append(f"warn {len(cur['rows'])} rows is over the {MAX_ROWS} cap")
    if not msgs:
        msgs.append("OK map is current")
    return (1 if fail else 0), msgs


def hook_lines(root):
    """Lines for a SessionStart hook: failures and a changed descriptions.json only. Count drift stays quiet."""
    code, msgs = check(root)
    keep = [m for m in msgs if m.startswith("FAIL") or "descriptions.json changed" in m or "map-config.json changed" in m]
    return keep[:6] + ([f"... and {len(keep) - 6} more"] if len(keep) > 6 else [])


def cmd_hook(root):
    """Print one SessionStart JSON object when the map needs attention; print nothing otherwise. Never fails."""
    try:
        lines = hook_lines(root)
    except Exception as exc:  # a session-start helper must never break a session, but it must not hide that it broke
        lines = [f"folder map check failed ({type(exc).__name__}); run tools/build_folder_map.py --check"]
    if lines:
        text = "Folder map is stale (run tools/build_folder_map.py, then check plans/map/):\n" + "\n".join(lines)
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": text}}))
    return 0


def cmd_text(root, arg, max_chars):
    if max_chars < 1:
        print("refused: --max-chars must be at least 1", file=sys.stderr)
        return 2
    root = Path(root).resolve()
    try:
        configure(root)
    except ValueError as exc:
        print(f"refused: {exc}", file=sys.stderr)
        return 2
    p = Path(arg)
    p = (p if p.is_absolute() else root / p).resolve()
    try:
        rel = p.relative_to(root).as_posix()
    except ValueError:
        print("refused: path is outside the repository", file=sys.stderr)
        return 2
    if is_denied(rel):
        print("refused: path is excluded by rule", file=sys.stderr)
        return 2
    if p.suffix.lower() not in OFFICE or not p.is_file():
        print("only existing .docx, .pptx and .xlsx files are read here; use Read for text and pdftotext for pdf", file=sys.stderr)
        return 2
    title, paras, notes = office_read(p)
    if any(n.startswith("unreadable") for n in notes):
        print(f"cannot read {rel}: {notes[0]} (corrupt, password-protected or not an Office file)", file=sys.stderr)
        return 1
    if not paras and not title:
        print(f"no text found in {rel}" + "".join(f"; {n}" for n in notes), file=sys.stderr)
        return 1
    out = (f"# {title}\n\n" if title else "") + "\n".join(paras)
    print(out[:max_chars] + ("\n[truncated]" if len(out) > max_chars else ""))
    for n in notes:
        print(f"note: {n}", file=sys.stderr)
    return 0


def main(argv=None, root=None):
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true", help="read-only staleness check")
    ap.add_argument("--hook", action="store_true", help="SessionStart hook: speak only when the map is stale")
    ap.add_argument("--text", metavar="PATH", help="print the text of a docx, pptx or xlsx file")
    ap.add_argument("--max-chars", type=int, default=20000)
    ap.add_argument("--root", metavar="DIR", help="the project folder (default: the folder above tools/; needed when run from the plugin)")
    args = ap.parse_args(argv)
    root = Path(args.root).resolve() if args.root else (Path(root) if root else ROOT)
    if args.hook:
        return cmd_hook(root)
    if args.text:
        return cmd_text(root, args.text, args.max_chars)
    if args.check:
        code, msgs = check(root)
        print("\n".join(msgs))
        return code
    try:
        data = build(root)
    except ValueError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    write_outputs(root, data)
    print(f"wrote {OUT_REL}/folder-map.md and folder-map.json: {len(data['rows'])} rows, {len(data['cards'])} cards")
    if len(data["rows"]) > MAX_ROWS:
        print(f"warning: more than {MAX_ROWS} rows; ask about depth", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
