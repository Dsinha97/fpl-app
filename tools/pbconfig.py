"""project-brain: shared project layout settings. Standard library only.

One optional file, `plans/project-brain.json`, says where this project keeps things. Every tool reads it through
`load(root)`. With no file, the defaults below apply, so a project laid out the standard way needs nothing.

    {
      "wiki_dir": "docs/wiki",             # the wiki (index.md, .manifest.json)
      "sources_dir": "docs/sources",       # frozen raw material
      "log": "docs/wiki/log.md",           # one line per action
      "decisions_dir": "plans-private/Decisions",
      "gotchas_dir": "plans-private/Gotchas",   # one file per gotcha plus index.md; "" if none
      "private_dirs": ["plans-private"],   # never opened by agents, never listed in the map, gitignored by init
      "public_repo": true,                 # the repo is public: tools take the stricter reading of any rule
      "agent_model": "equal"               # "hierarchical" (default: one main agent, lane agents) or "equal" (co-equal agents)
    }

All paths are relative to the project root, use "/" and may not leave the project. A bad file raises ValueError, so a
typo cannot pass as a clean run.
"""
import json
import re
from pathlib import Path

CONFIG_REL = "plans/project-brain.json"
DEFAULTS = {
    "wiki_dir": "wiki",
    "sources_dir": "sources",
    "log": "log.md",
    "decisions_dir": "plans/Decisions",
    "gotchas_dir": "",
    "private_dirs": ["plans/Decisions/private"],
    "public_repo": False,
    "agent_model": "hierarchical",
}
AGENT_MODELS = ("hierarchical", "equal")
PATH_KEYS = ("wiki_dir", "sources_dir", "log", "decisions_dir")
OPTIONAL_PATH_KEYS = ("gotchas_dir",)


def rel(value, key, path=CONFIG_REL):
    """Validate one project-relative path and return it normalised (no leading or trailing slash)."""
    if not isinstance(value, str):
        raise ValueError(f"{path}: {key} must be a string")
    raw = value.replace("\\", "/").strip()
    v = raw.strip("/")
    if not v or raw.startswith("/") or re.match(r"^[A-Za-z]:", v) or ".." in v.split("/"):
        raise ValueError(f"{path}: {key} must be a relative path inside the project: {value!r}")
    return v


def parse(raw, path=CONFIG_REL):
    """Validate a decoded config object and return the full settings (defaults filled in)."""
    if not isinstance(raw, dict):
        raise ValueError(f"{path} must hold a JSON object")
    unknown = sorted(set(raw) - set(DEFAULTS))
    if unknown:
        raise ValueError(f"unknown key in {path}: {', '.join(unknown)}")
    out = {k: (list(v) if isinstance(v, list) else v) for k, v in DEFAULTS.items()}
    for k in PATH_KEYS:
        if k in raw:
            out[k] = rel(raw[k], k, path)
    for k in OPTIONAL_PATH_KEYS:
        if k in raw:
            out[k] = rel(raw[k], k, path) if raw[k] != "" else ""
    if "private_dirs" in raw:
        pd = raw["private_dirs"]
        if not isinstance(pd, list):
            raise ValueError(f"{path}: private_dirs must be a list of paths")
        out["private_dirs"] = [rel(p, "private_dirs", path) for p in pd]
    elif "decisions_dir" in raw:
        # The standard private folder follows the decisions folder unless the project says otherwise.
        out["private_dirs"] = [out["decisions_dir"] + "/private"]
    if "public_repo" in raw:
        if not isinstance(raw["public_repo"], bool):
            raise ValueError(f"{path}: public_repo must be true or false")
        out["public_repo"] = raw["public_repo"]
    if "agent_model" in raw:
        if raw["agent_model"] not in AGENT_MODELS:
            raise ValueError(f"{path}: agent_model must be one of {', '.join(AGENT_MODELS)}")
        out["agent_model"] = raw["agent_model"]
    return out


def load(root):
    """Settings for the project at `root`. No file means defaults; a bad file raises ValueError."""
    p = Path(root) / CONFIG_REL
    if not p.is_file():
        return parse({})
    try:
        raw = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ValueError(f"{CONFIG_REL} is not valid JSON ({exc})")
    return parse(raw)


def load_or_default(root):
    """Like load, but a bad file gives the defaults. For hooks, which must never crash a session."""
    try:
        return load(root)
    except ValueError:
        return parse({})


def is_private(cfg, rel_path):
    """True when a project-relative path is at or under one of the private directories."""
    p = rel_path.replace("\\", "/").strip("/").casefold()
    return any(p == d.casefold() or p.startswith(d.casefold() + "/") for d in cfg["private_dirs"])


def gitignore_lines(cfg):
    return [d + "/" for d in cfg["private_dirs"]]


if __name__ == "__main__":
    # `python pbconfig.py get KEY [ROOT]` prints one setting (a list prints one item per line). For shell scripts.
    import sys
    if len(sys.argv) < 3 or sys.argv[1] != "get":
        print("usage: pbconfig.py get KEY [ROOT]", file=sys.stderr)
        sys.exit(2)
    try:
        cfg = load(sys.argv[3] if len(sys.argv) > 3 else ".")
    except ValueError as exc:
        print(exc, file=sys.stderr)
        sys.exit(2)
    if sys.argv[2] not in cfg:
        print(f"unknown key: {sys.argv[2]}", file=sys.stderr)
        sys.exit(2)
    val = cfg[sys.argv[2]]
    if isinstance(val, list):
        print(chr(10).join(val))
    elif isinstance(val, bool):
        print(str(val).lower())
    else:
        print(val)
